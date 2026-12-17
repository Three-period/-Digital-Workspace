import type { Item, Relation } from './model'
export type ListMode = '全部需求' | '按需求类型' | '按父子关系'
export type DisplayRow = { item: Item; depth: number; context: boolean; key: string }
export type DisplayGroup = { key: string; title: string; rows: DisplayRow[] }
export function hierarchyGroups(matchedItems: Item[], allItems: Item[], links: Relation[], mode: ListMode, includeChildrenOfMatchedParents = false): DisplayGroup[] {
  const all = new Map(allItems.map((item) => [item.id, item]))
  const matched = new Set(matchedItems.map((item) => item.id))
  const order = new Map(matchedItems.map((item, index) => [item.id, index]))
  const orderedChildren = (id: string) => (children.get(id) || []).slice().sort((a, b) => (order.get(a) ?? Number.MAX_SAFE_INTEGER) - (order.get(b) ?? Number.MAX_SAFE_INTEGER))
  const children = new Map<string, string[]>()
  const parents = new Map<string, string[]>()
  for (const link of links) if (link.type === '父子' && all.has(link.from) && all.has(link.to)) {
    children.set(link.from, [...(children.get(link.from) || []), link.to])
    parents.set(link.to, [...(parents.get(link.to) || []), link.from])
  }
  const categories = mode === '按需求类型' ? [...new Set(matchedItems.map((item) => item.category || '未分类'))].sort((a, b) => a.localeCompare(b, 'zh')) : ['']
  const groups: DisplayGroup[] = []
  for (const category of categories) {
    const scope = new Set(matchedItems.filter((item) => mode !== '按需求类型' || (item.category || '未分类') === category).map((item) => item.id))
    const rows: DisplayRow[] = []
    const addTree = (id: string, depth: number, path: Set<string>) => {
      if (path.has(id)) return
      const item = all.get(id)
      if (!item) return
      const next = new Set(path).add(id)
      rows.push({ item, depth, context: !matched.has(id), key: id + '@' + ([...path].join('/') || 'root') })
      for (const childId of orderedChildren(id)) if (scope.has(childId) || (includeChildrenOfMatchedParents && matched.has(id))) addTree(childId, depth + 1, next)
    }
    const roots = matchedItems.filter((item) => scope.has(item.id) && !(parents.get(item.id) || []).length && (children.get(item.id) || []).length)
    for (const root of roots) addTree(root.id, 0, new Set())
    for (const item of matchedItems) if (scope.has(item.id)) {
      const parentIds = parents.get(item.id) || []
      if (parentIds.length) for (const parentId of parentIds) {
        const parent = all.get(parentId)
        if (!parent) continue
        if (!rows.some((row) => row.item.id === parentId && row.depth === 0)) rows.push({ item: parent, depth: 0, context: !matched.has(parentId), key: parentId + '@context:' + item.id })
        const key = item.id + '@' + parentId
        if (!rows.some((row) => row.key === key)) rows.push({ item, depth: 1, context: false, key })
      }
      else if (!(children.get(item.id) || []).length && !rows.some((row) => row.item.id === item.id)) rows.push({ item, depth: 0, context: false, key: item.id })
      else if ((children.get(item.id) || []).length && !rows.some((row) => row.item.id === item.id)) addTree(item.id, 0, new Set())
    }
    if (mode === '按父子关系') {
      const related = rows.filter((row) => parents.has(row.item.id) || children.has(row.item.id))
      const independent = rows.filter((row) => !parents.has(row.item.id) && !children.has(row.item.id))
      if (related.length) groups.push({ key: 'related', title: '父子需求', rows: related })
      if (independent.length) groups.push({ key: 'independent', title: '独立需求', rows: independent })
    } else if (rows.length) groups.push({ key: category || 'all', title: category, rows })
  }
  return groups
}