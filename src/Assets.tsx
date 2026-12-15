import { useState } from 'react'
import {
  ArrowRight,
  Boxes,
  Download,
  Folder,
  HardDrive,
  Pencil,
  Plus,
  Trash2,
  Upload,
} from 'lucide-react'
import { defaultRule, keys, labels, type Data, type Item, type Props, type Rule } from './model'
import { score, priority } from './core'
import './assets.css'

type AssetProps = Props & {
  backup: () => void
  restore: () => void
  tab: string
  setTab: (name: string) => void
}
type Section = Pick<Props, 'data' | 'save'>
const groups = ['产品', '模块', '需求类型', '来源部门', '来源角色', '标签'] as const
type Group = (typeof groups)[number]
const collections = {
  需求类型: 'categories',
  来源部门: 'departments',
  来源角色: 'roles',
  标签: 'tags',
} as const
const fields = {
  产品: 'product',
  模块: 'module',
  需求类型: 'category',
  来源部门: 'department',
  来源角色: 'role',
} as const

function Dictionary({ data, save }: Section) {
  const [group, setGroup] = useState<Group>('产品')
  const [product, setProduct] = useState('')
  const [name, setName] = useState('')
  const [before, setBefore] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const selected = data.products.find((p) => p.name === product) ?? data.products[0]
  const entries =
    group === '产品'
      ? data.products.map((p) => p.name)
      : group === '模块'
        ? (selected?.modules ?? [])
        : data[collections[group]]
  const matches = (i: Item, label: string) =>
    group === '标签'
      ? i.tags.includes(label)
      : (group !== '模块' || i.product === selected?.name) && i[fields[group]] === label
  const reset = (label = '') => {
    setBefore(label)
    setName(label)
    setError('')
  }
  function select(g: Group) {
    setGroup(g)
    reset()
  }
  async function update(old: string, label: string) {
    if (busy) return
    if (label && entries.includes(label)) return setError('该名称已存在')
    if (group === '标签' && /[,，、;；]/.test(label)) return setError('标签中请勿使用分隔符')
    const refs = old ? data.items.filter((i) => matches(i, old)).length : 0
    if (!label) {
      if (refs) return setError('请先移除关联需求中的引用')
      if (group === '产品' && data.products.find((p) => p.name === old)?.modules.length)
        return setError('请先移除该产品下的模块')
      if (!window.confirm('确定删除「' + old + '」？')) return
    } else if (
      refs &&
      !window.confirm('将同步更新 ' + refs + ' 条需求中的「' + old + '」为「' + label + '」，继续吗？')
    )
      return
    const next = structuredClone(data)
    if (group === '产品') {
      if (!old) next.products.push({ name: label, modules: [] })
      else if (label) next.products.find((p) => p.name === old)!.name = label
      else next.products = next.products.filter((p) => p.name !== old)
    } else {
      const list =
        group === '模块'
          ? next.products.find((p) => p.name === selected.name)!.modules
          : next[collections[group]]
      if (!old) list.push(label)
      else if (label) list[list.indexOf(old)] = label
      else list.splice(list.indexOf(old), 1)
    }
    if (refs)
      for (const item of next.items) {
        if (!matches(item, old)) continue
        if (group === '标签') item.tags = item.tags.map((t) => (t === old ? label : t))
        else item[fields[group]] = label
        item.updated = new Date().toISOString()
      }
    setBusy(true)
    try {
      if (await save(next, '已' + (!label ? '删除' : old ? '更新' : '添加') + group)) {
        if (group === '产品' && label) setProduct(label)
        reset()
      }
    } finally {
      setBusy(false)
    }
  }
  return (
    <div className="panel asset-dict">
      <div role="group" className="asset-groups" aria-label="资产分类">
        {groups.map((g) => (
          <button key={g} aria-pressed={group === g} onClick={() => select(g)}>
            {g}
          </button>
        ))}
      </div>
      <div className="asset-section">
        <div className="row">
          <h2>{group}</h2>
          {group === '模块' && selected && (
            <select
              aria-label="选择产品"
              value={selected.name}
              onChange={(e) => {
                setProduct(e.target.value)
                reset()
              }}
            >
              {data.products.map((p) => (
                <option key={p.name}>{p.name}</option>
              ))}
            </select>
          )}
        </div>
        {group === '模块' && !selected ? (
          <div className="asset-empty">
            <p>先添加产品，再为它创建模块。</p>
            <button onClick={() => select('产品')}>管理产品</button>
          </div>
        ) : (
          <>
            <form
              className="row"
              onSubmit={(e) => {
                e.preventDefault()
                if (name.trim()) void update(before, name.trim())
              }}
            >
              <input
                id="asset-name"
                placeholder={'输入' + group + '名称'}
                aria-label={group + '名称'}
                value={name}
                onChange={(e) => {
                  setName(e.target.value)
                  setError('')
                }}
              />
              <button className="primary" disabled={!name.trim() || name.trim() === before || busy}>
                {before ? (
                  '保存名称'
                ) : (
                  <>
                    <Plus size={16} />
                    添加{group}
                  </>
                )}
              </button>
              {before && (
                <button type="button" onClick={() => reset()}>
                  取消
                </button>
              )}
            </form>
            {error && (
              <div role="alert" className="error">
                {error}
              </div>
            )}
            {!entries.length ? (
              <div className="asset-empty">
                <Boxes size={32} />
                <p>还没有{group}。在此添加，或在新建需求时直接填写。</p>
              </div>
            ) : (
              entries.map((label) => {
                const count = data.items.filter((i) => matches(i, label)).length
                return (
                  <div key={label} className="asset-line">
                    <strong>{label}</strong>
                    {group === '产品' && (
                      <button
                        onClick={() => {
                          setProduct(label)
                          select('模块')
                        }}
                      >
                        <Folder size={15} />
                        {data.products.find((p) => p.name === label)?.modules.length} 个模块
                      </button>
                    )}
                    <span className="muted">{count} 条需求</span>
                    <button
                      disabled={busy}
                      aria-label={'重命名' + label}
                      title="重命名"
                      onClick={() => {
                        reset(label)
                        document.getElementById('asset-name')?.focus()
                      }}
                    >
                      <Pencil size={15} />
                    </button>
                    <button
                      disabled={busy}
                      aria-label={'删除' + label}
                      title="删除"
                      onClick={() => void update(label, '')}
                    >
                      <Trash2 size={15} />
                    </button>
                  </div>
                )
              })
            )}
          </>
        )}
      </div>
    </div>
  )
}

const ruleInputs = (rule: Rule) => [...keys.map((k) => rule.weights[k]), ...rule.thresholds].map(String)

function Weights({ data, save }: Section) {
  const [values, setValues] = useState(() => ruleInputs(data.rule))
  const weights = values.slice(0, 5).map(Number)
  const thresholds = values.slice(5).map(Number)
  const total = weights.reduce((acc, v) => acc + v, 0)
  const invalid = values.some((s) => !s || !Number.isInteger(+s) || +s < 0 || +s > 100)
    ? '请填写 0 到 100 的整数'
    : total !== 100
      ? '权重合计应为 100%'
      : thresholds.some((n, i) => i > 0 && n >= thresholds[i - 1])
        ? '等级下限须满足 P0 ＞ P1 ＞ P2'
        : ''
  const rule: Rule = { weights: { ...data.rule.weights }, thresholds }
  keys.forEach((k, i) => (rule.weights[k] = weights[i]))
  function field(i: number, label: string) {
    return (
      <label key={label}>
        {label}
        <input
          type="number"
          min={0}
          max={100}
          value={values[i]}
          onChange={(e) => setValues(values.map((v, j) => (j === i ? e.target.value : v)))}
        />
      </label>
    )
  }
  const result = (item: Item, r: Rule) =>
    [score(item, r) ?? '待评估', priority(item, r)].filter((v) => v !== '').join(' · ')
  const changes = invalid
    ? []
    : data.items
        .map((item) => ({ item, old: result(item, data.rule), now: result(item, rule) }))
        .filter((c) => c.old !== c.now)
  const dirty = values.some((v, i) => v !== ruleInputs(data.rule)[i])
  return (
    <div className="panel asset-section">
      <div className="row">
        <h2>评分维度</h2>
        <strong>合计 {total}%</strong>
      </div>
      <div className="asset-fields">{labels.map((label, i) => field(i, label + ' (%)'))}</div>
      <p className="muted">每项 1 至 5 分。难度与耗时按 6 减原分计算，加权均值乘 20 得到总分。</p>
      <h2>优先级下限</h2>
      <div className="asset-fields">{thresholds.map((_, i) => field(i, 'P' + i + ' 最低分'))}</div>
      <p className="muted">低于 P2 为 P3。手动指定的优先级保持不变。</p>
      {invalid ? (
        <div role="alert" className="error">
          {invalid}
        </div>
      ) : (
        <>
          <h2>影响预览 · {changes.length} 条变化</h2>
          {changes.length > 0 && (
            <div className="asset-preview">
              {changes.map((c) => (
                <div key={c.item.id} className="asset-line">
                  <strong>
                    {c.item.id}　{c.item.title}
                  </strong>
                  {c.old}
                  <ArrowRight size={16} />
                  {c.now}
                </div>
              ))}
            </div>
          )}
        </>
      )}
      <div className="row">
        <button
          className="primary"
          disabled={!!invalid || !dirty}
          onClick={() => void save({ ...data, rule }, '权重规则已更新')}
        >
          应用规则
        </button>
        <button onClick={() => setValues(ruleInputs(defaultRule))}>恢复默认值</button>
        {dirty && <button onClick={() => setValues(ruleInputs(data.rule))}>取消修改</button>}
      </div>
    </div>
  )
}

function Instructions({ data, save }: Section) {
  const [content, setContent] = useState(data.instructions)
  return (
    <div className="asset-section panel">
      <h2>补充分析规则</h2>
      <p className="muted">在「从 GPT 导入」中复制指令时，可附上这里的判断标准。请勿填写敏感信息。</p>
      <textarea
        aria-label="补充分析规则"
        rows={9}
        placeholder="可补充产品定位、有效需求的判断依据、术语与分类习惯。"
        value={content}
        onChange={(e) => setContent(e.target.value)}
      />
      <div className="row">
        <button
          className="primary"
          disabled={content === data.instructions}
          onClick={() => void save({ ...data, instructions: content }, '分析规则已保存')}
        >
          保存规则
        </button>
        <button disabled={content === data.instructions} onClick={() => setContent(data.instructions)}>
          取消修改
        </button>
      </div>
    </div>
  )
}

export default function Assets(props: AssetProps) {
  const { tab, setTab, backup, restore, data } = props
  const due = !data.backupAt || Date.now() - Date.parse(data.backupAt) > 7 * 86400000
  return (
    <div className="assets-page stack">
      <h1>资产中心</h1>
      <div className="asset-tabs">
        {['产品与分类', '权重规则', '分析规则', '数据备份'].map((t) => (
          <button key={t} aria-pressed={t === tab} onClick={() => setTab(t)}>
            {t}
          </button>
        ))}
      </div>
      {tab === '权重规则' ? (
        <Weights key={data.revision} {...props} />
      ) : tab === '分析规则' ? (
        <Instructions {...props} />
      ) : tab === '数据备份' ? (
        <div className="asset-section panel">
          <div className="row">
            <HardDrive size={20} />
            <h2>本地数据</h2>
          </div>
          <p>
            {data.items.length} 条需求　{data.links.length} 条关联　{data.products.length} 个产品
          </p>
          <p className="muted">
            仅保存在当前浏览器。清理站点数据、切换设备或网址前，请下载完整 JSON 备份并妥善保管。
          </p>
          <p>
            上次备份　{data.backupAt ? new Date(data.backupAt).toLocaleString('zh-CN') : '尚未备份'}
            {due && data.items.length > 0 && <strong>　建议立即备份</strong>}
          </p>
          <div className="row">
            <button className="primary" onClick={backup}>
              <Download size={16} />
              下载备份
            </button>
            <button onClick={restore}>
              <Upload size={16} />
              恢复备份
            </button>
          </div>
        </div>
      ) : (
        <Dictionary {...props} />
      )}
    </div>
  )
}
