import { useCallback, useEffect, useState, type FormEvent } from 'react'
import type { CounterRow, Settings } from '../../server/types.ts'
import { saveSettings, SignInNeeded, staffStats } from '../lib/api.ts'
import { toCsv, totals } from '../lib/summary.ts'
import { Page } from '../parts.tsx'
import { ClubOnly } from './SignIn.tsx'

export default function Stats() {
  return <ClubOnly><Numbers /></ClubOnly>
}

function Numbers() {
  const [data, setData] = useState<{ settings: Settings; counters: CounterRow[] }>()
  const [event, setEvent] = useState('')
  const [note, setNote] = useState('')

  const failed = (error: unknown) =>
    error instanceof SignInNeeded ? location.reload() : setNote('SnapSense isn’t answering. Try again.')
  const load = useCallback(() => { staffStats().then((next) => { setData(next); setNote('') }, failed) }, [])
  useEffect(load, [load])

  if (!data) return <Page><h1>Stats</h1><p role="status">{note || 'Loading'}</p>{note && <button className="button" onClick={load}>Try again</button>}</Page>

  const { settings, counters } = data
  const events = [...new Set(counters.map((row) => row.event_name))]
  const rows = event ? counters.filter((row) => row.event_name === event) : counters

  async function save(next: Settings, done: string) {
    try {
      const settings = await saveSettings(next)
      setData((now) => now && { ...now, settings })
      setNote(done)
    } catch (error) { failed(error) }
  }
  function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const form = new FormData(e.currentTarget)
    void save({ ...settings, event_name: String(form.get('event')).trim(), daily_photo_limit: Number(form.get('limit')) }, 'Saved.')
  }
  function download() {
    const url = URL.createObjectURL(new Blob([toCsv(rows)], { type: 'text/csv' }))
    const link = Object.assign(document.createElement('a'), { href: url, download: 'snapsense-totals.csv' })
    link.click()
    URL.revokeObjectURL(url)
  }

  return (
    <Page look="wide"><div className="stack">
      <h1>Stats</h1>
      <p role="status">{note}</p>
      <div className="row">
        <label>Event
          <select value={event} onChange={(e) => setEvent(e.target.value)}>
            <option value="">All events</option>
            {events.map((name) => <option key={name}>{name}</option>)}
          </select>
        </label>
        <button className="button" onClick={load}>Refresh</button>
        <button className="button" onClick={download} disabled={!rows.length}>Download CSV</button>
      </div>
      <dl className="numbers card">
        {totals(rows).map(({ name, value, goal }) => (
          <div key={name}><dt>{name}</dt><dd>{value}</dd>{goal && <dd>{goal}</dd>}</div>
        ))}
      </dl>

      <div className="stack club">
      <section className="card stack">
      <h2>Turn SnapSense on or off</h2>
      <p>SnapSense is <b>{settings.is_open ? 'on' : 'off'}</b>. {settings.is_open ? 'Turning it off shows “Back soon” to everyone right away.' : 'Visitors see “Back soon”.'}</p>
      <button className="button" onClick={() => save({ ...settings, is_open: !settings.is_open }, 'Saved.')}>
        {settings.is_open ? 'Turn SnapSense off' : 'Turn SnapSense on'}
      </button>
      </section>
      <form className="card" onSubmit={submit}>
        <label>Event name for new counts<input name="event" defaultValue={settings.event_name} maxLength={40} required /></label>
        <label>Most photos in one day<input name="limit" type="number" min={0} max={20000} defaultValue={settings.daily_photo_limit} required /></label>
        <button className="button">Save</button>
      </form>
      </div>
    </div></Page>
  )
}
