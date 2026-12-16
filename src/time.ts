export type DateRange = { start: string; end: string }
export const emptyRange: DateRange = { start: '', end: '' }

export function localTime(value: string) {
  const d = new Date(value)
  if (!Number.isFinite(d.getTime())) return ''
  return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16)
}

export function activeRange({ start, end }: DateRange) {
  return !!(start || end)
}

export function validRange({ start, end }: DateRange) {
  return !start || !end || start <= end
}

export function inRange(value: string, range: DateRange) {
  if (!activeRange(range)) return true
  const day = localTime(value).slice(0, 10)
  return (
    !!day &&
    validRange(range) &&
    (!range.start || day >= range.start) &&
    (!range.end || day <= range.end)
  )
}

// Missing dates always follow dated records, regardless of the sort direction.
export function compareTime(a: string, b: string, ascending = false) {
  const x = Date.parse(a),
    y = Date.parse(b)
  if (!Number.isFinite(x)) return Number.isFinite(y) ? 1 : 0
  if (!Number.isFinite(y)) return -1
  return ascending ? x - y : y - x
}
