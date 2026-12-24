import type { CounterRow } from '../../server/types.ts'

export function totals(rows: CounterRow[]) {
  const sum: Record<string, number> = {}
  for (const row of rows) sum[row.kind] = (sum[row.kind] ?? 0) + Number(row.total)
  const n = (kind: string) => sum[kind] ?? 0
  const share = (part: number, whole: number) => (whole ? `${Math.round((100 * part) / whole)}%` : 'No data yet')
  const photos = n('photo') + n('snap')
  return [
    { name: 'Phone sessions', value: String(n('session')) },
    { name: 'Phone photos', value: String(n('photo')) },
    { name: 'Station snaps', value: String(n('snap')) },
    { name: 'Tried a second photo', value: share(n('second_photo'), n('session')), goal: 'Goal is 40% or more' },
    { name: 'Stumped the AI', value: share(n('stumped'), n('stumped') + n('got_it')) },
    { name: 'Knew that AI can be wrong', value: share(n('quiz_right'), n('quiz_right') + n('quiz_wrong')), goal: 'Goal is 80% or more' },
    { name: 'Answered in under 5 seconds', value: share(n('under_5s'), n('under_5s') + n('over_5s')), goal: 'Goal is 95% or more' },
    { name: 'Ended in an error', value: share(n('error'), photos), goal: 'Goal is under 2%' },
  ]
}

export function toCsv(rows: CounterRow[]): string {
  const cell = (value: string | number) => {
    // A leading = + - or @ would run as a formula in a spreadsheet.
    const text = String(value).replace(/^([=+\-@\t\r])/, "'$1")
    return /[",\n]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text
  }
  return [['event', 'day', 'count', 'total'], ...rows.map((r) => [r.event_name, r.day, r.kind, r.total])]
    .map((row) => row.map(cell).join(',')).join('\r\n') + '\r\n'
}
