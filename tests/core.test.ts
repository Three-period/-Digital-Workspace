import { test } from 'node:test'
import assert from 'node:assert/strict'
import { initial, blank, defaultRule } from '../src/model'
import { score, priority, validate, stamp, collect, migrateLegacyStatuses } from '../src/core'
test('默认权重，手工覆盖与缺失值', () => {
  const a = blank()
  assert.equal(score(a, defaultRule), null)
  a.ratings = { value: 5, leverage: 5, difficulty: 3, time: 3, urgency: 4 }
  assert.equal(score(a, defaultRule), 86)
  assert.equal(priority(a, defaultRule), 'P0')
  a.override = 'P2'
  assert.equal(priority(a, defaultRule), 'P2')
})
test('备份拒绝不完整对象与循环，字典增量收集', () => {
  const d = initial()
  d.items = ['A', 'B'].map((id) => stamp({ ...blank(), id, title: id, product: '产品', tags: ['效率'] }))
  assert.equal(collect(d).products.length, 1)
  assert.deepEqual(collect(d).tags, ['效率'])
  validate(d)
  assert.throws(() =>
    validate({
      ...d,
      links: [
        { from: 'A', to: 'B', type: '父子', reason: '' },
        { from: 'B', to: 'A', type: '父子', reason: '' },
      ],
    }),
  )
  assert.throws(() => validate({ ...d, items: [blank()] }))
})

test('旧状态自动迁移为待排期，其他状态与关联不变', () => {
  const d = initial()
  d.items = ['A', 'B', 'C'].map((id) => stamp({ ...blank(), id, title: id }))
  d.items[0].status = '已搁置' as never
  d.items[1].status = '未排期' as never
  d.items[2].status = '实现中'
  d.links = [{ from: 'A', to: 'C', type: '递进', reason: '先后关系' }]
  const migrated = migrateLegacyStatuses(d)
  assert.deepEqual(migrated.items.map((i) => i.status), ['待排期', '待排期', '实现中'])
  assert.deepEqual(migrated.links, d.links)
  assert.equal(migrateLegacyStatuses(migrated), migrated)
  validate(migrated)
})
