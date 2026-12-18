import test from 'node:test'
import assert from 'node:assert/strict'
import { blank, initial, type Item } from '../src/model'
import { metrics, interval, distribution } from '../src/metrics'

const now = new Date(2026, 0, 10)
function item(id: string, delta: Partial<Item> = {}): Item {
  return {
    ...blank(),
    id,
    title: id,
    verdict: '有效',
    product: 'a',
    created: now.toISOString(),
    ...delta,
  }
}

test('跨年交付计入本季，新增按创建时间统计', () => {
  const data = initial()
  data.items = [
    item('1', {
      status: '已实现',
      created: new Date(2025, 11, 31).toISOString(),
      completed: now.toISOString(),
    }),
    item('2', { status: '待排期' }),
    item('3', { verdict: '待验证' }),
    item('4', { verdict: '无效' }),
  ]
  const m = metrics(data, 'a', false, now, '季')
  assert.equal(m.total, 4)
  assert.equal(m.waiting, 1)
  assert.equal(m.valid.length, 2)
  assert.equal(m.added, 1)
  assert.equal(m.open.length, 1)
  assert.equal(m.delivered.length, 1)
  assert.deepEqual(m.trend[0], { name: '1月', added: 1, done: 1 })
  assert.equal(interval(now, '季', -1).label, '2025年第4季度')
  assert.equal(interval(new Date(2024, 1, 1), '月').bins[5].name, '26–29日')
})

test('有效叶子去重，已实现优先，敏感数据和其他产品排除', () => {
  const data = initial()
  data.items = [
    item('1'),
    item('2'),
    item('3'),
    item('4', { status: '已实现', completed: now.toISOString() }),
    item('5', { sensitive: true }),
    item('6', { product: 'b' }),
  ]
  data.links = [
    { type: '父子', from: '1', to: '2', reason: '' },
    { type: '重复', from: '2', to: '3', reason: '' },
    { type: '重复', from: '4', to: '3', reason: '' },
  ]
  const all = metrics(data, '', false, now, '年')
  assert.deepEqual(
    distribution(all.valid, (i) => i.product),
    [
      ['a', 2],
      ['b', 1],
    ],
  )
  const report = metrics(data, 'a', true, now, '月')
  assert.deepEqual(
    report.valid.map((i) => i.id),
    ['4'],
  )
  assert.equal(report.trend[1].done, 1)
})
