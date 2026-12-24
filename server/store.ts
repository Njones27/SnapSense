import { fromNodeProviderChain } from '@aws-sdk/credential-providers'
import { createClient } from '@aws-amplifygen3/backend-client-js'
import type { CounterRow, ServerCount, Settings, VisitorCount } from './types.ts'

export type StartResult = 'ok' | 'closed' | 'limit'
export type Source = 'visitor' | 'station'

/** Everything SnapSense remembers. It's only settings and totals. */
export interface Store {
  startPhoto(source: Source, photoNumber: number): Promise<StartResult>
  addCount(kind: VisitorCount | ServerCount): Promise<void>
  settings(): Promise<Settings>
  saveSettings(next: Settings): Promise<void>
  counters(): Promise<CounterRow[]>
}

/** The database returns at most this many rows for one read, whatever limit is asked for. */
const PAGE = 1000

export async function readAll<T>(readPage: (from: number, to: number) => Promise<T[]>): Promise<T[]> {
  const rows: T[] = []
  for (;;) {
    const page = await readPage(rows.length, rows.length + PAGE - 1)
    rows.push(...page)
    if (page.length < PAGE) return rows
  }
}

export function amplifyStore(backendUrl: string): Store {
  // Requests are signed with the server's own AWS role, so there is no key to leak.
  const db = createClient<any>(backendUrl, { awsCredentialsProvider: fromNodeProviderChain() })
  const must = <T>({ data, error }: { data: T; error: { message: string } | null }): T => {
    if (error) throw new Error(`database, ${error.message}`)
    return data
  }
  return {
    async startPhoto(source, photoNumber) {
      return must(await db.rpc('start_photo', { p_source: source, p_photo_number: photoNumber })) as StartResult
    },
    async addCount(kind) {
      must(await db.rpc('add_count', { p_kind: kind }))
    },
    async settings() {
      const rows = must(await db.from('settings').select('is_open, event_name, daily_photo_limit')) as Settings[]
      if (!rows[0]) throw new Error('database, no settings row')
      return rows[0]
    },
    async saveSettings(next) {
      must(await db.from('settings').update({ ...next, updated_at: new Date().toISOString() }).eq('id', true))
    },
    async counters() {
      // Sorted by the whole key, so no row is skipped or repeated between pages.
      return readAll(async (from, to) => must(await db.from('counters').select('event_name, day, kind, total')
        .order('day').order('event_name').order('kind').range(from, to)) as CounterRow[])
    },
  }
}

/** Forgets everything on restart. For local work and tests only. */
export function memoryStore(): Store {
  let settings: Settings = { is_open: true, event_name: 'Everyday', daily_photo_limit: 2000 }
  const rows = new Map<string, CounterRow>()
  let photos = 0
  const add = (kind: string) => {
    const day = new Date().toLocaleDateString('en-CA', { timeZone: 'America/New_York' })
    const id = [settings.event_name, day, kind].join('|')
    const row = rows.get(id) ?? { event_name: settings.event_name, day, kind, total: 0 }
    rows.set(id, { ...row, total: row.total + 1 })
  }
  return {
    async startPhoto(source, photoNumber) {
      if (!settings.is_open) return 'closed'
      if (photos >= settings.daily_photo_limit) return 'limit'
      photos++
      if (source === 'station') add('snap')
      else {
        add('photo')
        if (photoNumber === 1) add('session')
        if (photoNumber === 2) add('second_photo')
      }
      return 'ok'
    },
    async addCount(kind) { add(kind) },
    async settings() { return settings },
    async saveSettings(next) { settings = next },
    async counters() { return [...rows.values()] },
  }
}
