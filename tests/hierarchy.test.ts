import { test } from 'node:test'
import assert from 'node:assert/strict'
import { hierarchyGroups } from '../src/hierarchy'
import { blank, type Item, type Relation } from '../src/model'
const item = (id: string, category = '功能需求'): Item => ({ ...blank(), id, title: id, category, created: '2026-01-01T00:00:00.000Z', updated: '2026-01-01T00:00:00.000Z' })
const links: Relation[] = [
  { from: 'A', to: 'C', type: '父子', reason: '' },
  { from: 'B', to: 'C', type: '父子', reason: '' },
]
test('多父需求在每个父需求下展示，但保持同一需求 ID', () => {
  const all = [item('A'), item('B'), item('C')]
  const groups = hierarchyGroups(all, all, links, '全部需求')
  const rows = groups.flatMap((group) => group.rows)
  assert.equal(rows.filter((row) => row.item.id === 'C').length, 2)
  assert.equal(new Set(rows.filter((row) => row.item.id === 'C').map((row) => row.item.id)).size, 1)
  assert.deepEqual(rows.filter((row) => row.item.id === 'C').map((row) => row.depth), [1, 1])
})
test('筛选子需求时保留父项上下文，筛选父需求时展示子项上下文', () => {
  const all = [item('A'), item('B'), item('C')]
  const child = hierarchyGroups([all[2]], all, links, '全部需求')
  assert.equal(child.flatMap((group) => group.rows).filter((row) => row.item.id === 'C').length, 2)
  assert.ok(child.flatMap((group) => group.rows).filter((row) => row.item.id === 'A' || row.item.id === 'B').every((row) => row.context))
  const parent = hierarchyGroups([all[0]], all, links, '全部需求', true)
  assert.ok(parent.flatMap((group) => group.rows).some((row) => row.item.id === 'C' && row.context))
})
test('按需求类型分组，同时保留父子上下文', () => {
  const all = [item('A', '业务需求'), item('C', '功能需求')]
  const groups = hierarchyGroups(all, all, [{ from: 'A', to: 'C', type: '父子', reason: '' }], '按需求类型')
  assert.equal(groups.length, 2)
  assert.ok(groups.some((group) => group.rows.some((row) => row.item.id === 'A' && row.context)))
  assert.ok(groups.some((group) => group.rows.some((row) => row.item.id === 'C')))
})
// Coverage: multi-parent display, contextual rows, and category grouping.
