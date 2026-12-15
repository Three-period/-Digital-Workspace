import { useEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import { BarChart3, ChevronLeft, ChevronRight, Maximize, Printer, Presentation, X } from 'lucide-react'
import { statuses, type Item, type Props } from './model'
import { priority, score } from './core'
import { distribution, interval, metrics, type Period } from './metrics'
import './report.css'

const colors = ['#365fe7', '#14aa91', '#f0a13e', '#8f77dc', '#98a4bc']

function Trend({ trend }: { trend: ReturnType<typeof metrics>['trend'] }) {
  const max = Math.max(1, ...trend.flatMap((t) => [t.added, t.done]))
  return (
    <div className="rp-chart">
      {trend.map((t) => (
        <div key={t.name}>
          <div className="rp-pair">
            {[t.added, t.done].map((n, i) => (
              <div
                key={i}
                style={{ height: (100 * n) / max + '%', background: colors[i] }}
                title={t.name + (i ? '交付' : '新增') + n + ' 项'}
              >
                <span>{n}</span>
              </div>
            ))}
          </div>
          <small>{t.name}</small>
        </div>
      ))}
    </div>
  )
}

function Breakdown({ title, groups }: { title: string; groups: [string, number][] }) {
  const total = groups.reduce((sum, g) => sum + g[1], 0)
  return (
    <section className="panel">
      <h2>{title}</h2>
      <div className="rp-breakdown">
        {groups.map(([name, n], i) => (
          <div key={name}>
            <span title={name}>{name}</span>
            <div>
              <div
                style={{
                  width: (100 * n) / (total || 1) + '%',
                  background: colors[i % 5],
                }}
              />
            </div>
            <b>{n}</b>
          </div>
        ))}
      </div>
    </section>
  )
}

function Matrix({ items }: { items: Item[] }) {
  const rated = items.filter(({ ratings: r }) => r.time && r.difficulty && r.value)
  const grouped = distribution(
    rated,
    (i) =>
      (i.ratings.time + i.ratings.difficulty <= 6 ? '低' : '高') +
      '成本 · ' +
      (i.ratings.value >= 4 ? '高' : '低') +
      '收益',
  )
  return (
    <section className="panel">
      <h2>
        成本与收益 <small>未完成 · {rated.length} 项已评估</small>
      </h2>
      <div className="rp-matrix">
        {['低成本 · 高收益', '高成本 · 高收益', '低成本 · 低收益', '高成本 · 低收益'].map((name) => (
          <div key={name}>
            <strong>{grouped.find((g) => g[0] === name)?.[1] || 0}</strong>
            {name}
          </div>
        ))}
      </div>
      <small>难度与耗时均分 ≤ 3 为低成本，收益 ≥ 4 为高收益</small>
    </section>
  )
}

export default function Report({ data, edit }: Props) {
  const [product, setProduct] = useState('')
  const [period, setPeriod] = useState<Period>('月')
  const [date, setDate] = useState(() => new Date())
  const [show, setShow] = useState(false)
  const [hide, setHide] = useState(false)
  const safe = show || hide
  const range = interval(date, period)
  const names = [
    ...new Set(
      data.items
        .filter((i) => !safe || !i.sensitive)
        .map((i) => i.product)
        .filter(Boolean),
    ),
  ]
  const hiddenSelection = product && !names.includes(product)
  const current = hiddenSelection ? '所选产品' : product
  const m = metrics(data, product, safe, date, period)
  const count = m.valid.length
  const grade = (i: Item) => priority(i, data.rule) || '待评估'
  const pending = m.open
    .filter((i) => i.status !== '已搁置')
    .sort(
      (a, b) =>
        grade(a).localeCompare(grade(b), 'en') ||
        (score(b, data.rule) || 0) - (score(a, data.rule) || 0),
    )
    .slice(0, 5)
  const cards = [
    ['有效需求', count, '累计收纳 ' + m.total + ' 条 · 待验证 ' + m.waiting + ' 条'],
    [
      '已实现',
      m.done.length,
      '完成率 ' + (count ? ((m.done.length * 100) / count).toFixed(1) + '%' : '—'),
    ],
    ['未完成', m.open.length, '含搁置 ' + m.open.filter((i) => i.status === '已搁置').length + ' 项'],
    ['本期新增', m.added, range.label],
    ['本期交付', m.delivered.length, range.label],
  ]
  useEffect(() => {
    if (!show) return
    const exit = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !document.fullscreenElement) setShow(false)
    }
    const style = document.body.style
    const background = document.getElementById('root')
    if (background) background.inert = true
    const old = style.overflow
    style.overflow = 'hidden'
    document.addEventListener('keydown', exit)
    return () => {
      if (background) background.inert = false
      style.overflow = old
      document.removeEventListener('keydown', exit)
    }
  }, [show])
  const list = (items: Item[], done: boolean) => (
    <section className="panel">
      <h2>
        {done ? '本期交付成果' : '下一步重点'}{' '}
        <small>{done ? range.label : '未搁置 · 优先级前五'}</small>
      </h2>
      {items.length ? (
        <div className="rp-list">
          {items.map((i) => {
            const line = (
              <>
                <b>
                  {done
                    ? new Date(i.completed).toLocaleDateString('zh-CN', {
                        month: '2-digit',
                        day: '2-digit',
                      })
                    : grade(i)}
                </b>
                <div>
                  {i.title}
                  <small>{[i.product, done ? i.benefit : i.cycle].filter(Boolean).join(' · ')}</small>
                </div>
                <small>{i.status}</small>
              </>
            )
            return show ? (
              <div key={i.id}>{line}</div>
            ) : (
              <button key={i.id} onClick={() => edit(i.id)}>
                {line}
              </button>
            )
          })}
        </div>
      ) : (
        <p className="muted">{done ? '本期暂无交付' : '暂无待推进需求'}</p>
      )}
    </section>
  )
  const body = (
    <div className="rp-page">
      <div className="rp-heading">
        <h1>{show ? '需求进展汇报' : '运营看板'}</h1>
        <div className="row">
          {show ? (
            <>
              <button onClick={() => window.print()}>
                <Printer size={16} />
                打印 / PDF
              </button>
              {document.fullscreenEnabled && (
                <button
                  onClick={() => {
                    if (document.fullscreenElement) void document.exitFullscreen()
                    else void document.body.requestFullscreen().catch(() => {})
                  }}
                >
                  <Maximize size={16} />
                  切换全屏
                </button>
              )}
              <button
                autoFocus
                onClick={() => {
                  if (document.fullscreenElement) void document.exitFullscreen()
                  setShow(false)
                }}
              >
                <X size={16} />
                退出汇报
              </button>
            </>
          ) : (
            <>
              <label className="rp-check">
                <input type="checkbox" checked={hide} onChange={(e) => setHide(e.target.checked)} />
                隐藏敏感需求
              </label>
              <button className="primary" onClick={() => setShow(true)}>
                <Presentation size={16} />
                汇报模式
              </button>
            </>
          )}
        </div>
      </div>
      {show ? (
        <p className="muted">
          {current || '全部产品'} · {range.label} · 已隐藏敏感需求
        </p>
      ) : (
        <div className="rp-tools row">
          <select aria-label="筛选产品" value={product} onChange={(e) => setProduct(e.target.value)}>
            <option value="">全部产品</option>
            {hiddenSelection && <option value={product}>所选产品（已隐藏）</option>}
            {names.map((n) => (
              <option key={n}>{n}</option>
            ))}
          </select>
          <select
            aria-label="统计周期"
            value={period}
            onChange={(e) => setPeriod(e.target.value as Period)}
          >
            {['月', '季', '年'].map((p) => (
              <option key={p} value={p}>
                按{p}
              </option>
            ))}
          </select>
          <div className="row">
            <button aria-label="上一期" onClick={() => setDate(interval(date, period, -1).start)}>
              <ChevronLeft size={16} />
            </button>
            <b>{range.label}</b>
            <button
              disabled={+range.end > Date.now()}
              aria-label="下一期"
              onClick={() => setDate(range.end)}
            >
              <ChevronRight size={16} />
            </button>
          </div>
          {+range.end <= Date.now() && <button onClick={() => setDate(new Date())}>回到本期</button>}
        </div>
      )}
      <div className="rp-cards">
        {cards.map(([title, n, text], i) => (
          <div key={title} className="panel">
            <span>{title}</span>
            <strong
              style={{
                color: i === 1 || i === 4 ? colors[1] : i === 3 ? colors[0] : undefined,
              }}
            >
              {n}
            </strong>
            <small>{text}</small>
          </div>
        ))}
      </div>
      {!count ? (
        <section className="panel rp-empty">
          <BarChart3 size={30} />
          <h2>{m.total ? '暂无有效需求' : '暂无统计数据'}</h2>
          {!show && (
            <>
              <p className="muted">
                {m.total
                  ? '确认需求有效后，即可查看分布与趋势。'
                  : '在需求池添加或导入需求，进度会自动更新。'}
              </p>
              <button onClick={() => edit()}>新建需求</button>
            </>
          )}
        </section>
      ) : (
        <>
          <small>当前有效需求已排除父项并合并重复项。新增按创建时间统计，交付按完成时间统计。</small>
          <div className="rp-grid rp-leading">
            <section className="panel">
              <h2>
                新增与交付 <small>{range.label}</small>
              </h2>
              <div className="rp-key">
                <i />
                新增
                <i />
                交付
              </div>
              <Trend trend={m.trend} />
            </section>
            <Breakdown
              title="当前状态"
              groups={statuses.map((s) => [s, m.valid.filter((i) => i.status === s).length])}
            />
          </div>
          <div className="rp-grid rp-trio">
            <Breakdown
              title="优先级分布"
              groups={distribution(m.valid, grade).sort(([a], [b]) => a.localeCompare(b, 'en'))}
            />
            <Breakdown
              title={current ? '所属模块' : '产品分布'}
              groups={distribution(m.valid, (i) => (current ? i.module : i.product))}
            />
            <Breakdown title="来源部门" groups={distribution(m.valid, (i) => i.department)} />
          </div>
          <div className="rp-grid">
            {list(pending, false)}
            <Matrix items={m.open} />
          </div>
          {list(m.delivered, true)}
        </>
      )}
    </div>
  )
  return show
    ? createPortal(
        <div role="dialog" aria-modal="true" aria-label="需求进展汇报" className="rp-presentation">
          {body}
        </div>,
        document.body,
      )
    : body
}
