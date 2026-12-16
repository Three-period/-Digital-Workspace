import type { Item, Relation } from './model'

export type Point = { x: number; y: number }
export type Positions = Record<string, Point>
const X = 350
const Y = 144

// The layout is a view only. Every original relation is still rendered separately.
export function graphLayout(items: Item[], links: Relation[]): Positions {
  const ids = items.map((i) => i.id).sort((a, b) => a.localeCompare(b, 'en', { numeric: true }))
  const known = new Set(ids)
  const valid = links.filter((l) => known.has(l.from) && known.has(l.to))
  const neighbors = new Map(ids.map((id) => [id, [] as string[]]))
  for (const { from, to } of valid) {
    neighbors.get(from)!.push(to)
    neighbors.get(to)!.push(from)
  }
  const result: Positions = Object.create(null)
  const seen = new Set<string>()
  const shelfWidth = Math.max(3, Math.ceil(Math.sqrt(ids.length * 1.5))) * X
  let left = 0,
    top = 0,
    shelfHeight = 0

  for (const first of ids) {
    if (seen.has(first)) continue
    const component = [first]
    seen.add(first)
    for (let i = 0; i < component.length; i++) {
      for (const id of neighbors.get(component[i])!) {
        if (!seen.has(id)) {
          seen.add(id)
          component.push(id)
        }
      }
    }
    const members = new Set(component)
    const edges = valid.filter((l) => members.has(l.from))
    const positions = componentLayout(component, edges)
    const points = Object.values(positions)
    const width = Math.max(...points.map((p) => p.x)) + X
    const height = Math.max(...points.map((p) => p.y)) + Y
    if (left && left + width > shelfWidth) {
      left = 0
      top += shelfHeight + Y / 2
      shelfHeight = 0
    }
    for (const [id, p] of Object.entries(positions)) result[id] = { x: left + p.x, y: top + p.y }
    left += width
    shelfHeight = Math.max(shelfHeight, height)
  }
  return Object.fromEntries(Object.entries(result))
}

function componentLayout(ids: string[], links: Relation[]): Positions {
  const parents = links.filter((l) => l.type === '父子')
  // Explicit parent/child links define hierarchy. In a component without them,
  // use dependency/progression for reading order without changing relation types.
  const order = parents.length ? parents : links.filter((l) => ['依赖', '递进'].includes(l.type))
  const outgoing = new Map(ids.map((id) => [id, [] as string[]]))
  const incoming = new Map(ids.map((id) => [id, [] as string[]]))
  function reaches(start: string, target: string) {
    const queue = [start],
      seen = new Set(queue)
    for (let i = 0; i < queue.length; i++) {
      if (queue[i] === target) return true
      for (const next of outgoing.get(queue[i])!)
        if (!seen.has(next)) {
          seen.add(next)
          queue.push(next)
        }
    }
    return false
  }
  for (const { from, to } of order) {
    if (from === to || outgoing.get(from)!.includes(to) || reaches(to, from)) continue
    outgoing.get(from)!.push(to)
    incoming.get(to)!.push(from)
  }
  // Longest DAG depth: all explicit parents precede their children, including multiple parents.
  const rank = new Map(ids.map((id) => [id, 0]))
  const indegree = new Map(ids.map((id) => [id, incoming.get(id)!.length]))
  const queue = ids.filter((id) => indegree.get(id) === 0)
  for (let i = 0; i < queue.length; i++) {
    const id = queue[i]
    for (const child of outgoing.get(id)!) {
      rank.set(child, Math.max(rank.get(child)!, rank.get(id)! + 1))
      indegree.set(child, indegree.get(child)! - 1)
      if (!indegree.get(child)) queue.push(child)
    }
  }
  const children = new Map(ids.map((id) => [id, [] as string[]]))
  const roots: string[] = []
  for (const id of ids) {
    const parent = incoming
      .get(id)!
      .slice()
      .sort((a, b) => rank.get(b)! - rank.get(a)!)[0]
    if (parent) children.get(parent)!.push(id)
    else roots.push(id)
  }

  // Collaboration is lateral, never hierarchical. Attach free peers to the
  // nearest structural anchor, or group collaboration-only components together.
  const cooperation = new Map(ids.map((id) => [id, [] as string[]]))
  for (const { from, to, type } of links)
    if (type === '协同') {
      cooperation.get(from)!.push(to)
      cooperation.get(to)!.push(from)
    }
  const structural = ids.filter((id) => incoming.get(id)!.length || outgoing.get(id)!.length)
  const assigned = new Set(structural)
  const peers = new Map(ids.map((id) => [id, [] as string[]]))
  const owner = new Map(structural.map((id) => [id, id]))
  function spread(queue: string[]) {
    for (let i = 0; i < queue.length; i++) {
      const anchor = owner.get(queue[i])!
      for (const peer of cooperation.get(queue[i])!) {
        if (assigned.has(peer)) continue
        assigned.add(peer)
        owner.set(peer, anchor)
        peers.get(anchor)!.push(peer)
        rank.set(peer, rank.get(anchor)!)
        queue.push(peer)
      }
    }
  }
  spread([...structural])
  for (const id of ids) {
    if (assigned.has(id)) continue
    assigned.add(id)
    owner.set(id, id)
    spread([id])
  }
  // Put cooperating siblings beside each other when hierarchy permits.
  function adjacentOrder(group: string[]) {
    const remaining = new Set(group)
    const sorted: string[] = []
    for (const start of group) {
      if (!remaining.delete(start)) continue
      const cluster = [start]
      for (let i = 0; i < cluster.length; i++)
        for (const peer of cooperation.get(cluster[i])!) if (remaining.delete(peer)) cluster.push(peer)
      sorted.push(...cluster)
    }
    return sorted
  }

  const treeRoots = adjacentOrder(
    roots.filter((id) => owner.get(id) === undefined || owner.get(id) === id),
  )
  const span = new Map<string, number>()
  // Reverse topological order avoids recursion depth limits on long requirement chains.
  for (const id of [...queue].reverse()) {
    const descendants = children.get(id)!.reduce((sum, child) => sum + span.get(child)!, 0)
    span.set(id, Math.max(1 + peers.get(id)!.length, descendants))
  }
  const positions: Positions = Object.create(null)
  const tasks: { id: string; start: number }[] = []
  let row = 0
  for (const id of treeRoots) {
    tasks.push({ id, start: row })
    row += span.get(id)!
  }
  for (let i = 0; i < tasks.length; i++) {
    const { id, start } = tasks[i]
    const height = span.get(id)!
    const nearby = peers.get(id)!
    const x = rank.get(id)! * X
    const y = (start + (height - 1 - nearby.length) / 2) * Y
    positions[id] = { x, y }
    nearby.forEach((peer, n) => {
      positions[peer] = { x, y: y + (n + 1) * Y }
    })
    const branches = adjacentOrder(children.get(id)!)
    const childrenHeight = branches.reduce((sum, child) => sum + span.get(child)!, 0)
    let next = start + (height - childrenHeight) / 2
    for (const child of branches) {
      tasks.push({ id: child, start: next })
      next += span.get(child)!
    }
  }
  return positions
}
