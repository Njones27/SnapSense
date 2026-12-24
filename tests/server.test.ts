import { BedrockRuntimeClient } from '@aws-sdk/client-bedrock-runtime'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { answerJson, awsAi, converseInput, PERSON_ANSWER, readAnswer, type Ai } from '../server/ai.ts'
import { createApp, readSettings } from '../server/app.ts'
import { hasPerson, isUnsafe, topLabels } from '../server/labels.ts'
import { clientAddress, rateLimiter } from '../server/rate.ts'
import { memoryStore, readAll, type Store } from '../server/store.ts'
import { toCsv, totals } from '../src/lib/summary.ts'

const JPEG = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3])
const HEADERS = { 'x-snapsense': '1' }
const BEAR = [
  { Name: 'Toy', Confidence: 99, Parents: [] },
  { Name: 'Teddy Bear', Confidence: 90, Parents: [{ Name: 'Toy' }], Instances: [{ BoundingBox: { Left: 0.1, Top: 0.2, Width: 0.3, Height: 0.4 } }] },
]

function setup(over: Partial<Ai> = {}, options: { store?: Store; member?: boolean; photosPerMinute?: number } = {}) {
  const ai = {
    isFlagged: vi.fn(over.isFlagged ?? (async () => false)),
    findLabels: vi.fn(over.findLabels ?? (async () => BEAR)),
    describe: vi.fn(over.describe ?? (async () => ({ kind: 'guess' as const, name: 'teddy bear', text: 'I think this is a teddy bear.' }))),
  }
  const store = options.store ?? memoryStore()
  const app = createApp({ ai, store, staff: async () => (options.member ? 'a@b.c' : null), photosPerMinute: options.photosPerMinute })
  const send = async (query = '', body: Uint8Array = JPEG, headers: Record<string, string> = {}) => {
    const response = await app.request(`/api/look${query}`, { method: 'POST', body: body as BodyInit, headers: { ...HEADERS, ...headers } })
    const text = await response.text()
    return { status: response.status, events: text.split('\n').filter(Boolean).map((line) => JSON.parse(line)) }
  }
  const total = async (kind: string) => (await store.counters()).find((row) => row.kind === kind)?.total ?? 0
  return { ai, app, store, send, total }
}

describe('looking at a photo', () => {
  it('goes through safety, objects and Claude in order', async () => {
    const { send, total, ai } = setup()
    const { status, events } = await send('?photo=1')
    expect(status).toBe(200)
    expect(events.map((e) => e.step ?? e.type)).toEqual(['safety', 'objects', 'labels', 'claude', 'answer'])
    expect(events[2].labels[0]).toEqual({ name: 'Teddy Bear', confidence: 90, boxes: [{ left: 0.1, top: 0.2, width: 0.3, height: 0.4 }] })
    expect(ai.describe.mock.calls[0]![1][0]!.name).toBe('Teddy Bear')
    expect([await total('photo'), await total('session'), await total('second_photo')]).toEqual([1, 1, 0])
  })

  it('stops a flagged photo before any other call', async () => {
    const { send, ai, total } = setup({ isFlagged: async () => true })
    const { events } = await send()
    expect(events.at(-1)).toEqual({ type: 'stop', reason: 'flagged' })
    expect(ai.findLabels).not.toHaveBeenCalled()
    expect(ai.describe).not.toHaveBeenCalled()
    expect(await total('flagged')).toBe(1)
  })

  it('never sends a photo of a person to Claude or shows their labels', async () => {
    const { send, ai } = setup({ findLabels: async () => [{ Name: 'Boy', Confidence: 80, Parents: [{ Name: 'Person' }] }, ...BEAR] })
    const { events } = await send()
    expect(ai.describe).not.toHaveBeenCalled()
    expect(events.at(-1).answer).toEqual(PERSON_ANSWER)
    expect(JSON.stringify(events)).not.toContain('Boy')
  })

  it('treats a safety filter on Claude like a flagged photo', async () => {
    const { send } = setup({ describe: async () => null })
    expect((await send()).events.at(-1)).toEqual({ type: 'stop', reason: 'flagged' })
  })

  it('ends with an error when an AWS call fails, and logs nothing about the photo', async () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => {})
    const { send, total } = setup({ describe: async () => { throw new Error('secret teddy bear') } })
    expect((await send()).events.at(-1)).toEqual({ type: 'stop', reason: 'error' })
    expect(await total('error')).toBe(1)
    expect(JSON.stringify(log.mock.calls)).not.toContain('teddy')
  })

  it('still answers when counting fails', async () => {
    const store = { ...memoryStore(), addCount: async () => { throw new Error('down') } }
    const { send } = setup({ findLabels: async () => [{ Name: 'Person', Confidence: 99 }] }, { store })
    expect((await send()).events.at(-1).type).toBe('answer')
  })
})

describe('limits', () => {
  it.each([
    ['switched off', { is_open: false, event_name: 'x', daily_photo_limit: 10 }, 'closed'],
    ['out of photos for the day', { is_open: true, event_name: 'x', daily_photo_limit: 0 }, 'limit'],
  ])('spends nothing when %s', async (_, settings, reason) => {
    const { send, store, ai } = setup()
    await store.saveSettings(settings)
    const { status, events } = await send()
    expect([status, events]).toEqual([503, [{ type: 'stop', reason }]])
    expect(ai.isFlagged).not.toHaveBeenCalled()
  })

  it('spends nothing when the database is down', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    const { send, ai } = setup({}, { store: { ...memoryStore(), startPhoto: async () => { throw new Error('down') } } })
    expect((await send()).status).toBe(503)
    expect(ai.isFlagged).not.toHaveBeenCalled()
  })

  it('refuses files that are not JPEGs or are too big', async () => {
    const { send } = setup()
    expect((await send('', new TextEncoder().encode('<svg>'))).status).toBe(400)
    expect((await send('', new Uint8Array(1_500_001).fill(0xff))).status).toBe(413)
  })

  it('slows one address down without touching another', async () => {
    const { send } = setup({}, { photosPerMinute: 2 })
    const from = (ip: string) => send('', JPEG, { 'x-forwarded-for': `${ip}, 1.1.1.1, 2.2.2.2, 3.3.3.3` })
    expect([(await from('9.9.9.9')).status, (await from('9.9.9.9')).status, (await from('9.9.9.9')).status]).toEqual([200, 200, 429])
    expect((await from('8.8.8.8')).status).toBe(200)
  })

  it('ignores addresses the caller made up', () => {
    expect(clientAddress('fake, real, a, b, c')).toBe('real')
    expect(clientAddress(undefined)).toBe('unknown')
  })

  it('starts a fresh count each minute', () => {
    let time = 0
    const allowed = rateLimiter(1, () => time)
    expect([allowed('a'), allowed('a')]).toEqual([true, false])
    time = 60_000
    expect(allowed('a')).toBe(true)
  })
})

describe('club pages', () => {
  it('turns visitors away from the station, stats and settings', async () => {
    const { app, send, ai } = setup()
    expect((await send('?source=station')).status).toBe(401)
    expect(ai.isFlagged).not.toHaveBeenCalled()
    expect((await app.request('/api/staff/stats')).status).toBe(401)
    expect((await app.request('/api/staff/settings', { method: 'PUT', headers: HEADERS, body: '{}' })).status).toBe(401)
  })

  it('lets a member snap, read totals and change settings', async () => {
    const { app, send, total } = setup({}, { member: true })
    expect((await send('?source=station')).status).toBe(200)
    expect([await total('snap'), await total('photo')]).toEqual([1, 0])
    const next = { is_open: false, event_name: 'E-Day', daily_photo_limit: 500 }
    const saved = await app.request('/api/staff/settings', { method: 'PUT', headers: HEADERS, body: JSON.stringify(next) })
    expect(await saved.json()).toEqual(next)
    expect(await (await app.request('/api/status')).json()).toEqual({ ok: true, open: false })
  })

  it('refuses changes that could come from another site', async () => {
    const { app } = setup({}, { member: true })
    expect((await app.request('/api/staff/settings', { method: 'PUT', body: '{}' })).status).toBe(403)
  })

  it('checks settings before saving them', () => {
    expect(readSettings({ is_open: true, event_name: ' STLP ', daily_photo_limit: 5 })).toEqual({ is_open: true, event_name: 'STLP', daily_photo_limit: 5 })
    for (const bad of [null, {}, { is_open: true, event_name: '', daily_photo_limit: 5 }, { is_open: true, event_name: 'x', daily_photo_limit: 1.5 }, { is_open: true, event_name: 'x', daily_photo_limit: 1e9 }])
      expect(readSettings(bad)).toBeNull()
  })
})

describe('counts', () => {
  it('accepts only the totals a visitor may add to', async () => {
    const { app, total } = setup()
    const post = (kind: unknown) => app.request('/api/count', { method: 'POST', headers: HEADERS, body: JSON.stringify({ kind }) })
    expect((await post('stumped')).status).toBe(204)
    expect((await post('photo')).status).toBe(400)
    expect([await total('stumped'), await total('photo')]).toEqual([1, 0])
  })

  it('counts a retry as a photo but not as a session or a second photo', async () => {
    const { send, total } = setup()
    await send('?photo=1')
    await send('?photo=0')
    expect([await total('photo'), await total('session'), await total('second_photo')]).toEqual([2, 1, 0])
  })

  it.each([0, 999, 1000, 2500])('reads all %i rows of totals, a page at a time', async (size) => {
    const rows = Array.from({ length: size }, (_, i) => i)
    expect(await readAll(async (from, to) => rows.slice(from, Math.min(to + 1, from + 1000)))).toEqual(rows)
  })

  it('works out shares and keeps formulas out of the CSV', () => {
    const row = (kind: string, total: number, event_name = 'E-Day') => ({ event_name, day: '2027-02-27', kind, total })
    const numbers = totals([row('session', 10), row('second_photo', 4), row('photo', 14)])
    expect(numbers.find((n) => n.name === 'Tried a second photo')!.value).toBe('40%')
    expect(numbers.find((n) => n.name === 'Stumped the AI')!.value).toBe('No data yet')
    expect(toCsv([row('photo', 1, '=1+1, "x"')])).toContain(`"'=1+1, ""x"""`)
  })
})

describe('labels', () => {
  it('puts specific labels before the groups they belong to', () => {
    expect(topLabels(BEAR).map((l) => l.name)).toEqual(['Teddy Bear', 'Toy'])
  })
  it('tells a lone hand from a person', () => {
    const hand = { Name: 'Hand', Parents: [{ Name: 'Body Part' }, { Name: 'Person' }] }
    const person = { Name: 'Person' }
    expect(hasPerson([hand, person, { Name: 'Bead' }])).toBe(false)
    expect(hasPerson([{ Name: 'Rose' }])).toBe(false)
    expect(hasPerson([person])).toBe(true)
    for (const sign of [
      { Name: 'Face' }, { Name: 'Boy', Parents: [{ Name: 'Person' }] }, { Name: 'Leg', Parents: [{ Name: 'Body Part' }] },
      { Name: 'Smile', Categories: [{ Name: 'Person Description' }] },
    ]) expect(hasPerson([hand, person, sign])).toBe(true)
  })
  it('needs to be surer about blood than about anything else', () => {
    const apple = [{ Name: 'Violence', Confidence: 74 }, { Name: 'Graphic Violence', Confidence: 74 }, { Name: 'Blood & Gore', Confidence: 74 }]
    expect(isUnsafe([])).toBe(false)
    expect(isUnsafe(apple)).toBe(false)
    expect(isUnsafe([{ Name: 'Blood & Gore', Confidence: 95 }])).toBe(true)
    expect(isUnsafe([...apple, { Name: 'Weapon Violence', Confidence: 55 }])).toBe(true)
    expect(isUnsafe([{ Name: 'Explicit Nudity', Confidence: 51 }])).toBe(true)
  })
  it('drops labels about people and anything under 60%', () => {
    expect(topLabels([{ Name: 'Finger', Confidence: 99 }, { Name: 'Smile', Confidence: 99, Categories: [{ Name: 'Person Description' }] }, { Name: 'Cup', Confidence: 59 }])).toEqual([])
  })
})

describe('Claude', () => {
  afterEach(() => vi.unstubAllEnvs())

  it('replaces anything Claude says about a person', () => {
    expect(readAnswer('{"kind":"person","name":"tall man","text":"A tall man"}')).toEqual(PERSON_ANSWER)
  })
  it('refuses empty, linked or broken answers', () => {
    for (const bad of ['{"kind":"guess","name":"","text":"hi"}', '{"kind":"guess","name":"cup","text":"see https://x.co"}', 'nope'])
      expect(() => readAnswer(bad)).toThrow()
  })
  it('makes Nova answer through a tool and Claude through a schema', () => {
    expect(converseInput(JPEG, [])).toMatchObject({ outputConfig: { textFormat: { type: 'json_schema' } } })
    expect(converseInput(JPEG, []).toolConfig).toBeUndefined()
    vi.stubEnv('BEDROCK_MODEL_ID', 'us.amazon.nova-2-lite-v1:0')
    const nova = converseInput(JPEG, [])
    expect(nova.toolConfig?.toolChoice).toEqual({ tool: { name: 'answer' } })
    expect(nova.outputConfig).toBeUndefined()
    expect(nova.additionalModelRequestFields).toBeUndefined()
  })
  it('reads an answer from a tool call or from text', () => {
    const cup = { kind: 'guess', name: 'cup', text: 'I think this is a cup.' }
    expect(readAnswer(answerJson([{ toolUse: { toolUseId: '1', name: 'answer', input: cup } }]))).toEqual(cup)
    expect(readAnswer(answerJson([{ text: JSON.stringify(cup) }]))).toEqual(cup)
  })
  it('adds the guardrail when one is set', () => {
    expect(converseInput(JPEG, []).guardrailConfig).toBeUndefined()
    vi.stubEnv('BEDROCK_GUARDRAIL_ID', 'abc')
    expect(converseInput(JPEG, []).guardrailConfig).toMatchObject({ guardrailIdentifier: 'abc' })
  })
  it('gives no answer when the guardrail steps in', async () => {
    const send = vi.spyOn(BedrockRuntimeClient.prototype, 'send').mockImplementation(async () => ({
      stopReason: 'guardrail_intervened',
      output: { message: { role: 'assistant', content: [{ text: "Let's try a different object." }] } },
    }))
    expect(await awsAi().describe(JPEG, [])).toBeNull()
    send.mockRestore()
  })
})
