import test from 'node:test'
import assert from 'node:assert/strict'
import { parseBatch, applyBatch, prompt } from '../src/exchange'
import { initial, type Data } from '../src/model'

function load(raw: unknown, data: Data = initial()) {
  return parseBatch(JSON.stringify(raw), data)
}
const make = () => applyBatch(load({ title: 'A', tags: ['x'], original: '原始' }), initial())

test('导入支持代码块、内部关联与历史关联', () => {
  const data = make(),
    id = data.items[0].id
  const payload = {
    items: [
      { ref: 'B', title: 'B' },
      { ref: 'C', title: 'C' },
    ],
    links: [
      { from: id, to: 'B', type: '递进' },
      { from: 'B', to: 'C', type: '依赖' },
    ],
  }
  const batch = parseBatch('```json\n' + JSON.stringify(payload) + '\n```', data)
  const updated = applyBatch(batch, data)
  assert.equal(data.items.length, 1)
  assert.equal(updated.links.length, 2)
  assert.equal(updated.links[0].to, updated.items.find((i) => i.title === 'B')?.id)
  batch.rows[1].selected = false
  assert.equal(applyBatch(batch, data).links.length, 1)
})
test('更新需要勾选且保留未提供字段', () => {
  const data = make(),
    id = data.items[0].id
  const batch = load({ id, status: '已实现', verdict: '有效' }, data)
  assert.throws(() => applyBatch(batch, data))
  batch.rows[0].selected = true
  const item = applyBatch(batch, data).items[0]
  assert.equal(item.id, id)
  assert.equal(item.title, 'A')
  assert.ok(item.completed)
  assert.equal(data.items[0].status, '待排期')
})
test('旧状态导入时兼容迁移为待排期', () => { const batch = load({ title: '旧状态需求', status: '已搁置' }); assert.equal(batch.rows[0].item.status, '待排期') })
test('同名需求只合并反馈与标签', () => {
  const data = make()
  const batch = load({ title: ' ａ ', tags: ['x', 'y'], original: '反馈' }, data)
  assert.ok(!batch.rows[0].selected)
  batch.rows[0].selected = true
  const updated = applyBatch(batch, data)
  assert.equal(updated.items.length, 1)
  assert.equal(updated.items[0].original, '原始\n反馈')
  assert.deepEqual(updated.items[0].tags, ['x', 'y'])
})
test('拒绝错误字段、编号、循环和重复条目', () => {
  for (const raw of [
    null,
    {},
    [],
    { title: 'X', id: 'NONE' },
    { title: 'X', ratings: { value: 6 } },
    { title: 'X', verdict: '可能' },
    { items: [{ title: 'A' }], links: [{ from: 'N1', to: 'X', type: '递进' }] },
  ]) {
    assert.throws(() => load(raw))
  }
  assert.throws(() => applyBatch(load([{ title: 'A' }, { title: 'A' }]), initial()))
  const cyclic = load({
    items: [{ title: 'A' }, { title: 'B' }],
    links: [
      { from: 'N1', to: 'N2', type: '依赖' },
      { from: 'N2', to: 'N1', type: '依赖' },
    ],
  })
  assert.throws(() => applyBatch(cyclic, initial()))
})
test('摘要排除敏感项', () => {
  const data = make()
  data.items[0].sensitive = true
  data.items[0].title = '敏感标题'
  assert.ok(!prompt(data, '', data.items, true).includes('敏感标题'))
})

import { toJson, excelRows } from '../src/excel'
import writeXlsx from 'write-excel-file/browser'
import { readSheet } from 'read-excel-file/node'

test('Excel 生成导出和重新解析，保留评级及标签', async () => {
  const data = make()
  data.items[0].ratings.value = 3
  const file = await writeXlsx(excelRows(data.items, data.rule)).toArrayBuffer()
  const sheet = await readSheet(Buffer.from(file))
  const batch = parseBatch(toJson(sheet), data)
  assert.deepEqual(batch.rows[0].item, data.items[0])
  assert.equal(batch.rows[0].selected, false)
  assert.throws(() =>
    toJson([
      ['编号', '需求名称'],
      ['R-001', null],
    ]),
  )
  const input = parseBatch(
    toJson([
      ['编号', '需求名称'],
      [null, '独立需求'],
    ]),
    data,
  )
  assert.equal(input.rows[0].selected, true)
})
test('添加与实现时间可导入更新，旧格式仍可导入', () => {
  const data = make()
  const batch = load(
    {
      id: data.items[0].id,
      status: '已实现',
      created: '2026-11-01T08:00:00+08:00',
      completed: '2026-12-01T09:00:00+08:00',
    },
    data,
  )
  batch.rows[0].selected = true
  const i = applyBatch(batch, data).items[0]
  assert.equal(i.created, '2026-11-01T08:00:00+08:00')
  assert.equal(i.completed, '2026-12-01T09:00:00+08:00')
  assert.throws(() => load({ title: '无效日期', created: 'bad' }, data), /时间格式无效/)
})

test('沿用原导入规则，旧 Excel 时间表头仍可识别', () => {
  const batch = parseBatch(
    toJson([
      ['需求名称', '类型', '状态', '创建时间', '完成时间'],
      ['旧表格需求', '新类型', '已实现', '2026-11-01T10:00:00Z', '2026-12-01T10:00:00Z'],
    ]),
    initial(),
  )
  const [item] = applyBatch(batch, initial()).items
  assert.equal(item.category, '新类型')
  assert.equal(item.created, '2026-11-01T10:00:00Z')
  assert.equal(item.completed, '2026-12-01T10:00:00Z')
})
