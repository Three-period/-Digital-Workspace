import type { Data, Item } from './model'

export type Period = '月' | '季' | '年'

export function interval(date: Date, period: Period, offset = 0) {
  const months = { 月: 1, 季: 3, 年: 12 }[period]
  const month = (Math.floor(date.getMonth() / months) + offset) * months
  const start = new Date(date.getFullYear(), month, 1)
  const end = new Date(date.getFullYear(), month + months, 1)
  const y = start.getFullYear(),
    m = start.getMonth()
  const label =
    y + '年' + (period === '年' ? '' : period === '月' ? m + 1 + '月' : '第' + (m / 3 + 1) + '季度')
  const days = new Date(y, m + 1, 0).getDate()
  const bins = Array.from({ length: months === 1 ? 6 : months }, (_, i) => {
    if (months > 1)
      return {
        start: new Date(y, m + i, 1),
        end: new Date(y, m + i + 1, 1),
        name: m + i + 1 + '月',
      }
    const from = i * 5 + 1,
      to = i === 5 ? days : from + 4
    return {
      start: new Date(y, m, from),
      end: new Date(y, m, to + 1),
      name: from + '–' + to + '日',
    }
  })
  return { label, start, end, bins }
}

// Count actionable leaves. Collapse connected duplicate groups; prefer a delivered record.
export function deliverables(data: Data, product: string, hideSensitive: boolean) {
  const visible = data.items.filter((i) => !hideSensitive || !i.sensitive)
  const valid = new Set(visible.filter((i) => i.verdict === '有效').map((i) => i.id))
  const parents = new Set<string>()
  const group = new Map<string, string>()
  function root(id: string) {
    while (group.has(id)) id = group.get(id)!
    return id
  }
  for (const rel of data.links) {
    if (!valid.has(rel.from) || !valid.has(rel.to)) continue
    if (rel.type === '父子') parents.add(rel.from)
    if (rel.type === '重复') {
      const a = root(rel.from),
        b = root(rel.to)
      if (a !== b) group.set(b, a)
    }
  }
  const items = visible.filter((i) => !product || i.product === product)
  const unique = new Map<string, Item>()
  for (const i of items) {
    if (!valid.has(i.id) || parents.has(i.id)) continue
    const key = root(i.id),
      old = unique.get(key)
    if (!old || (old.status !== '已实现' && i.status === '已实现')) unique.set(key, i)
  }
  return { items, valid: [...unique.values()] }
}

export function metrics(
  data: Data,
  product: string,
  hideSensitive: boolean,
  date: Date,
  period: Period,
) {
  const { items, valid } = deliverables(data, product, hideSensitive)
  const range = interval(date, period)
  const within = (text: string, { start, end } = range as { start: Date; end: Date }) => {
    const t = Date.parse(text)
    return t >= +start && t < +end
  }
  const done = valid.filter((i) => i.status === '已实现')
  const open = valid.filter((i) => i.status !== '已实现')
  const delivered = done
    .filter((i) => within(i.completed))
    .sort((a, b) => Date.parse(b.completed) - Date.parse(a.completed))
  return {
    total: items.length,
    valid,
    done,
    open,
    delivered,
    waiting: items.filter((i) => i.verdict === '待验证').length,
    added: valid.filter((i) => within(i.created)).length,
    trend: range.bins.map((bin) => ({
      name: bin.name,
      added: valid.filter((i) => within(i.created, bin)).length,
      done: done.filter((i) => within(i.completed, bin)).length,
    })),
  }
}

export function distribution(items: Item[], field: (i: Item) => string) {
  const groups = new Map<string, number>()
  for (const i of items) {
    const name = field(i) || '未填写'
    groups.set(name, (groups.get(name) ?? 0) + 1)
  }
  return [...groups].sort((a, b) => b[1] - a[1])
}
