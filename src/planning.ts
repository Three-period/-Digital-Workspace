import { priority, score } from './core'
import type { Data, Item } from './model'

type Row = {
  item: Item
  grade: string
  points: number | null
  before: string[]
  helps: string[]
  rank?: number
  note: string
}

/** Hard prerequisites constrain order. Progressions affect comparisons only within one grade. */
export function recommend(data: Data, items: Item[]): Row[] {
  const rows = items.map<Row>((item) => ({
    item,
    grade: priority(item, data.rule),
    points: score(item, data.rule),
    before: [],
    helps: [],
    note:
      item.verdict !== '有效'
        ? item.verdict
        : item.status === '未排期' || item.status === '待实现'
          ? ''
          : item.status,
  }))
  const remaining = new Map(rows.filter((r) => !r.note).map((r) => [r.item.id, r]))
  const done = new Set(
    data.items.filter((i) => i.status === '已实现' && i.verdict === '有效').map((i) => i.id),
  )
  for (const { from, to, type } of data.links) {
    if (type === '依赖' && !done.has(from)) remaining.get(to)?.before.push(from)
    if (type === '递进' && remaining.has(to)) remaining.get(from)?.helps.push(to)
  }
  const base = [...remaining.values()].sort(
    (a, b) =>
      (a.grade || 'Z').localeCompare(b.grade || 'Z') ||
      (b.points ?? 0) - (a.points ?? 0) ||
      a.item.id.localeCompare(b.item.id),
  )
  const ranked: Row[] = []
  while (remaining.size) {
    const ready = base.filter((r) => remaining.has(r.item.id) && r.before.every((id) => done.has(id)))
    if (!ready.length) break
    const group = ready.filter((r) => r.grade === ready[0].grade)
    const later = new Set(group.flatMap((r) => r.helps))
    const selected = group.find((r) => !later.has(r.item.id)) ?? group[0]
    ranked.push(selected)
    selected.rank = ranked.length
    done.add(selected.item.id)
    remaining.delete(selected.item.id)
  }
  for (const row of remaining.values()) {
    row.note = '等待 ' + row.before.filter((id) => !done.has(id)).join('、')
  }
  return [...ranked, ...rows.filter((r) => !r.rank)]
}

export function previewCycle(data: Data, rows: Row[], cycle: string, capacity: number) {
  const scheduled = data.items.filter(
    (i) => i.cycle === cycle && i.verdict === '有效' && i.status !== '已搁置',
  )
  const prior = new Set(scheduled.map((i) => i.id))
  const booked = scheduled.reduce((sum, i) => sum + i.effort, 0)
  const unknown = scheduled.some((i) => !i.effort)
  const add = new Set<string>()
  const skipped = new Map<string, string>()
  let used = booked
  for (const { item, rank, grade, before } of rows) {
    if (!rank || item.cycle) continue
    const note = !grade
      ? '待评估'
      : !item.effort
        ? '缺少工时'
        : before.some((id) => !add.has(id) && !prior.has(id))
          ? '前置未纳入'
          : unknown
            ? '已有工时缺失'
            : used + item.effort > capacity + 1e-8
              ? '容量不足'
              : ''
    if (note) skipped.set(item.id, note)
    else {
      add.add(item.id)
      used += item.effort
    }
  }
  return { add, skipped, booked, used, unknown }
}
