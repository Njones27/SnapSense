import type { CounterRow, LookEvent, Settings, VisitorCount } from '../../server/types.ts'

const HEADERS = { 'x-snapsense': '1' }

/** Sends one photo and calls back as each step happens. */
export async function look(photo: Blob, query: string, onEvent: (event: LookEvent) => void, signal: AbortSignal) {
  const response = await fetch(`/api/look?${query}`, {
    method: 'POST', body: photo, signal, headers: { ...HEADERS, 'content-type': 'image/jpeg' },
  })
  if (response.status === 401) throw new SignInNeeded()
  if (!response.body) throw new Error('no answer')

  const reader = response.body.pipeThrough(new TextDecoderStream()).getReader()
  let waiting = ''
  let finished = false
  for (;;) {
    const { done, value } = await reader.read()
    waiting += value ?? ''
    const lines = waiting.split('\n')
    waiting = lines.pop() ?? ''
    for (const line of lines.filter(Boolean)) {
      const event = JSON.parse(line) as LookEvent
      if (event.type === 'answer' || event.type === 'stop') finished = true
      onEvent(event)
    }
    if (done) break
  }
  if (!finished) throw new Error('the answer was cut off')
}

export class SignInNeeded extends Error {}

/** Adds one to a plain total. Nothing about the visitor goes with it. */
export function count(kind: VisitorCount) {
  fetch('/api/count', {
    method: 'POST', keepalive: true, headers: { ...HEADERS, 'content-type': 'application/json' }, body: JSON.stringify({ kind }),
  }).catch(() => {})
}

/** True only when the club has switched SnapSense off. */
export async function isClosed(): Promise<boolean> {
  try {
    const status = (await (await fetch('/api/status')).json()) as { open?: boolean }
    return status.open === false
  } catch {
    return false
  }
}

async function staffJson<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(`/api/staff/${path}`, init)
  if (response.status === 401) throw new SignInNeeded()
  if (!response.ok) throw new Error('request failed')
  return (await response.json()) as T
}
export const staffMe = () => staffJson<{ ok: true; practice: boolean }>('me')
export const staffStats = () => staffJson<{ settings: Settings; counters: CounterRow[] }>('stats')
export const saveSettings = (next: Settings) =>
  staffJson<Settings>('settings', {
    method: 'PUT', headers: { ...HEADERS, 'content-type': 'application/json' }, body: JSON.stringify(next),
  })
