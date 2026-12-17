import { useState, lazy, type ReactNode } from 'react'
import {
  Table2,
  CalendarRange,
  Network,
  Search,
  SlidersHorizontal,
  Download,
  Plus,
  ChevronDown,
  ListFilter,
  Columns3,
  FolderInput,
  Layers,
  Timer,
  CheckCircle2,
  ClipboardList,
  X,
} from 'lucide-react'
import { type Props, type Item, statuses, verdicts, levels } from './model'
import { priority, score, stamp } from './core'
import { activeRange, compareTime, emptyRange, inRange, validRange } from './time'
import './pool.css'
const Plan = lazy(() => import('./Plan')),
  Graph = lazy(() => import('./Graph'))
const columns = {
  product: '产品',
  category: '需求类型',
  verdict: '真实性',
  priority: '优先级',
  score: '权重',
  status: '实现状态',
  level: '层级',
  department: '部门',
  role: '角色',
  cycle: '周期',
  tags: '标签',
  created: '添加时间',
  completed: '实现时间',
  updated: '更新时间',
}
type Col = keyof typeof columns
const timeFields = ['created', 'completed'] as const
const noRanges = { created: emptyRange, completed: emptyRange }
const statNames = ['全部需求', '待验证', '待实现', '已实现']
const views = ['需求列表', '需求排期', '关系图谱']
const listModes = ['全部需求', '按需求类型', '按父子关系'] as const
type DisplayRow = { item: Item; depth: number; context: boolean; key: string }
type DisplayGroup = { key: string; title: string; rows: DisplayRow[] }
function hierarchyGroups(items: Item[], allItems: Item[], links: Props['data']['links'], mode: (typeof listModes)[number]): DisplayGroup[] {
  const matched = new Map(items.map((item) => [item.id, item]))
  const all = new Map(allItems.map((item) => [item.id, item]))
  const children = new Map<string, string[]>()
  const parents = new Map<string, string[]>()
  for (const link of links) if (link.type === '父子') {
    children.set(link.from, [...(children.get(link.from) || []), link.to])
    parents.set(link.to, [...(parents.get(link.to) || []), link.from])
  }
  const categories = mode === '按需求类型'
    ? [...new Set(items.map((item) => item.category || '未分类'))].sort((a, b) => a.localeCompare(b, 'zh'))
    : ['']
  const result: DisplayGroup[] = []
  for (const category of categories) {
    const scope = mode === '按需求类型' ? items.filter((item) => (item.category || '未分类') === category) : items
    const scopeIds = new Set(scope.map((item) => item.id))
    const rows: DisplayRow[] = []
    const visited = new Set<string>()
    const roots = allItems.filter((item) => (parents.get(item.id) || []).length === 0 && (children.get(item.id) || []).length > 0)
    const addTree = (id: string, depth: number, path: Set<string>) => {
      if (path.has(id)) return
      const item = all.get(id)
      if (!item) return
      const childIds = children.get(id) || []
      const relevantChildren = childIds.filter((childId) => {
        const child = all.get(childId)
        return child && (scopeIds.has(childId) || (mode === '按父子关系' && scopeIds.has(id)) || (mode === '全部需求' && scopeIds.has(id)) || (mode === '按需求类型' && scopeIds.has(childId)))
      })
      const ownMatch = scopeIds.has(id)
      const descendantsMatch = childIds.some((childId) => scopeIds.has(childId))
      if (!ownMatch && !descendantsMatch && !relevantChildren.length) return
      rows.push({ item, depth, context: !matched.has(id), key: `${id}@${path.size ? [...path].join('/') : 'root'}` })
      visited.add(id)
      const nextPath = new Set(path).add(id)
      for (const childId of relevantChildren) {
        if (scopeIds.has(childId) || ownMatch) addTree(childId, depth + 1, nextPath)
      }
    }
    for (const root of roots) addTree(root.id, 0, new Set())
    // A child whose parent is filtered out still keeps its parent as contextual information.
    for (const item of scope) {
      if (visited.has(item.id)) continue
      const parentIds = parents.get(item.id) || []
      if (parentIds.length) {
        for (const parentId of parentIds) {
          const parent = all.get(parentId)
          if (parent) {
            rows.push({ item: parent, depth: 0, context: true, key: `${parentId}@context:${item.id}` })
            rows.push({ item, depth: 1, context: false, key: `${item.id}@${parentId}` })
          }
        }
        visited.add(item.id)
      } else if (!(children.get(item.id) || []).length) {
        rows.push({ item, depth: 0, context: false, key: item.id })
        visited.add(item.id)
      }
    }
    if (mode === '按父子关系') {
      const kind = (item: Item) => (parents.has(item.id) ? '子需求' : children.has(item.id) ? '父需求' : '独立需求')
      const buckets = ['父需求', '子需求', '独立需求']
      for (const bucket of buckets) {
        const bucketRows = rows.filter((row) => kind(row.item) === bucket || (row.context && bucket === '父需求'))
        if (bucketRows.length) result.push({ key: `${category}:${bucket}`, title: bucket, rows: bucketRows })
      }
    } else if (rows.length) result.push({ key: category || 'all', title: category, rows })
  }
  return result
}
function Empty({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="empty">
      <svg width="160" height="116" viewBox="0 0 160 116" aria-hidden="true">
        <defs>
          <linearGradient id="paper" x2=".3" y2="1">
            <stop stopColor="#f4f8ff" />
            <stop offset="1" stopColor="#cedfff" />
          </linearGradient>
          <linearGradient id="box" x2="0" y2="1">
            <stop stopColor="#8bb2ff" />
            <stop offset="1" stopColor="#4372ed" />
          </linearGradient>
        </defs>
        <ellipse cx="80" cy="102" rx="58" ry="6" fill="#edf2fc" />
        <path d="M34 55L43 36Q44 33 48 33H112Q116 33 117 36L126 55V92H34Z" fill="#4068d6" />
        <g transform="rotate(-13 80 60)">
          <rect x="48" y="14" width="59" height="74" rx="6" fill="url(#paper)" stroke="#98b9ff" />
        </g>
        <g transform="rotate(8 80 60)">
          <rect
            x="53"
            y="12"
            width="60"
            height="77"
            rx="6"
            fill="white"
            stroke="#9cbcff"
            strokeWidth="1.6"
          />
          <path d="M65 27h21" stroke="#759ef9" strokeLinecap="round" strokeWidth="5" />
          <path d="M65 39h35M65 48h27M65 57h31" stroke="#c8dafa" strokeWidth="4" strokeLinecap="round" />
        </g>
        <path
          d="M29 58Q29 54 33 54H57Q61 54 63 60L65 65Q66 68 71 68H89Q94 68 95 65L97 60Q99 54 103 54H127Q131 54 131 58L126 92Q125 99 118 99H42Q35 99 34 92Z"
          fill="url(#box)"
        />
        <path d="M71 82h18" stroke="#e4edff" strokeWidth="4" strokeLinecap="round" />
        <path
          d="M22 30v12m-6-6h12M134 14v14m-7-7h14"
          stroke="#86adff"
          strokeWidth="2.7"
          strokeLinecap="round"
        />
        <circle cx="142" cy="71" r="3" fill="#aac5fa" />
        <circle cx="31" cy="14" r="2" fill="#85aaff" />
      </svg>
      <h2>{title}</h2>
      {children}
    </div>
  )
}
export default function Pool({
  product,
  clearProduct,
  startImport,
  alert,
  ...props
}: Props & {
  product: string
  clearProduct: () => void
  startImport: () => void
  alert: (s: string) => void
}) {
  const { data, edit, save } = props
  const [view, setView] = useState(0),
    [listMode, setListMode] = useState<(typeof listModes)[number]>('全部需求'),
    [stat, setStat] = useState(0),
    [query, setQuery] = useState(''),
    [menu, setMenu] = useState(''),
    [filters, setFilters] = useState<Record<string, string>>({}),
    [ranges, setRanges] = useState(noRanges),
    [sort, setSort] = useState('updated'),
    [group, setGroup] = useState(''),
    [shown, setShown] = useState<Col[]>([...(Object.keys(columns) as Col[]).slice(0, 6), ...timeFields]),
    [ids, setIds] = useState<string[]>([])
  const source = data.items.filter((i) => !product || product === i.product)
  const stats = [
    source,
    source.filter((i) => i.verdict === '待验证'),
    source.filter((i) => i.status === '待实现'),
    source.filter((i) => i.status === '已实现'),
  ]
  function value(i: Item, k: string): string {
    if (k === 'priority') return priority(i, data.rule) || '待评估'
    if (k === 'score') return String(score(i, data.rule) ?? '—')
    if (k === 'tags') return i.tags.join('、')
    if (k === 'created' || k === 'completed') return i[k] ? new Date(i[k]).toLocaleString() : ''
    if (k === 'updated') return new Date(i.updated).toLocaleDateString()
    return String(i[k as keyof Item] || '')
  }
  const options: Record<string, string[]> = {
    product: data.products.map((p) => p.name),
    module: [...new Set(source.map((i) => i.module).filter(Boolean))],
    category: data.categories,
    level: [...levels],
    status: [...statuses],
    verdict: [...verdicts],
    priority: ['P0', 'P1', 'P2', 'P3', '待评估'],
    department: data.departments,
    role: data.roles,
    tags: data.tags,
  }
  const active = Object.entries(filters).filter(([, v]) => v)
  const parentIds = new Set(data.links.filter((link) => link.type === '父子').map((link) => link.from))
  const childIds = new Set(data.links.filter((link) => link.type === '父子').map((link) => link.to))
  const relationship = (item: Item) => parentIds.has(item.id) && childIds.has(item.id) ? '父需求、子需求' : parentIds.has(item.id) ? '父需求' : childIds.has(item.id) ? '子需求' : '独立需求'
  const activeTimes = timeFields.filter((k) => activeRange(ranges[k]))
  const filterCount = active.length + activeTimes.length
  const items = stats[stat].filter(
    (i) =>
      activeTimes.every((k) => inRange(i[k], ranges[k])) &&
      active.every(([k, v]) => k === 'relation' ? (v === '父需求' ? parentIds.has(i.id) : v === '子需求' ? childIds.has(i.id) : v === '独立需求' ? !parentIds.has(i.id) && !childIds.has(i.id) : relationship(i) === v) : k === 'tags' ? i.tags.includes(v) : value(i, k) === v) &&
      [i.id, i.title, i.description, i.original, i.product, i.module, ...i.tags]
        .join(' ')
        .toLowerCase()
        .includes(query.toLowerCase().trim()),
  )
  const compare = (a: Item, b: Item) =>
    sort === 'score'
      ? (score(b, data.rule) ?? -1) - (score(a, data.rule) ?? -1)
      : sort === 'title'
        ? a.title.localeCompare(b.title, 'zh')
        : sort === 'updated'
          ? compareTime(a.updated, b.updated)
          : compareTime(
              a[sort.startsWith('created') ? 'created' : 'completed'],
              b[sort.startsWith('created') ? 'created' : 'completed'],
              sort.endsWith('-asc'),
            )
  items.sort(compare)
  const grouped = new Map<string, Item[]>()
  for (const i of items) {
    const key = group ? value(i, group) || '未分类' : ''
    if (!grouped.has(key)) grouped.set(key, [])
    grouped.get(key)!.push(i)
  }
  const checked = items.filter((i) => ids.includes(i.id))
  const all = items.length > 0 && items.length === checked.length
  function reset() {
    setFilters({})
    setRanges(noRanges)
    setQuery('')
    setStat(0)
    setMenu('')
    setIds([])
  }
  function toggle(k: string) {
    setMenu(menu === k ? '' : k)
  }
  async function bulk(status: Item['status']) {
    if (!status || !confirm('将选中的 ' + checked.length + ' 条需求更新为「' + status + '」？')) return
    if (
      await save(
        {
          ...data,
          items: data.items.map((i) => (checked.includes(i) ? stamp({ ...i, status }, i) : i)),
        },
        '已批量更新',
      )
    )
      setIds([])
  }
  async function output() {
    const rows = checked.length ? checked : items
    if (rows.some((i) => i.sensitive) && !confirm('包含敏感需求，确认导出？')) return
    try {
      await (await import('./excel')).exportExcel(rows, data.rule)
    } catch (e) {
      alert('导出失败，' + (e as Error).message)
    }
  }
  const head = Object.entries(columns).filter(([k]) => shown.includes(k as Col))
  const displayGroups = listMode === '全部需求' || listMode === '按需求类型' || listMode === '按父子关系'
    ? hierarchyGroups(items, source, data.links, listMode)
    : [...grouped].map(([g, rows]) => ({ key: g, title: g, rows: rows.map((item) => ({ item, depth: 0, context: false, key: item.id })) }))
  return (
    <div className="pool">
      <div className="pool-heading">
        <h1>
          需求池{' '}
          {product && (
            <button className="chip" onClick={clearProduct}>
              {product}
              <X />
            </button>
          )}
        </h1>
        <div className="row">
          <button onClick={startImport}>
            <FolderInput />从 GPT 导入
          </button>
          <button className="primary" onClick={() => edit()}>
            <Plus />
            新建需求
          </button>
        </div>
      </div>
      <div className="stats">
        {[Layers, Timer, ClipboardList, CheckCircle2].map((Icon, n) => (
          <button
            key={n}
            aria-pressed={stat === n}
            onClick={() => {
              setStat(n === stat ? 0 : n)
              setIds([])
            }}
          >
            <span>
              <Icon />
            </span>
            <div>
              {statNames[n]}
              <strong>{stats[n].length}</strong>
            </div>
          </button>
        ))}
      </div>
      <div className="panel poolbar">
        <div className="viewtabs">
          {[Table2, CalendarRange, Network].map((Icon, n) => (
            <button
              key={n}
              aria-pressed={n === view}
              onClick={() => {
                setView(n)
                setMenu('')
                setIds([])
              }}
            >
              <Icon />
              {views[n]}
            </button>
          ))}
        </div>
        {!view && (
          <div className="list-modes" role="group" aria-label="需求列表视图">
            {listModes.map((mode) => <button key={mode} aria-pressed={listMode === mode} onClick={() => setListMode(mode)}>{mode}</button>)}
          </div>
        )}
        <div className="tools">
          <label className="search">
            <Search />
            <input
              type="search"
              placeholder="搜索需求名称、编号、标签"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
          </label>
          <button aria-pressed={menu === '过滤'} onClick={() => toggle('过滤')}>
            <SlidersHorizontal />
            筛选{filterCount || ''}
          </button>
          {!view && (
            <>
              <button aria-pressed={menu === '视图'} onClick={() => toggle('视图')}>
                <ListFilter />
                分组与排序
                <ChevronDown />
              </button>
              <button title="显示列" aria-pressed={menu === '列'} onClick={() => toggle('列')}>
                <Columns3 />
              </button>
            </>
          )}
          <button onClick={output} title={checked.length ? '导出选中项' : '导出 Excel'}>
            <Download />
            导出
          </button>
        </div>
        {menu && (
          <div className="tooloptions">
            {menu === '过滤' ? (
              <>
                <label>
                  父子关系
                  <select value={filters.relation || ''} onChange={(e) => setFilters({ ...filters, relation: e.target.value })}>
                    <option value="">全部</option>
                    {['父需求', '子需求', '独立需求'].map((option) => <option key={option}>{option}</option>)}
                  </select>
                </label>
                {Object.entries(options).map(([k, opts]) => (
                  <label key={k}>
                    {k === 'relation' ? '父子关系' : columns[k as Col] || '模块'}
                    <select
                      value={filters[k] || ''}
                      onChange={(e) => setFilters({ ...filters, [k]: e.target.value })}
                    >
                      <option value="">全部</option>
                      {opts.map((o) => (
                        <option key={o}>{o}</option>
                      ))}
                    </select>
                  </label>
                ))}
                {timeFields.map((k) => (
                  <div className="date-range" key={k}>
                    <span>{columns[k]}</span>
                    {(['start', 'end'] as const).map((bound) => (
                      <label key={bound}>
                        {bound === 'start' ? '起' : '止'}
                        <input
                          type="date"
                          aria-label={columns[k] + (bound === 'start' ? '起始日期' : '截止日期')}
                          value={ranges[k][bound]}
                          onChange={(e) =>
                            setRanges({ ...ranges, [k]: { ...ranges[k], [bound]: e.target.value } })
                          }
                        />
                      </label>
                    ))}
                    {!validRange(ranges[k]) && <span role="alert">起始日期不能晚于截止日期</span>}
                  </div>
                ))}
                <button onClick={reset}>重置</button>
              </>
            ) : menu === '视图' ? (
              <>
                <label>
                  分组
                  <select value={group} onChange={(e) => setGroup(e.target.value)}>
                    <option value="">不分组</option>
                    {[
                      'category',
                      'product',
                      'department',
                      'role',
                      'level',
                      'priority',
                      'verdict',
                      'status',
                      'cycle',
                    ].map((k) => (
                      <option key={k} value={k}>
                        {columns[k as Col]}
                      </option>
                    ))}
                  </select>
                </label>
                <label>
                  排序
                  <select aria-label="排序" value={sort} onChange={(e) => setSort(e.target.value)}>
                    <option value="updated">最近更新</option>
                    <option value="created-desc">添加时间从新到旧</option>
                    <option value="created-asc">添加时间从旧到新</option>
                    <option value="completed-desc">实现时间从新到旧</option>
                    <option value="completed-asc">实现时间从旧到新</option>
                    <option value="score">权重从高到低</option>
                    <option value="title">名称顺序</option>
                  </select>
                </label>
              </>
            ) : (
              Object.entries(columns).map(([k, c]) => (
                <label key={k}>
                  <input
                    type="checkbox"
                    checked={shown.includes(k as Col)}
                    onChange={(e) =>
                      setShown(e.target.checked ? [...shown, k as Col] : shown.filter((v) => v !== k))
                    }
                  />
                  {c}
                </label>
              ))
            )}
            <button onClick={() => setMenu('')}>收起</button>
          </div>
        )}
        {!menu && filterCount > 0 && (
          <div className="tooloptions">
            {active.map(([k, v]) => (
              <button className="chip" key={k} onClick={() => setFilters({ ...filters, [k]: '' })}>
                {k === 'relation' ? `父子关系：${v}` : v}
                <X />
              </button>
            ))}
            {activeTimes.map((k) => (
              <button className="chip" key={k} onClick={() => setRanges({ ...ranges, [k]: emptyRange })}>
                {columns[k]}：{ranges[k].start || '不限'} — {ranges[k].end || '不限'}
                <X />
              </button>
            ))}
            <button onClick={reset}>清除筛选</button>
          </div>
        )}
        {!!checked.length && (
          <div className="tooloptions">
            已选 {checked.length} 条
            <select
              aria-label="批量更改状态"
              value=""
              onChange={(e) => bulk(e.target.value as Item['status'])}
            >
              <option value="">批量更改状态</option>
              {statuses.map((s) => (
                <option key={s}>{s}</option>
              ))}
            </select>
            <button onClick={() => setIds([])}>取消选择</button>
          </div>
        )}
        {!view && (
          <div className="grid-scroll">
            <table className="pool-table">
              <thead>
                <tr>
                  <th>
                    <input
                      type="checkbox"
                      disabled={!items.length}
                      aria-label="全选"
                      checked={all}
                      onChange={() => setIds(all ? [] : items.map((i) => i.id))}
                    />
                  </th>
                  <th>需求名称</th>
                  {head.map(([k, c]) => (
                    <th key={k}>{c}</th>
                  ))}
                </tr>
              </thead>
              {displayGroups.map((g) => (
                <tbody key={g.key}>
                  {g.title && (
                    <tr>
                      <th colSpan={head.length + 2}>
                        {g.title}　{g.rows.length}
                      </th>
                    </tr>
                  )}
                  {g.rows.map(({ item: i, depth, context, key }) => (
                    <tr key={key} data-context={context || undefined} data-depth={depth}>
                      <td>
                        <input
                          aria-label={'选择 ' + i.id}
                          type="checkbox"
                          disabled={context}
                          checked={ids.includes(i.id)}
                          onChange={(e) =>
                            setIds(e.target.checked ? [...ids, i.id] : ids.filter((v) => v !== i.id))
                          }
                        />
                      </td>
                      <td className={depth ? 'requirement-child' : undefined}>
                        <button className="item-title" onClick={() => edit(i.id)}>
                          {depth > 0 ? <span className="hierarchy-indent" aria-hidden="true">└─</span> : null}{i.title}
                        </button>
                        {context && <small className="context-label">关联上下文</small>}
                        <small>
                          {i.id}　{i.level} {i.module}
                        </small>
                      </td>
                      {head.map(([k]) => (
                        <td key={k}>
                          <span
                            data-badge={
                              ['priority', 'status', 'verdict'].includes(k) ? value(i, k) : undefined
                            }
                          >
                            {value(i, k) || '—'}
                          </span>
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              ))}
            </table>
          </div>
        )}
        {!items.length ? (
          source.length ? (
            <Empty title="没有匹配的需求">
              <button onClick={reset}>查看全部需求</button>
            </Empty>
          ) : (
            <Empty title="还没有需求">
              <p>新建第一条需求，或导入 ChatGPT 整理的结果</p>
              <button className="primary" onClick={() => edit()}>
                <Plus />
                新建需求
              </button>
            </Empty>
          )
        ) : (
          view === 0 && <div className="count">共 {items.length} 条唯一需求{displayGroups.some((g) => g.rows.length > items.length) ? ' · 层级展示含关联重复项' : ''}</div>
        )}
      </div>
      {items.length > 0 && view === 1 && <Plan {...props} items={items} />}
      {items.length > 0 && view === 2 && <Graph {...props} items={items} />}
    </div>
  )
}
