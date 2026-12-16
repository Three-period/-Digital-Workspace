import test from 'node:test'
import assert from 'node:assert/strict'
import { graphLayout, type Positions } from '../src/graphLayout'
import { blank, type Relation } from '../src/model'
const items = (...ids: string[]) => ids.map((id) => ({ ...blank(), id, title: id }))
const relation = (from: string, to: string, type: Relation['type']): Relation => ({
  from,
  to,
  type,
  reason: '',
})
function noOverlap(positions: Positions, total: number) {
  const points = Object.values(positions)
  assert.equal(points.length, total)
  for (const [i, a] of points.entries()) {
    assert.ok(Number.isFinite(a.x) && Number.isFinite(a.y))
    for (const b of points.slice(i + 1))
      assert.ok(Math.abs(a.x - b.x) >= 214 || Math.abs(a.y - b.y) >= 84)
  }
}

test('父子关系分层，协同需求在关联项旁边，其他关系不改变父子分层', () => {
  const data = items('A', 'B', 'C', 'D', 'E')
  const links = [
    relation('A', 'B', '父子'),
    relation('A', 'C', '父子'),
    relation('B', 'D', '协同'),
    relation('D', 'E', '协同'),
    relation('C', 'B', '递进'),
  ]
  const snapshot = JSON.stringify({ data, links })
  const p = graphLayout(data, links)
  assert.ok(p.A.x < p.B.x && p.A.x < p.C.x)
  assert.equal(p.B.x, p.C.x)
  assert.equal(p.B.x, p.D.x)
  assert.equal(p.D.x, p.E.x)
  assert.ok(Math.abs(p.B.y - p.D.y) < 150 && Math.abs(p.D.y - p.E.y) < 150)
  assert.ok(p.A.y >= Math.min(p.B.y, p.C.y) && p.A.y <= Math.max(p.B.y, p.C.y))
  noOverlap(p, 5)
  assert.equal(JSON.stringify({ data, links }), snapshot)
})

test('多父项、兄弟协同、多独立组件均无重复节点或卡片覆盖', () => {
  const data = items('A', 'B', 'C', 'D', 'E', 'F', 'G', 'H')
  const links = [
    relation('A', 'B', '父子'),
    relation('C', 'B', '父子'),
    relation('B', 'D', '父子'),
    relation('B', 'E', '父子'),
    relation('D', 'E', '协同'),
    relation('F', 'G', '协同'),
  ]
  const p = graphLayout(data, links)
  assert.ok(p.A.x < p.B.x && p.C.x < p.B.x && p.B.x < p.D.x)
  assert.equal(p.D.x, p.E.x)
  assert.equal(p.F.x, p.G.x)
  assert.deepEqual(graphLayout(data, links), p)
  noOverlap(p, 8)
})

test('非父子组件保持递进阅读方向，交叉关系成环和空筛选安全', () => {
  const data = items('A', 'B', 'C', 'D')
  const links = [relation('A', 'B', '递进'), relation('B', 'C', '依赖'), relation('C', 'A', '递进')]
  const p = graphLayout(data, links)
  assert.ok(p.A.x < p.B.x && p.B.x < p.C.x)
  noOverlap(p, 4)
  assert.deepEqual(graphLayout([], links), {})
  noOverlap(graphLayout(data.slice(1, 3), links), 2)
})

test('历史备份中的特殊编号仍作为普通节点展示', () => {
  const p = graphLayout(items('__proto__', 'constructor'), [
    relation('__proto__', 'constructor', '父子'),
  ])
  assert.equal(Object.keys(p).length, 2)
  assert.ok(p['__proto__'].x < p['constructor'].x)
})
