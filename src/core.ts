import {
  keys,
  relations,
  levels,
  verdicts,
  statuses,
  blank,
  type Item,
  type Data,
  type Priority,
  type Rule,
} from './model'

export function score(item: Item, rule: Rule) {
  if (keys.some((k) => rule.weights[k] > 0 && !item.ratings[k])) return null
  return Math.round(
    keys.reduce((sum, k) => {
      const rating = item.ratings[k]
      return sum + rule.weights[k] * (['difficulty', 'time'].includes(k) ? 6 - rating : rating)
    }, 0) / 5,
  )
}
export function priority(item: Item, rule: Rule): Priority | '' {
  if (item.override) return item.override
  const n = score(item, rule)
  return n === null
    ? ''
    : (['P0', 'P1', 'P2', 'P3'] as const)[rule.thresholds.filter((t) => n < t).length]
}
export function nextId(items: Item[]) {
  const last = items.reduce((max, i) => Math.max(max, Number(/^R-(\d+)$/.exec(i.id)?.[1] || 0)), 0)
  return 'R-' + String(last + 1).padStart(3, '0')
}
export function stamp(item: Item, old?: Item): Item {
  const now = new Date().toISOString()
  return {
    ...item,
    title: item.title.trim(),
    created: item.created || old?.created || now,
    updated: now,
    completed: item.status === '已实现' ? item.completed || old?.completed || now : '',
  }
}
function check(ok: unknown, msg: string): asserts ok {
  if (!ok) throw new Error(msg)
}
function strings(arr: unknown) {
  return (
    Array.isArray(arr) &&
    arr.every((x) => typeof x === 'string' && x.trim()) &&
    new Set(arr).size === arr.length
  )
}
const date = (s: string) => typeof s === 'string' && Number.isFinite(Date.parse(s))
export function validate(d: Data) {
  check(
    d?.version === 1 &&
      Array.isArray(d.items) &&
      Array.isArray(d.links) &&
      Array.isArray(d.products) &&
      Number.isSafeInteger(d.revision),
    '无法识别备份版本或格式',
  )
  check(
    [d.departments, d.roles, d.categories, d.tags, d.products.map((p) => p.name)].every(strings) &&
      d.products.every((p) => strings(p.modules)) &&
      typeof d.instructions === 'string' &&
      (d.backupAt === '' || date(d.backupAt)),
    '请检查资产字典或备份时间',
  )
  const { weights, thresholds } = d.rule
  check(
    keys.every((k) => Number.isInteger(weights[k]) && weights[k] >= 0) &&
      keys.reduce((a, k) => a + weights[k], 0) === 100,
    '各项权重为非负整数，合计应为 100%',
  )
  check(
    Array.isArray(thresholds) &&
      thresholds.length === 3 &&
      thresholds.every(
        (t, i) => Number.isInteger(t) && t >= 0 && t <= 100 && (!i || t < thresholds[i - 1]),
      ),
    '等级分界需在 0 至 100 内，逐级递减',
  )
  const ids = new Set<string>()
  const template = blank()
  for (const i of d.items) {
    check(
      Object.entries(template).every(([k, v]) => typeof i[k as keyof Item] === typeof v) &&
        i.title.trim() &&
        i.id.trim() &&
        !ids.has(i.id),
      '请检查需求名称、编号或缺失字段',
    )
    ids.add(i.id)
    check(
      statuses.includes(i.status) &&
        levels.includes(i.level) &&
        verdicts.includes(i.verdict) &&
        strings(i.tags) &&
        ['', 'P0', 'P1', 'P2', 'P3'].includes(i.override),
      '请检查 ' + i.id + ' 的状态、层级、标签与等级',
    )
    check(!i.override || i.overrideReason.trim(), '请填写人工定级理由')
    check(
      date(i.created) &&
        date(i.updated) &&
        (i.status === '已实现' ? date(i.completed) : i.completed === ''),
      '请检查 ' + i.id + ' 的时间字段',
    )
    check(
      Number.isFinite(i.effort) &&
        i.effort >= 0 &&
        keys.every((k) => Number.isInteger(i.ratings[k]) && i.ratings[k] >= 0 && i.ratings[k] <= 5),
      '请检查工时与评分',
    )
  }
  const seen = new Set<string>()
  for (const l of d.links) {
    check(
      ids.has(l.from) &&
        ids.has(l.to) &&
        l.from !== l.to &&
        relations.includes(l.type) &&
        typeof l.reason === 'string',
      '关联无效，请核对需求编号、方向和类型',
    )
    const pair = [l.from, l.to]
    if (['重复', '协同', '冲突'].includes(l.type)) pair.sort()
    const sig = JSON.stringify([l.type, ...pair])
    check(!seen.has(sig), '请移除重复关联')
    seen.add(sig)
  }
  for (const type of ['父子', '依赖']) {
    const edges = new Map<string, string[]>(),
      visiting = new Set(),
      done = new Set()
    for (const l of d.links) if (l.type === type) edges.set(l.from, [...(edges.get(l.from) || []), l.to])
    function visit(id: string) {
      if (done.has(id)) return
      check(!visiting.has(id), type + '关系存在循环，请调整方向')
      visiting.add(id)
      edges.get(id)?.forEach(visit)
      visiting.delete(id)
      done.add(id)
    }
    edges.forEach((_, id) => visit(id))
  }
}
export function migrateLegacyStatuses(source: Data): Data {
  const needsMigration = source.items.some((item) =>
    ['未排期', '已搁置'].includes(item.status as string),
  )
  if (!needsMigration) return source
  return {
    ...source,
    items: source.items.map((item) =>
      ['未排期', '已搁置'].includes(item.status as string)
        ? { ...item, status: '待排期' as const, completed: '' }
        : item,
    ),
  }
}

export function collect(source: Data): Data {
  const d = structuredClone(source)
  function add(arr: string[], value: string) {
    if (value && !arr.includes(value)) arr.push(value)
  }
  for (const i of d.items) {
    add(d.categories, i.category)
    add(d.departments, i.department)
    add(d.roles, i.role)
    i.tags.forEach((t) => add(d.tags, t))
    if (!i.product) continue
    let p = d.products.find((p) => p.name === i.product)
    if (!p) {
      p = { name: i.product, modules: [] }
      d.products.push(p)
    }
    add(p.modules, i.module)
  }
  return d
}
