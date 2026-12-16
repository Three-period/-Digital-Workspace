import { useState, type FormEvent } from 'react'
import { ChevronRight, Plus, Trash2, X } from 'lucide-react'
import {
  blank,
  keys,
  labels,
  levels,
  relations,
  statuses,
  verdicts,
  type Item,
  type Props,
  type Relation,
} from './model'
import { nextId, priority, score, stamp, validate } from './core'
import './editor.css'

function toLocal(value: string) {
  if (!value) return ''
  const d = new Date(value)
  return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16)
}

type EditorProps = Props & { product?: string; id?: string; close: () => void }

const linkRoles: Partial<Record<Relation['type'], string[]>> = {
  父子: ['本条为父项', '本条为子项'],
  依赖: ['本条是前置条件', '本条依赖对方'],
  递进: ['本条促进对方', '对方促进本条'],
}

const asTags = (text: string) =>
  text
    .split(/[,，、;；\n]/)
    .map((t) => t.trim())
    .filter(Boolean)

export default function Editor({ data, id, product, save, close }: EditorProps) {
  const old = data.items.find((i) => i.id === id)
  const [draft, setDraft] = useState<Item>(
    () => old ?? { ...blank(), product: product || '', id: nextId(data.items) },
  )
  const [tagInput, setTagInput] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const involved = (r: Relation) => r.from === draft.id || r.to === draft.id
  const [links, setLinks] = useState(() => data.links.filter(involved))
  const others = data.items.filter((i) => i.id !== draft.id)
  const modules = data.products.find((p) => p.name === draft.product)?.modules ?? []
  const points = score(draft, data.rule)
  const suggested = priority({ ...draft, override: '' }, data.rule)
  const amend = (payload: Partial<Item>) => setDraft((prev) => ({ ...prev, ...payload }))
  const editLink = (index: number, payload: Partial<Relation>) =>
    setLinks(links.map((r, i) => (i === index ? { ...r, ...payload } : r)))

  async function commit(remove = false) {
    if (busy) return
    if (remove && !window.confirm('删除「' + draft.title + '」及其所有关联？此操作无法撤销。')) return
    setError('')
    setBusy(true)
    try {
      const next = { ...data, items: others, links: data.links.filter((r) => !involved(r)) }
      if (!remove) {
        if (!draft.title.trim()) throw Error('请填写需求名称')
        if (draft.override && !draft.overrideReason.trim())
          throw Error('请在「评分与排期」中填写调整理由')
        if (links.some((r) => !r.from || !r.to)) throw Error('请补全关联需求，或移除空白关联')
        const clean = { ...draft, tags: [...new Set([...draft.tags, ...asTags(tagInput)])] }
        for (const k of [
          'title',
          'category',
          'department',
          'role',
          'module',
          'product',
          'cycle',
        ] as const)
          clean[k] = clean[k].trim()
        const item = stamp(clean, old)
        next.items = old ? data.items.map((i) => (i.id === id ? item : i)) : [item, ...data.items]
        next.links.push(...links)
      }
      validate(next)
      if (await save(next, remove ? '已删除需求' : old ? '已保存修改' : '已创建需求')) close()
      else setError('未能保存，输入已保留。请检查提示后重试。')
    } catch (e) {
      setError(e instanceof Error ? e.message : '保存失败，请重试')
    } finally {
      setBusy(false)
    }
  }

  function submit(e: FormEvent) {
    e.preventDefault()
    void commit()
  }

  function combo(
    key: 'product' | 'module' | 'category' | 'role' | 'department' | 'cycle',
    name: string,
    choices: string[],
    hint = '选择或输入',
  ) {
    const list = 'editor-' + key
    return (
      <label>
        {name}
        <input
          list={list}
          value={draft[key]}
          placeholder={hint}
          onChange={(e) =>
            amend({ [key]: e.target.value, ...(key === 'product' ? { module: '' } : {}) })
          }
        />
        <datalist id={list}>
          {choices.map((t) => (
            <option key={t} value={t} />
          ))}
        </datalist>
      </label>
    )
  }

  function select(key: 'level' | 'status' | 'verdict', name: string, values: readonly string[]) {
    return (
      <label>
        {name}
        <select value={draft[key]} onChange={(e) => amend({ [key]: e.target.value })}>
          {values.map((t, i) => (
            <option key={t} value={t}>
              {key === 'level' ? t + [' 目标', ' 能力', ' 功能'][i] : t}
            </option>
          ))}
        </select>
      </label>
    )
  }

  function textArea(
    key: 'description' | 'original' | 'reason' | 'questions' | 'benefit',
    name: string,
    hint: string,
  ) {
    return (
      <label>
        {name}
        <textarea
          rows={2}
          value={draft[key]}
          onChange={(e) => amend({ [key]: e.target.value })}
          placeholder={hint}
        />
      </label>
    )
  }

  function addTags() {
    amend({ tags: [...new Set([...draft.tags, ...asTags(tagInput)])] })
    setTagInput('')
  }

  return (
    <form className="item-editor" onSubmit={submit}>
      {old && (
        <small className="muted">
          {old.id}　创建于 {new Date(old.created).toLocaleDateString()}　更新于{' '}
          {new Date(old.updated).toLocaleDateString()}
          {old.completed && <>　完成于 {new Date(old.completed).toLocaleDateString()}</>}
        </small>
      )}
      <label>
        <span>
          需求名称 <b aria-hidden="true">*</b>
        </span>
        <input
          autoFocus
          required
          placeholder="用一句话概括要解决的问题"
          value={draft.title}
          onChange={(e) => amend({ title: e.target.value })}
        />
      </label>
      <div className="ie-grid">
        {combo(
          'product',
          '所属产品',
          data.products.map((p) => p.name),
        )}
        {combo('module', '所属模块', modules)}
        {combo('category', '需求类型', data.categories)}
        {select('level', '需求层级', levels)}
        {select('verdict', '真实性', verdicts)}
        {select('status', '实现状态', statuses)}
      </div>
      <div className="ie-grid ie-duo">
        <label>
          添加时间
          <input
            type="datetime-local"
            value={toLocal(draft.created)}
            onChange={(e) =>
              amend({ created: e.target.value ? new Date(e.target.value).toISOString() : '' })
            }
          />
        </label>
        <label>
          实现时间
          <input
            type="datetime-local"
            disabled={draft.status !== '已实现'}
            value={toLocal(draft.completed)}
            onChange={(e) =>
              amend({ completed: e.target.value ? new Date(e.target.value).toISOString() : '' })
            }
          />
          <small className="muted">标记已实现时自动记录，可手动调整。</small>
        </label>
      </div>
      {textArea('description', '需求描述', '谁在什么场景下遇到了什么问题？')}
      <details>
        <summary>
          <ChevronRight />
          来源与判断{' '}
          <small>{draft.tags.length ? draft.tags.length + ' 个标签' : draft.department}</small>
        </summary>
        <div className="ie-body">
          <div className="ie-grid ie-duo">
            {combo('department', '来源部门', data.departments)}
            {combo('role', '来源角色', data.roles)}
          </div>
          <label>
            标签
            <input
              list="editor-tags"
              placeholder="选择标签或输入，回车添加，多个用逗号分隔"
              value={tagInput}
              onChange={(e) => setTagInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.nativeEvent.isComposing) {
                  e.preventDefault()
                  addTags()
                }
              }}
            />
            <datalist id="editor-tags">
              {data.tags
                .filter((t) => !draft.tags.includes(t))
                .map((t) => (
                  <option key={t} value={t} />
                ))}
            </datalist>
          </label>
          {!!draft.tags.length && (
            <div className="ie-chips">
              {draft.tags.map((tag) => (
                <button
                  key={tag}
                  type="button"
                  aria-label={'移除标签 ' + tag}
                  onClick={() => amend({ tags: draft.tags.filter((t) => t !== tag) })}
                >
                  {tag}
                  <X size={13} />
                </button>
              ))}
            </div>
          )}
          {textArea('original', '原始反馈', '保留用户原话，便于追溯')}
          {textArea('reason', '判断依据', '记录事实或判断理由')}
          {textArea('questions', '待验证问题', '还需要确认什么？')}
          {textArea('benefit', '上线收益记录', '上线后带来的可量化变化')}
        </div>
      </details>
      <details>
        <summary>
          <ChevronRight />
          评分与排期{' '}
          <small>
            {draft.override ? '手动 ' + draft.override + ' · ' : ''}
            {points === null ? '待评估' : points + ' 分 · 建议 ' + suggested}
          </small>
        </summary>
        <div className="ie-body">
          <div className="ie-grid ie-scores">
            {keys.map((key, i) => (
              <label key={key}>
                {labels[i]}
                <select
                  value={draft.ratings[key]}
                  onChange={(e) =>
                    amend({ ratings: { ...draft.ratings, [key]: Number(e.target.value) } })
                  }
                >
                  <option value={0}>未评估</option>
                  {[1, 2, 3, 4, 5].map((n) => (
                    <option value={n} key={n}>
                      {n} 分
                    </option>
                  ))}
                </select>
              </label>
            ))}
          </div>
          <small className="muted">1 分最低，5 分最高。技术难度越高、实现耗时越长，综合得分越低。</small>
          <div className="ie-grid">
            <label>
              优先级
              <select
                value={draft.override}
                onChange={(e) =>
                  amend({
                    override: e.target.value as Item['override'],
                    overrideReason: e.target.value ? draft.overrideReason : '',
                  })
                }
              >
                <option value="">自动{suggested && ' · ' + suggested}</option>
                {['P0', 'P1', 'P2', 'P3'].map((p) => (
                  <option key={p}>{p}</option>
                ))}
              </select>
            </label>
            {combo(
              'cycle',
              '计划周期',
              [...new Set(others.map((i) => i.cycle).filter(Boolean))],
              '版本或迭代',
            )}
            <label>
              预计人天
              <input
                type="number"
                min={0}
                step="any"
                placeholder="待评估"
                defaultValue={draft.effort || ''}
                onChange={(e) => amend({ effort: Number(e.target.value) })}
              />
            </label>
          </div>
          {draft.override && (
            <label>
              调整理由
              <input
                required
                value={draft.overrideReason}
                placeholder="请说明手动定级的原因"
                onChange={(e) => amend({ overrideReason: e.target.value })}
              />
            </label>
          )}
        </div>
      </details>
      <details>
        <summary>
          <ChevronRight />
          关联需求 <small>{links.length} 条关联</small>
        </summary>
        <div className="ie-body">
          {links.map((r, i) => {
            const fromSelf = r.from === draft.id
            const roles = linkRoles[r.type]
            return (
              <div key={i} className="ie-link">
                <select
                  aria-label="关联类型"
                  value={r.type}
                  onChange={(e) => editLink(i, { type: e.target.value as Relation['type'] })}
                >
                  {relations.map((t) => (
                    <option key={t}>{t}</option>
                  ))}
                </select>
                {roles && (
                  <select
                    aria-label="关联方向"
                    value={fromSelf ? 0 : 1}
                    onChange={() => editLink(i, { from: r.to, to: r.from })}
                  >
                    {roles.map((v, n) => (
                      <option key={v} value={n}>
                        {v}
                      </option>
                    ))}
                  </select>
                )}
                <select
                  className="ie-target"
                  required
                  aria-label="关联对象"
                  value={fromSelf ? r.to : r.from}
                  onChange={(e) =>
                    editLink(i, fromSelf ? { to: e.target.value } : { from: e.target.value })
                  }
                >
                  <option value="">选择需求</option>
                  {others.map((item) => (
                    <option key={item.id} value={item.id}>
                      {item.id} · {item.title}
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  aria-label="移除关联"
                  onClick={() => setLinks(links.filter((_, n) => n !== i))}
                >
                  <Trash2 size={15} />
                </button>
                <input
                  aria-label="关联原因"
                  value={r.reason}
                  placeholder="关联原因"
                  onChange={(e) => editLink(i, { reason: e.target.value })}
                />
              </div>
            )
          })}
          {others.length ? (
            <button
              type="button"
              onClick={() => setLinks([...links, { from: draft.id, to: '', type: '递进', reason: '' }])}
            >
              <Plus size={15} />
              添加关联
            </button>
          ) : (
            <small className="muted">需求池中有其他需求后，即可建立关联。</small>
          )}
        </div>
      </details>
      <label className="ie-private">
        <input
          type="checkbox"
          checked={draft.sensitive}
          onChange={(e) => amend({ sensitive: e.target.checked })}
        />
        敏感需求，汇报时隐藏
      </label>
      <div className="ie-footer">
        {error && (
          <div role="alert" className="error">
            {error}
          </div>
        )}
        {old && (
          <button type="button" className="ie-remove" disabled={busy} onClick={() => void commit(true)}>
            <Trash2 size={15} />
            删除
          </button>
        )}
        <button type="button" disabled={busy} onClick={close}>
          取消
        </button>
        <button type="submit" disabled={busy} className="primary">
          {old ? '保存修改' : '创建需求'}
        </button>
      </div>
    </form>
  )
}
