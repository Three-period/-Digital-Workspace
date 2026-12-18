import test from 'node:test'
import assert from 'node:assert/strict'
import { blank, initial, type Item, type Relation } from '../src/model'
import { recommend, previewCycle } from '../src/planning'

function item(id: string, fields: Partial<Item> = {}): Item {
  return {
    ...blank(),
    id,
    verdict: '有效',
    effort: 2,
    ratings: { value: 4, leverage: 4, difficulty: 2, time: 2, urgency: 4 },
    ...fields,
  }
}
const relation = (from: string, to: string, type: Relation['type'] = '依赖') => ({
  from,
  to,
  type,
  reason: '',
})

test('依赖约束跨等级排序，筛选不绕过未完成前置', () => {
  const items = [item('B', { override: 'P0' }), item('A', { override: 'P3' }), item('C')]
  const data = {
    ...initial(),
    items,
    links: [relation('A', 'B'), relation('B', 'C')],
  }
  assert.deepEqual(
    recommend(data, items).map((r) => r.item.id),
    ['A', 'B', 'C'],
  )
  assert.deepEqual(
    recommend(data, [items[0], items[2]]).map((r) => r.note),
    ['等待 A', '等待 B'],
  )
  items[1].status = '已实现'
  assert.equal(recommend(data, [items[0]])[0].rank, 1)
})

test('递进影响同级顺序，不影响单独排期，不会因循环而阻塞', () => {
  const items = [item('A'), item('B')]
  const data = { ...initial(), items, links: [relation('B', 'A', '递进')] }
  assert.equal(recommend(data, items)[0].item.id, 'B')
  assert.equal(recommend(data, [items[0]])[0].rank, 1)
  data.links.push(relation('A', 'B', '递进'))
  assert.deepEqual(
    recommend(data, items).map((r) => r.rank),
    [1, 2],
  )
})

test('容量扣减周期内筛选外已安排人天，排除未知工时、依赖未排入与无效项', () => {
  const items = [
    item('A', { effort: 3 }),
    item('B'),
    item('C', { effort: 0 }),
    item('D'),
    item('E', { verdict: '无效' }),
    item('F', { cycle: 'v1' }),
  ]
  const data = { ...initial(), items, links: [relation('A', 'B')] }
  const rows = recommend(data, items.slice(0, -1))
  const plan = previewCycle(data, rows, 'v1', 4)
  assert.deepEqual([...plan.add], ['D'])
  assert.equal(plan.skipped.get('B'), '前置未纳入')
  assert.equal(plan.used, 4)
  items[5].effort = 0
  assert.equal(previewCycle(data, rows, 'v1', 4).add.size, 0)
})

test('待排期可进入推荐，已安排和未评估需求不重复加入新周期', () => {
  const items = [
    item('A', { ratings: blank().ratings }),
    item('B', { cycle: 'v2' }),
    item('C', { status: '待排期' }),
  ]
  const data = { ...initial(), items, links: [relation('B', 'A')] }
  assert.deepEqual([...previewCycle(data, recommend(data, items), 'v1', 10).add], ['C'])
})
