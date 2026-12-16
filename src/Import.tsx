import { useMemo, useState, useEffect } from 'react'
import { Copy, ExternalLink, FileUp, ArrowRight, Check } from 'lucide-react'
import { keys, labels, levels, statuses, verdicts, type Item, type Props } from './model'
import {
  applyBatch,
  parseBatch,
  prompt,
  selectedLinks,
  normalize,
  type Batch,
  type Draft,
} from './exchange'
import { score } from './core'
import { importExcel, exportExcel } from './excel'
import './import.css'

export default function Import({
  data,
  save,
  close,
  incoming = '',
}: Props & { close: () => void; incoming?: string }) {
  const [text, setText] = useState(incoming),
    [source, setSource] = useState('')
  const [rules, setRules] = useState(true),
    [context, setContext] = useState(false)
  const [copied, setCopied] = useState(''),
    [fallback, setFallback] = useState('')
  const [batch, setBatch] = useState<Batch>(),
    [error, setError] = useState(''),
    [busy, setBusy] = useState(false)
  const candidates = useMemo(() => {
    const s = normalize(source)
    const pairs = Array.from(s.slice(0, 500), (_, i) => s.slice(i, i + 2))
    return data.items
      .filter((i) => !i.sensitive)
      .map((item) => {
        const title = normalize([item.product, item.title, ...item.tags].join(''))
        return { item, hits: pairs.filter((p) => title.includes(p)).length }
      })
      .sort((a, b) => b.hits - a.hits)
      .slice(0, 20)
      .map((x) => x.item)
  }, [source, data.items])
  const [link, setLink] = useState(false)
  const command =
    prompt(data, source, context ? candidates : [], rules) +
    (link
      ? '\n特别输出要求：对于不含敏感信息的短结果，除上述 JSON 代码块外，另给一个 Markdown 链接，名称为「带回序集核对」，地址为 ' +
        location.origin +
        location.pathname +
        '#inbox= 后紧接用 encodeURIComponent 编码后的同一个紧凑 JSON，不要空格。地址超过 6000 字符、无法准确编码或涉及敏感数据时只给 JSON。'
      : '')
  useEffect(() => {
    if (incoming) parse(incoming)
  }, [])
  async function copy() {
    try {
      await navigator.clipboard.writeText(command)
      setCopied(command)
      setFallback('')
    } catch {
      setFallback(command)
    }
  }
  function parse(value: string) {
    try {
      setBatch(parseBatch(value, data))
      setError('')
      setRevision(data.revision)
    } catch (e) {
      setError((e as Error).message)
    }
  }
  async function read(file?: File) {
    if (!file) return
    if (file.size > 5 * 1024 * 1024) return setError('文件请控制在 5 MB 以内')
    try {
      const content = /\.xlsx$/i.test(file.name) ? await importExcel(file) : await file.text()
      setText(content)
      parse(content)
    } catch (e) {
      setError((e as Error).message || '读取失败，请重新选择文件')
    }
  }
  const [revision, setRevision] = useState(data.revision)
  const count = batch?.rows.filter((r) => r.selected).length ?? 0
  async function confirm() {
    if (!batch || busy) return
    if (revision !== data.revision) return setError('已有数据发生变化，请返回原文重新解析')
    setBusy(true)
    try {
      if (await save(applyBatch(batch, data), '已处理 ' + count + ' 条需求')) close()
      else setError('保存失败，请检查数据后重试')
    } catch (e) {
      setError((e as Error).message)
    } finally {
      setBusy(false)
    }
  }
  return (
    <div className="transfer stack">
      {!batch ? (
        <>
          <section className="stack">
            <b>1　将分析指令粘贴到 ChatGPT 新会话</b>
            <details>
              <summary>附加原始反馈和历史摘要（可选）</summary>
              <textarea
                rows={3}
                placeholder="可在这里输入原始反馈，或稍后在 ChatGPT 中补充"
                value={source}
                onChange={(e) => setSource(e.target.value)}
              />
              <label>
                <input type="checkbox" checked={rules} onChange={(e) => setRules(e.target.checked)} />{' '}
                附加评分权重和分析规则
              </label>
              {!!candidates.length && (
                <label>
                  <input
                    type="checkbox"
                    checked={context}
                    onChange={(e) => setContext(e.target.checked)}
                  />{' '}
                  附加历史摘要（按反馈相关度，最多 20 条，排除敏感项）
                </label>
              )}
            </details>
            <label>
              <input type="checkbox" checked={link} onChange={(e) => setLink(e.target.checked)} /> 让 GPT
              同时生成回传链接（仅限非敏感短文本）
            </label>
            {link && (
              <small className="muted">
                链接包含需求内容，可能留在会话和浏览器历史中。请勿转发。若链接失效，可粘贴 JSON。
              </small>
            )}
            <details>
              <summary>检查指令内容</summary>
              <textarea readOnly rows={7} value={command} />
            </details>
            <div className="row">
              <button onClick={copy}>
                {copied === command ? <Check /> : <Copy />}
                {copied === command ? '已复制' : '复制分析指令'}
              </button>
              <a href="https://chatgpt.com/" target="_blank" rel="noopener noreferrer">
                打开 ChatGPT <ExternalLink />
              </a>
            </div>
            {fallback === command && (
              <label>
                浏览器未允许复制，请手动复制
                <textarea rows={5} onFocus={(e) => e.target.select()} readOnly value={command} />
              </label>
            )}
          </section>
          <section className="stack">
            <b>2　将结果带回工作台</b>
            <textarea
              rows={5}
              placeholder="粘贴 GPT 返回的 JSON，或拖入 JSON / Excel 文件"
              onDragOver={(e) => e.preventDefault()}
              onDrop={(e) => {
                if (e.dataTransfer.files.length) {
                  e.preventDefault()
                  read(e.dataTransfer.files[0])
                }
              }}
              value={text}
              onChange={(e) => {
                setText(e.target.value)
                setError('')
              }}
            />
            <div className="row">
              <label className="upload">
                <FileUp />
                选择 JSON / Excel
                <input
                  type="file"
                  accept=".json,.xlsx,application/json"
                  onChange={(e) => {
                    read(e.target.files?.[0])
                    e.target.value = ''
                  }}
                />
              </label>
              <button
                onClick={() => exportExcel([], data.rule).catch(() => setError('模板下载失败，请重试'))}
              >
                下载 Excel 模板
              </button>
              <button className="primary" disabled={!text.trim()} onClick={() => parse(text)}>
                解析结果 <ArrowRight />
              </button>
            </div>
          </section>
        </>
      ) : (
        <>
          <div className="row">
            <b>
              核对需求 · 选中 {count} / {batch.rows.length}
            </b>
            <button
              onClick={() => {
                setBatch(undefined)
                setError('')
              }}
            >
              返回原文
            </button>
          </div>
          <small className="muted">
            展开条目可编辑。更新与同名合并需要手动勾选。未选条目的关联将跳过。
          </small>
          {batch.rows.map((r, i) => (
            <Review
              key={r.ref}
              row={r}
              items={data.items}
              categories={data.categories}
              points={score(r.item, data.rule)}
              first={i === 0}
              change={(patch) => {
                setError('')
                setBatch({ ...batch, rows: batch.rows.map((x) => (x === r ? { ...r, ...patch } : x)) })
              }}
            />
          ))}
          {selectedLinks(batch).map((l) => (
            <div className="transfer-link" key={batch.links.indexOf(l)}>
              <div>
                {l.from} → {l.to}　{l.type}　{l.reason}
              </div>
              <button onClick={() => setBatch({ ...batch, links: batch.links.filter((x) => x !== l) })}>
                移除
              </button>
            </div>
          ))}
          <div className="row">
            <span className="muted">确认后写入当前浏览器</span>
            <button className="primary" disabled={busy || !count} onClick={confirm}>
              确认入库（{count}）
            </button>
          </div>
        </>
      )}
      {error && (
        <div role="alert" className="error">
          {error}
        </div>
      )}
    </div>
  )
}

function Review({
  row,
  items,
  categories,
  first,
  points,
  change,
}: {
  row: Draft
  items: Item[]
  categories: string[]
  first: boolean
  points: number | null
  change: (patch: Partial<Draft>) => void
}) {
  const { ref, item, selected, merge } = row
  const [expanded, setExpanded] = useState(first)
  const update = (patch: Partial<Item>) => change({ item: { ...item, ...patch } })
  const previous = items.find((i) => i.id === item.id)
  const field = (k: keyof Item, name: string, control: React.ReactNode) => (
    <label key={k}>
      {name}
      {control}
      {previous && String(previous[k]) !== String(item[k]) && (
        <small>原值　{String(previous[k]) || '空'}</small>
      )}
    </label>
  )
  return (
    <article>
      <header>
        <input
          type="checkbox"
          aria-label={'选择 ' + ref}
          checked={selected}
          onChange={(e) => change({ selected: e.target.checked })}
        />
        <b>
          {ref}　{item.title}
        </b>
        <span>{item.id ? '更新 ' + item.id : merge ? '合并至 ' + merge : '新增'}</span>
      </header>
      <details open={expanded} onToggle={(e) => setExpanded(e.currentTarget.open)}>
        <summary>
          {item.verdict} · {item.level} · {points == null ? '待评估' : points + ' 分'}　核对详情
        </summary>
        {expanded && (
          <>
            {!item.id && !!items.length && (
              <label>
                处理方式
                <select value={merge} onChange={(e) => change({ merge: e.target.value })}>
                  <option value="">新增独立需求</option>
                  {items.map((i) => (
                    <option key={i.id} value={i.id}>
                      合并至 {i.id} · {i.product} · {i.title}
                    </option>
                  ))}
                </select>
              </label>
            )}
            {merge && <p>仅追加原话、合并标签，保留已有字段。</p>}
            {item.category && !categories.includes(item.category) && !merge && (
              <label className="category-confirm">
                <input
                  type="checkbox"
                  checked={!!row.allowCategory}
                  onChange={(e) => change({ allowCategory: e.target.checked })}
                />{' '}
                确认确有必要新增需求类型「{item.category}」（否则请改用已有类型）
              </label>
            )}
            <datalist id={'types-' + ref}>
              {categories.map((c) => (
                <option key={c}>{c}</option>
              ))}
            </datalist>
            <div className="transfer-fields">
              {(
                [
                  ['title', '需求名称'],
                  ['product', '产品'],
                  ['module', '模块'],
                  ['category', '类型'],
                  ['department', '部门'],
                  ['role', '角色'],
                  ['cycle', '周期'],
                ] as const
              ).map(([k, n]) =>
                field(
                  k,
                  n,
                  <input
                    list={k === 'category' ? 'types-' + ref : undefined}
                    disabled={!!merge}
                    value={item[k]}
                    onChange={(e) => update({ [k]: e.target.value })}
                  />,
                ),
              )}
              {(['created', 'completed'] as const).map((k) =>
                field(
                  k,
                  k === 'created' ? '添加时间' : '实现时间',
                  <input
                    type="datetime-local"
                    disabled={!!merge || (k === 'completed' && item.status !== '已实现')}
                    value={
                      item[k]
                        ? new Date(
                            new Date(item[k]).getTime() - new Date(item[k]).getTimezoneOffset() * 60000,
                          )
                            .toISOString()
                            .slice(0, 16)
                        : ''
                    }
                    onChange={(e) =>
                      update({ [k]: e.target.value ? new Date(e.target.value).toISOString() : '' })
                    }
                  />,
                ),
              )}
              {field(
                'effort',
                '预计人天',
                <input
                  type="number"
                  min="0"
                  step="0.5"
                  disabled={!!merge}
                  placeholder="待评估"
                  value={item.effort || ''}
                  onChange={(e) => update({ effort: Number(e.target.value) })}
                />,
              )}
              {field(
                'tags',
                '标签',
                <input
                  value={item.tags.join('，')}
                  onChange={(e) => update({ tags: e.target.value.split(/[,，]/) })}
                />,
              )}
              {(
                [
                  ['level', '层级', levels],
                  ['verdict', '判断', verdicts],
                  ['status', '状态', statuses],
                ] as const
              ).map(([k, n, opts]) =>
                field(
                  k,
                  n,
                  <select
                    disabled={!!merge}
                    value={item[k]}
                    onChange={(e) => update({ [k]: e.target.value })}
                  >
                    {opts.map((v) => (
                      <option key={v}>{v}</option>
                    ))}
                  </select>,
                ),
              )}
              {(
                [
                  ['original', '原话'],
                  ['description', '需求描述'],
                  ['reason', '判断依据'],
                  ['questions', '待验证问题'],
                  ['benefit', '实际收益'],
                ] as const
              ).map(([k, n]) =>
                field(
                  k,
                  n,
                  <textarea
                    disabled={!!merge && k !== 'original'}
                    value={item[k]}
                    onChange={(e) => update({ [k]: e.target.value })}
                  />,
                ),
              )}
            </div>
            <label>
              <input
                type="checkbox"
                disabled={!!merge}
                checked={item.sensitive}
                onChange={(e) => update({ sensitive: e.target.checked })}
              />{' '}
              从历史摘要和汇报中隐藏
            </label>
            <div className="transfer-scores">
              {keys.map((k, i) => (
                <label key={k}>
                  {labels[i]}
                  <select
                    disabled={!!merge}
                    value={item.ratings[k]}
                    onChange={(e) =>
                      update({ ratings: { ...item.ratings, [k]: Number(e.target.value) } })
                    }
                  >
                    {[0, 1, 2, 3, 4, 5].map((n) => (
                      <option key={n} value={n}>
                        {n || '未知'}
                      </option>
                    ))}
                  </select>
                  {previous && previous.ratings[k] !== item.ratings[k] && (
                    <small>原值 {previous.ratings[k]}</small>
                  )}
                </label>
              ))}
            </div>
          </>
        )}
      </details>
    </article>
  )
}
