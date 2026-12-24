import { readdirSync, readFileSync } from 'node:fs'
import { PGlite } from '@electric-sql/pglite'
import { beforeAll, beforeEach, describe, expect, it } from 'vitest'

// Runs the real migrations in a real Postgres, with the roles an Amplify backend already has.
let db: PGlite
const value = async (sql: string) => Object.values((await db.query<Record<string, unknown>>(sql)).rows[0]!)[0]
const as = async (role: string, sql: string) => {
  await db.exec(`set role ${role}`)
  try { return await value(sql) } finally { await db.exec('reset role') }
}

beforeAll(async () => {
  db = new PGlite()
  await db.exec('create role anon; create role authenticated; create role service_role bypassrls;')
  for (const file of readdirSync('migrations').filter((f) => f.endsWith('.sql')).sort())
    await db.exec(readFileSync(`migrations/${file}`, 'utf8'))
})
beforeEach(() => db.exec(`delete from counters; delete from daily_usage;
  update settings set is_open = true, event_name = 'Everyday', daily_photo_limit = 2000`))

describe('migrations', () => {
  it('counts sessions, second photos and snaps', async () => {
    for (const call of ["'visitor', 1", "'visitor', 2", "'visitor', 3", "'station', 1"])
      expect(await as('service_role', `select start_photo(${call})`)).toBe('ok')
    const { rows } = await db.query<{ kind: string; total: number }>('select kind, total from counters')
    expect(Object.fromEntries(rows.map((r) => [r.kind, Number(r.total)]))).toEqual({ photo: 3, session: 1, second_photo: 1, snap: 1 })
  })

  it('stops at the daily limit and when switched off', async () => {
    await db.exec('update settings set daily_photo_limit = 2')
    const answers = []
    for (let i = 0; i < 4; i++) answers.push(await as('service_role', "select start_photo('visitor', 1)"))
    expect(answers).toEqual(['ok', 'ok', 'limit', 'limit'])
    await db.exec('update settings set daily_photo_limit = 0')
    expect(await as('service_role', "select start_photo('visitor', 1)")).toBe('limit')
    await db.exec('update settings set is_open = false')
    expect(await as('service_role', "select start_photo('visitor', 1)")).toBe('closed')
  })

  it('files counts under the current event', async () => {
    await db.exec("update settings set event_name = 'E-Day'")
    await as('service_role', "select add_count('stumped')::text")
    expect(await value('select event_name from counters')).toBe('E-Day')
  })

  it.each(['anon', 'authenticated'])('gives %s nothing', async (role) => {
    for (const sql of ['select * from settings', 'select * from counters', 'select * from daily_usage', "select add_count('photo')", "select start_photo('visitor', 1)"])
      await expect(as(role, sql)).rejects.toThrow(/permission denied/)
  })
})
