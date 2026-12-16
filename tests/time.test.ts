import test from 'node:test'
import assert from 'node:assert/strict'
import { compareTime, emptyRange, inRange, localTime, validRange } from '../src/time'

test('日期范围包含起止日，并可仅设置一端', () => {
  const date = (d: string) => new Date(d).toISOString()
  const range = { start: '2026-11-01', end: '2026-11-30' }
  assert.equal(inRange(date('2026-11-01T00:00:00'), range), true)
  assert.equal(inRange(date('2026-11-30T23:59:59.999'), range), true)
  assert.equal(inRange(date('2026-12-01T00:00:00'), range), false)
  assert.equal(inRange(date('2026-10-31T23:59:59'), range), false)
  assert.equal(inRange(date('2026-12-01T00:00:00'), { ...range, end: '' }), true)
  assert.equal(inRange(date('2026-10-31T00:00:00'), { ...range, start: '' }), true)
  assert.equal(inRange('', range), false)
  assert.equal(inRange('', emptyRange), true)
  assert.equal(validRange({ start: '2026-12-01', end: '2026-11-01' }), false)
  assert.equal(inRange(date('2026-11-15T12:00'), { start: '2026-12-01', end: '2026-11-01' }), false)
})

test('日期排序依据实际时间，空值始终在最后', () => {
  const a = '2026-12-01T08:00:00+08:00'
  const b = '2026-12-01T01:00:00Z'
  assert.ok(compareTime(a, b) > 0)
  assert.ok(compareTime(a, b, true) < 0)
  for (const ascending of [true, false]) {
    assert.ok(compareTime('', b, ascending) > 0)
    assert.ok(compareTime(a, '', ascending) < 0)
    assert.equal(compareTime('', '', ascending), 0)
  }
  assert.equal(localTime(''), '')
})
