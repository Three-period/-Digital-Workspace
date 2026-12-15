import { useMemo, useState } from 'react'
import { CalendarRange, Check, ChevronRight, ListOrdered } from 'lucide-react'
import { stamp } from './core'
import type { Item, Props } from './model'
import { previewCycle, recommend } from './planning'
import './plan.css'

export default function Plan({ data, items, save, edit }: Props & { items: Item[] }) {
  const [cycle, setCycle] = useState('')
  const [capacity, setCapacity] = useState('')
  const [busy, setBusy] = useState(false)
  const rows = useMemo(() => recommend(data, items), [data, items])
  const name = cycle.trim()
  const forecast =
    name && Number(capacity) > 0 && Number.isFinite(Number(capacity))
      ? previewCycle(data, rows, name, Number(capacity))
      : null
  const count = forecast?.add.size ?? 0
  async function apply() {
    if (!forecast || !count || busy) return
    setBusy(true)
    const next = data.items.map((item) =>
      forecast.add.has(item.id) ? stamp({ ...item, status: '待实现', cycle: name }, item) : item,
    )
    if (await save({ ...data, items: next }, `已安排 ${count} 条需求至 ${name}`)) {
      setCycle('')
      setCapacity('')
    }
    setBusy(false)
  }
  return (
    <section className="panel demand-plan">
      <div className="plan-head">
        <div className="row">
          <ListOrdered size={18} />
          <strong>推荐顺序</strong>
          <span className="muted">{rows.filter((r) => r.rank).length} 项</span>
        </div>
        <small className="muted">依赖优先满足，按等级与得分排序，同级优先考虑递进关系。</small>
      </div>
      <div className="plan-cycle">
        <CalendarRange size={18} />
        <input
          list="plan-cycles"
          value={cycle}
          placeholder="周期名称"
          aria-label="周期名称"
          onChange={(e) => setCycle(e.target.value)}
        />
        <datalist id="plan-cycles">
          {Array.from(new Set(data.items.map((i) => i.cycle).filter(Boolean))).map((c) => (
            <option key={c}>{c}</option>
          ))}
        </datalist>
        <input
          type="number"
          placeholder="总人天"
          min={0}
          step="any"
          value={capacity}
          aria-label="周期总人天"
          onChange={(e) => setCapacity(e.target.value)}
        />
        <small className="muted" aria-live="polite">
          {forecast
            ? forecast.unknown
              ? '本周期已有需求缺少工时，请先补全'
              : `已排 ${+forecast.booked.toFixed(2)} · 预计合计 ${+forecast.used.toFixed(2)} 人天${forecast.used > Number(capacity) + 1e-8 ? '，超出容量' : ''}`
            : '填写周期和总人天，预览可新增的需求。已有排期保留。'}
        </small>
        <button type="button" className="primary" disabled={!count || busy} onClick={apply}>
          确认排入{forecast ? ` ${count} 项` : ''}
        </button>
      </div>
      <div className="plan-scroll">
        <table>
          <thead>
            <tr>
              {['顺序', '需求', '等级 / 得分', '人天', '排序依据', '周期安排', ''].map((title) => (
                <th key={title}>{title}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map(({ item, rank, note, grade, points, before, helps }) => {
              const included = forecast?.add.has(item.id)
              const why =
                note ||
                [
                  before.length ? '依赖 ' + before.join('、') : '',
                  helps.length ? '有助于 ' + helps.join('、') : '',
                  item.override ? '人工定级' : '',
                ]
                  .filter(Boolean)
                  .join(' · ') ||
                (grade ? '综合评分' : '待评估')
              return (
                <tr key={item.id} className={included ? 'is-picked' : ''} onClick={() => edit(item.id)}>
                  <td>{rank ?? '—'}</td>
                  <td>
                    <button className="plan-name" type="button">
                      {item.title}
                    </button>
                    <small className="muted">
                      {item.id} · {item.status}
                    </small>
                  </td>
                  <td>
                    {grade || '—'} <span className="muted">/ {points ?? '—'}</span>
                  </td>
                  <td>{item.effort || '—'}</td>
                  <td>{why}</td>
                  <td>
                    {included ? (
                      <span className="plan-picked">
                        <Check size={14} />
                        拟排入
                      </span>
                    ) : (
                      item.cycle || forecast?.skipped.get(item.id) || '—'
                    )}
                  </td>
                  <td>
                    <ChevronRight size={15} />
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>
    </section>
  )
}
