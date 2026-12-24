import { Hono, type Context } from 'hono'
import { stream } from 'hono/streaming'
import type { Ai } from './ai.ts'
import { look } from './look.ts'
import { clientAddress, rateLimiter } from './rate.ts'
import type { StaffCheck } from './staff.ts'
import type { Store } from './store.ts'
import { VISITOR_COUNTS, type LookEvent, type Settings, type VisitorCount } from './types.ts'

const MAX_PHOTO_BYTES = 1_500_000

export interface Parts { ai: Ai; store: Store; staff: StaffCheck; practice?: boolean; photosPerMinute?: number }

export function readSettings(body: unknown): Settings | null {
  const b = (body ?? {}) as Record<string, unknown>
  const event_name = typeof b.event_name === 'string' ? b.event_name.trim() : ''
  const daily_photo_limit = b.daily_photo_limit
  if (typeof b.is_open !== 'boolean' || !event_name || event_name.length > 40) return null
  if (typeof daily_photo_limit !== 'number' || !Number.isInteger(daily_photo_limit)) return null
  if (daily_photo_limit < 0 || daily_photo_limit > 20_000) return null
  return { is_open: b.is_open, event_name, daily_photo_limit }
}

export function createApp({ ai, store, staff, practice = false, photosPerMinute = 120 }: Parts) {
  const app = new Hono().basePath('/api')
  const photoAllowed = rateLimiter(photosPerMinute)
  const countAllowed = rateLimiter(photosPerMinute * 5)
  const address = (c: Context) => clientAddress(c.req.header('x-forwarded-for'))

  app.use(async (c, next) => {
    await next()
    c.header('Cache-Control', 'no-store')
    c.header('X-Content-Type-Options', 'nosniff')
  })

  // Another site can't send this header without asking first, so it can't act as a signed-in member.
  app.use(async (c, next) => {
    if (c.req.method !== 'GET' && c.req.header('x-snapsense') !== '1') return c.json({ error: 'missing header' }, 403)
    await next()
  })

  // Reads the database, so the scheduled ping that calls this also keeps the backend awake.
  app.get('/status', async (c) => {
    try {
      return c.json({ ok: true, open: (await store.settings()).is_open })
    } catch {
      return c.json({ ok: false }, 503)
    }
  })

  app.post('/look', async (c) => {
    const stop = (reason: Extract<LookEvent, { type: 'stop' }>['reason'], status: 400 | 413 | 429 | 503) =>
      c.text(JSON.stringify({ type: 'stop', reason } satisfies LookEvent) + '\n', status)

    const station = c.req.query('source') === 'station'
    if (station) {
      if (!(await staff(c.req.raw.headers).catch(() => null))) return c.json({ error: 'sign in first' }, 401)
    } else if (!photoAllowed(address(c))) return stop('busy', 429)

    if (Number(c.req.header('content-length') ?? 0) > MAX_PHOTO_BYTES) return stop('bad_photo', 413)
    const photo = new Uint8Array(await c.req.arrayBuffer())
    if (photo.length > MAX_PHOTO_BYTES) return stop('bad_photo', 413)
    if (photo[0] !== 0xff || photo[1] !== 0xd8 || photo[2] !== 0xff) return stop('bad_photo', 400)

    // With no database there is no spending limit, so nothing paid runs.
    let start
    try {
      const number = Number(c.req.query('photo') ?? 1)
      start = await store.startPhoto(station ? 'station' : 'visitor', Number.isInteger(number) ? number : 1)
    } catch (error) {
      console.error('start failed', error instanceof Error ? error.name : 'unknown')
      return stop('error', 503)
    }
    if (start !== 'ok') return stop(start, 503)

    c.header('Content-Type', 'application/x-ndjson; charset=utf-8')
    return stream(c, async (out) => {
      for await (const event of look(photo, ai, store)) {
        const tagged = practice && event.type === 'answer' ? { ...event, practice } : event
        await out.write(JSON.stringify(tagged) + '\n')
      }
    })
  })

  app.post('/count', async (c) => {
    if (!countAllowed(address(c))) return c.json({ error: 'slow down' }, 429)
    const { kind } = await c.req.json<{ kind?: string }>().catch(() => ({ kind: undefined }))
    if (!VISITOR_COUNTS.includes(kind as VisitorCount)) return c.json({ error: 'unknown count' }, 400)
    try {
      await store.addCount(kind as VisitorCount)
      return c.body(null, 204)
    } catch {
      return c.json({ error: 'not counted' }, 503)
    }
  })

  // Everything below is for club members.
  app.use('/staff/*', async (c, next) => {
    const email = await staff(c.req.raw.headers).catch(() => null)
    if (!email) return c.json({ error: 'sign in first' }, 401)
    await next()
  })
  app.get('/staff/me', (c) => c.json({ ok: true, practice }))
  app.get('/staff/stats', async (c) => c.json({ settings: await store.settings(), counters: await store.counters() }))
  app.put('/staff/settings', async (c) => {
    const next = readSettings(await c.req.json().catch(() => null))
    if (!next) return c.json({ error: 'check the event name and photo limit' }, 400)
    await store.saveSettings(next)
    return c.json(next)
  })

  app.onError((error, c) => {
    console.error('request failed', error.name)
    return c.json({ error: 'something went wrong' }, 500)
  })
  return app
}
