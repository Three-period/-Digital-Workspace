import { useState, useRef, useEffect, lazy, Suspense, type ReactNode } from 'react'
import { createRoot } from 'react-dom/client'
import {
  Layers3,
  LayoutDashboard,
  Table2,
  CalendarRange,
  Network,
  ChartNoAxesCombined,
  Boxes,
  Plus,
  HardDrive,
  DatabaseBackup,
  X,
  PanelLeft,
  BookOpen,
  Box,
  CheckCircle2,
} from 'lucide-react'
import { type Data, type Props } from './model'
import { commit, load, download } from './store'
import { validate } from './core'
import './base.css'
import Pool from './Pool'
const Editor = lazy(() => import('./Editor')),
  Import = lazy(() => import('./Import')),
  Report = lazy(() => import('./Report')),
  Assets = lazy(() => import('./Assets'))
type Modal = '编辑需求' | '新建需求' | '从 GPT 导入' | '使用指南' | '恢复备份'
const pages = ['需求池', '资产中心', '运营看板']
function Dialog({ title, close, children }: { title: Modal; close: () => void; children: ReactNode }) {
  const dialog = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const node = dialog.current!
    node.showModal()
    return () => node.close()
  }, [])
  return (
    <dialog
      ref={dialog}
      aria-label={title}
      onCancel={close}
      style={{ width: title === '从 GPT 导入' ? 840 : title.endsWith('需求') ? 740 : 540 }}
    >
      <div className="dialogtitle">
        <h2>{title}</h2>
        <button className="plain" aria-label="关闭" onClick={close}>
          <X />
        </button>
      </div>
      <div className="dialogbody">{children}</div>
    </dialog>
  )
}
function takeIncoming() {
  if (!location.hash.startsWith('#inbox=')) return ''
  const raw = location.hash.slice(7)
  history.replaceState(null, '', location.pathname + location.search)
  try {
    return decodeURIComponent(raw)
  } catch {
    return raw
  }
}
function App() {
  const [incoming, setIncoming] = useState(takeIncoming)

  const [data, setData] = useState<Data>(),
    [error, setError] = useState(''),
    [page, setPage] = useState(0),
    [tab, setTab] = useState('产品与分类')
  const [product, setProduct] = useState(''),
    [modal, setModal] = useState<Modal | undefined>(incoming ? '从 GPT 导入' : undefined),
    [id, setId] = useState<string>(),
    [notice, setNotice] = useState(''),
    [open, setOpen] = useState(false)
  const file = useRef<HTMLInputElement>(null),
    [pending, setPending] = useState<Data>()
  const [reset, setReset] = useState(0)
  const [poolView, setPoolView] = useState(() => {
    try {
      const v = sessionStorage.getItem('xuji-pool-page')
      return v !== null && [0, 1, 2, 3].includes(Number(v)) ? Number(v) : 3
    } catch {
      return 3
    }
  })
  useEffect(() => {
    try {
      sessionStorage.setItem('xuji-pool-page', String(poolView))
    } catch {}
  }, [poolView])
  useEffect(() => {
    load()
      .then((d) => {
        validate(d)
        setData(d)
      })
      .catch((e) => setError('无法读取本地数据，请检查浏览器存储权限。' + e.message))
  }, [])
  useEffect(() => {
    if (notice) {
      const t = setTimeout(() => setNotice(''), 3200)
      return () => clearTimeout(t)
    }
  }, [notice])
  useEffect(() => {
    const receive = () => {
      if (!modal) {
        const raw = takeIncoming()
        if (raw) {
          setIncoming(raw)
          setModal('从 GPT 导入')
        }
      }
    }
    window.addEventListener('hashchange', receive)
    const refresh = async () => {
      if (!modal && document.visibilityState === 'visible') {
        const latest = await load()
        setData((d) => (d && latest.revision > d.revision ? latest : d))
      }
    }
    document.addEventListener('visibilitychange', refresh)
    return () => {
      window.removeEventListener('hashchange', receive)
      document.removeEventListener('visibilitychange', refresh)
    }
  }, [modal])
  if (!data) return <div style={{ padding: 36 }}>{error || '正在打开工作台…'}</div>
  function go(p: number, product = '', t = '产品与分类') {
    setTab(t)
    setProduct(product)
    setPage(p)
    setOpen(false)
    setReset((x) => x + 1)
  }
  function close() {
    setIncoming('')
    setModal(undefined)
    setPending(undefined)
    setError('')
  }
  const edit = (i?: string) => {
    setId(i)
    setModal(i ? '编辑需求' : '新建需求')
  }
  const save: Props['save'] = async (next, msg) => {
    try {
      const result = await commit(next)
      setData(result)
      setError('')
      setNotice(msg)
      return true
    } catch (e) {
      setError((e as Error).message)
      return false
    }
  }
  const props = { data, save, edit }
  async function restore(f?: File) {
    if (!f) return
    try {
      const incoming = JSON.parse(await f.text())
      validate(incoming)
      setPending(incoming)
      setModal('恢复备份')
    } catch (e) {
      setError('备份未导入，请使用完整的 JSON 备份。' + (e as Error).message)
    }
  }
  function backup() {
    const next = { ...data!, backupAt: new Date().toISOString() }
    download(next)
    void save(next, '已请求下载，请检查下载文件')
  }
  const err = error && (
    <div className="error row" role="alert">
      {error}
      <button className="plain" onClick={() => setError('')}>
        <X />
      </button>
    </div>
  )
  return (
    <div className={'workspace' + (open ? ' expanded' : '')}>
      {open && <button className="shade" aria-label="收起菜单" onClick={() => setOpen(false)} />}
      <aside className="rail">
        <div className="brand">
          <img src="./mark.svg" width="36" alt="" />
          序集<span>需求工作台</span>
        </div>
        <div className="side-label">工作空间</div>
        {[Layers3, Boxes, ChartNoAxesCombined].map((Icon, i) => (
          <button key={i} className={page === i && !product ? 'current' : ''} onClick={() => go(i)}>
            <Icon />
            {pages[i]}
          </button>
        ))}
        {page === 0 && (
          <nav className="pool-nav" aria-label="需求池目录">
            {[LayoutDashboard, Table2, CalendarRange, Network].map((Icon, n) => {
              const target = [3, 0, 1, 2][n]
              return (
                <button
                  key={target}
                  className={poolView === target ? 'current' : ''}
                  onClick={() => {
                    setPoolView(target)
                    setOpen(false)
                  }}
                >
                  <Icon />
                  {['需求池仪表盘', '需求列表', '需求排期', '关系图谱'][n]}
                </button>
              )
            })}
          </nav>
        )}
        <div className="side-label">
          我的产品
          <button title="管理产品" className="plain" onClick={() => go(1)}>
            <Plus />
          </button>
        </div>
        <div className="products">
          {data.products.map((p) => (
            <button
              key={p.name}
              className={product === p.name ? 'current' : ''}
              onClick={() => go(0, p.name)}
            >
              <Box />
              <span>{p.name}</span>
              <small>{data.items.filter((i) => i.product === p.name).length}</small>
            </button>
          ))}
          {!data.products.length && (
            <button className="add-product" onClick={() => go(1)}>
              <Plus />
              添加产品
            </button>
          )}
        </div>
        <div className="sidebottom">
          <button onClick={() => setModal('使用指南')}>
            <BookOpen />
            使用指南
          </button>
          <button onClick={() => go(1, '', '数据备份')}>
            <DatabaseBackup />
            数据备份
            {data.items.length > 0 &&
              (!data.backupAt || Date.now() - Date.parse(data.backupAt) > 7 * 86400000) && (
                <small className="warn">待备份</small>
              )}
          </button>
          <div className="local">
            <div className="disk">
              <HardDrive />
            </div>
            <div>
              本地工作区
              <small>
                <i />
                保存在此浏览器
              </small>
            </div>
          </div>
        </div>
      </aside>
      <main className="content">
        <button className="menu" onClick={() => setOpen(true)}>
          <PanelLeft />
          序集
        </button>
        {!modal && err}
        <Suspense fallback={<p className="muted">加载中…</p>}>
          {page === 0 ? (
            <Pool
              {...props}
              key={reset}
              product={product}
              view={poolView}
              setView={setPoolView}
              clearProduct={() => go(0)}
              startImport={() => setModal('从 GPT 导入')}
              alert={setError}
            />
          ) : page === 1 ? (
            <Assets
              {...props}
              tab={tab}
              setTab={setTab}
              backup={backup}
              restore={() => file.current?.click()}
            />
          ) : (
            <Report {...props} />
          )}
        </Suspense>
      </main>
      <input
        ref={file}
        hidden
        type="file"
        accept=".json"
        onChange={(e) => {
          void restore(e.target.files?.[0])
          e.target.value = ''
        }}
      />
      {modal && (
        <Dialog title={modal} close={close}>
          {err}
          <Suspense fallback="加载中…">
            {modal === '使用指南' ? (
              <div className="stack guide">
                <b>01　收集需求</b>点击「新建需求」手动记录，或选「从 GPT 导入」。复制分析指令，在
                ChatGPT 新会话里粘贴并补充反馈，再把返回的 JSON
                文件拖回这里，核对后入库。两个网页不会自动同步。
                <b>02　评估与安排</b>
                打开需求，确认真实性。填写五项评分，关联其他需求。依赖表示必须先做，递进表示先做有帮助。通过「排期」选择周期。
                <b>03　交付与汇报</b>
                将状态更新为已实现，填写实际收益。进入运营看板，选择产品和周期进行汇报。敏感项请事先标记。
                <b>04　保护数据</b>本地数据只在当前网址和浏览器内可见。定期下载 JSON
                备份，换设备、清理浏览器或迁移网址前先备份。Excel 用于交换条目。
              </div>
            ) : pending ? (
              <div className="stack">
                备份含 {pending.items.length} 条需求、{pending.links.length} 条关联。恢复后会替换本地{' '}
                {data.items.length} 条需求及全部规则，请确认已备份。
                <div className="row">
                  <button onClick={() => download(data)}>下载当前数据</button>
                  <button
                    className="primary"
                    onClick={async () => {
                      if (await save({ ...pending, revision: data.revision }, '备份已恢复')) {
                        close()
                        go(0)
                      }
                    }}
                  >
                    确认替换
                  </button>
                </div>
              </div>
            ) : modal === '从 GPT 导入' ? (
              <Import {...props} incoming={incoming} close={close} />
            ) : (
              <Editor {...props} product={product} id={id} close={close} />
            )}
          </Suspense>
        </Dialog>
      )}
      {notice && (
        <div role="status" className="notice">
          <CheckCircle2 />
          {notice}
        </div>
      )}
    </div>
  )
}
createRoot(document.getElementById('root')!).render(<App />)
