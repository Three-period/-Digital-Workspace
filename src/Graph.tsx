import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
  Background,
  Controls,
  ControlButton,
  Handle,
  MarkerType,
  Position,
  ReactFlow,
  ReactFlowProvider,
  useReactFlow,
  type Edge,
  type Node,
  type NodeProps,
  type NodeChange,
} from '@xyflow/react'
import '@xyflow/react/dist/style.css'
import { Focus, Maximize2, Minimize2, Pencil, RotateCcw } from 'lucide-react'
import { relations, type Item, type Props, type Relation } from './model'
import { graphLayout, type Point, type Positions } from './graphLayout'
import { positionKey, readGraphPositions, writeGraphPositions } from './graphPositions'
import './graph.css'

type GraphProps = Props & { items: Item[] }
const colors = {
  父子: '#365fe7',
  依赖: '#be740f',
  递进: '#0b8a71',
  协同: '#8063c5',
  重复: '#637085',
  冲突: '#ce5364',
}
const directional = (link: Relation) => ['依赖', '父子', '递进'].includes(link.type)

type RequirementNode = Node<{ item: Item }, 'requirement'>

const sides = [Position.Left, Position.Right, Position.Top, Position.Bottom]

function RequirementCard({ data: { item } }: NodeProps<RequirementNode>) {
  return (
    <div title={item.title}>
      {sides.map((side) => (
        <Handle key={'s-' + side} id={'s-' + side} type="source" position={side} isConnectable={false} />
      ))}
      {sides.map((side) => (
        <Handle key={'t-' + side} id={'t-' + side} type="target" position={side} isConnectable={false} />
      ))}
      <small>
        {item.id} · {item.level} · {item.status}
      </small>
      <strong>{item.title}</strong>
    </div>
  )
}
const nodeTypes = { requirement: RequirementCard }

function ports(from: Point, to: Point) {
  const x = to.x - from.x,
    y = to.y - from.y
  if (Math.abs(x) >= Math.abs(y)) {
    return x >= 0
      ? { sourceHandle: 's-right', targetHandle: 't-left' }
      : { sourceHandle: 's-left', targetHandle: 't-right' }
  }
  return y >= 0
    ? { sourceHandle: 's-bottom', targetHandle: 't-top' }
    : { sourceHandle: 's-top', targetHandle: 't-bottom' }
}

function connectors(links: Relation[], positions: Positions): Edge[] {
  const groups = new Map<string, Relation[]>()
  for (const link of links) {
    const key = JSON.stringify([link.from, link.to])
    if (!groups.has(key)) groups.set(key, [])
    groups.get(key)!.push(link)
  }
  return [...groups.entries()].map(([id, group]) => {
    const { from, to } = group[0]
    const type = group.find((link) => link.type === '父子')?.type ?? group[0].type
    const color = colors[type]
    return {
      id,
      source: from,
      target: to,
      ...ports(positions[from], positions[to]),
      label: group.map((l) => l.type).join(' · '),
      labelStyle: { fontSize: 12, fill: color, fontWeight: 600 },
      labelBgStyle: { fill: '#fff', stroke: '#e1e6ee' },
      style: {
        stroke: color,
        strokeWidth: type === '父子' ? 2 : 1.65,
        strokeDasharray: type === '递进' || type === '协同' ? '5 4' : undefined,
      },
      markerEnd: group.some(directional) ? { type: MarkerType.ArrowClosed, color } : undefined,
    }
  })
}

function Canvas({ data, items, edit }: GraphProps) {
  const flow = useReactFlow()
  const panel = useRef<HTMLElement>(null)
  const chart = useRef<HTMLDivElement>(null)
  const [full, setFull] = useState(false)
  const [manual, setManual] = useState(readGraphPositions)
  const manualRef = useRef(manual)
  const [resetCount, setResetCount] = useState(0)

  const leaveFullscreen = useCallback(() => {
    setFull(false)
    if (document.fullscreenElement === panel.current) void document.exitFullscreen().catch(() => {})
  }, [])

  function enterFullscreen() {
    setFull(true)
    // Fullscreen the graph itself. Keep a viewport-filling fallback when the API is unavailable.
    const section = panel.current
    if (section?.requestFullscreen) void section.requestFullscreen().catch(() => {})
  }

  useEffect(() => {
    const section = panel.current
    let native = false
    function syncFullscreen() {
      // Track the actual native state, including browser-driven exits.
      const active = document.fullscreenElement === section
      if (active || native) setFull(active)
      native = active
    }
    document.addEventListener('fullscreenchange', syncFullscreen)
    return () => {
      document.removeEventListener('fullscreenchange', syncFullscreen)
      if (document.fullscreenElement === section) void document.exitFullscreen().catch(() => {})
    }
  }, [])
  useEffect(() => {
    if (!full) return
    const previous = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    const escape = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !document.querySelector('dialog[open]')) leaveFullscreen()
    }
    window.addEventListener('keydown', escape)
    return () => {
      document.body.style.overflow = previous
      window.removeEventListener('keydown', escape)
    }
  }, [full, leaveFullscreen])
  const [type, setType] = useState('')
  const [selected, setSelected] = useState('')
  const byId = useMemo(() => new Map(items.map((i) => [i.id, i])), [items])
  const visibleLinks = useMemo(
    () => data.links.filter((l) => byId.has(l.from) && byId.has(l.to)),
    [data.links, byId],
  )
  const links = useMemo(() => visibleLinks.filter((l) => !type || l.type === type), [visibleLinks, type])
  const automatic = useMemo(() => graphLayout(items, visibleLinks), [items, visibleLinks])
  const positions = useMemo<Positions>(
    () =>
      Object.fromEntries(
        items.map((item) => [item.id, manual[positionKey(item)] ?? automatic[item.id]]),
      ),
    [items, manual, automatic],
  )
  const nodes = useMemo<RequirementNode[]>(
    () =>
      items.map((item) => ({
        id: item.id,
        type: 'requirement',
        position: positions[item.id],
        data: { item },
        ariaLabel: item.id + ' ' + item.title,
        style: { width: 214, height: 84 },
      })),
    [items, positions],
  )
  const edges = useMemo(() => connectors(links, positions), [links, positions])
  const graphKey = JSON.stringify([type, ...items.map((i) => i.id)])
  const extent = Object.values(positions).reduce(
    (max, p) => Math.max(max, Math.abs(p.x), Math.abs(p.y)),
    1,
  )
  const minZoom = Math.min(0.05, 0.5 / Math.max(1, items.length), 100 / extent)

  function updatePositions(changes: NodeChange<RequirementNode>[]) {
    let next = manualRef.current
    let persist = false
    for (const change of changes) {
      if (change.type !== 'position' || !change.position) continue
      const item = byId.get(change.id)
      if (!item) continue
      const key = positionKey(item)
      next = { ...next, [key]: change.position }
      persist ||= !change.dragging
    }
    if (next !== manualRef.current) {
      manualRef.current = next
      setManual(next)
      if (persist) writeGraphPositions(next)
    }
  }
  function resetLayout() {
    const next = { ...manualRef.current }
    for (const item of items) delete next[positionKey(item)]
    manualRef.current = next
    setManual(next)
    writeGraphPositions(next)
    setResetCount((count) => count + 1)
  }

  useEffect(() => {
    // Refit the same canvas after filtering and after the real viewport resizes.
    const element = chart.current
    if (!element) return
    let frame = 0
    const fit = () => {
      cancelAnimationFrame(frame)
      frame = requestAnimationFrame(() => void flow.fitView({ maxZoom: 1, padding: 0.18 }))
    }
    const observer = new ResizeObserver(fit)
    observer.observe(element)
    fit()
    return () => {
      observer.disconnect()
      cancelAnimationFrame(frame)
    }
  }, [full, graphKey, resetCount, flow])

  const current = byId.get(selected)
  const adjacent = current ? links.filter((l) => l.from === selected || l.to === selected) : links
  const select = (id: string) => {
    setSelected(id)
    if (id) void flow.fitView({ nodes: [{ id }], maxZoom: 1, duration: 250 })
    else void flow.fitView({ maxZoom: 1, padding: 0.18, duration: 250 })
  }
  return (
    <section
      ref={panel}
      className={'panel demand-graph' + (full ? ' graph-fullscreen' : '')}
      aria-label={full ? '全屏关系图谱' : '关系图谱画布'}
    >
      <div className="graph-bar">
        <strong>
          {items.length} 个需求 · {links.length} 条关系
        </strong>
        <select
          aria-label="筛选关系类型"
          value={type}
          onChange={(e) => {
            setType(e.target.value)
            setSelected('')
          }}
        >
          <option value="">全部关系</option>
          {relations.map((r) => (
            <option key={r}>{r}</option>
          ))}
        </select>
        <select aria-label="定位需求" value={current?.id ?? ''} onChange={(e) => select(e.target.value)}>
          <option value="">定位需求</option>
          {items.map((i) => (
            <option key={i.id} value={i.id}>
              {i.id} · {i.title}
            </option>
          ))}
        </select>
        <button onClick={() => select('')}>
          <Focus size={15} />
          总览
        </button>
        <button
          disabled={!items.some((item) => manual[positionKey(item)])}
          title="仅恢复当前可见需求的自动布局"
          onClick={resetLayout}
        >
          <RotateCcw size={15} />
          恢复自动布局
        </button>
      </div>
      <div className="graph-body">
        <div className="graph-chart" ref={chart}>
          <ReactFlow<RequirementNode>
            nodeTypes={nodeTypes}
            nodes={nodes.map((n) => ({ ...n, selected: n.id === selected }))}
            edges={edges}
            nodesConnectable={false}
            nodesDraggable
            edgesReconnectable={false}
            deleteKeyCode={null}
            onNodesChange={updatePositions}
            onNodeDragStop={() => writeGraphPositions(manualRef.current)}
            onNodeClick={(_, node) => setSelected(node.id)}
            onEdgeClick={(_, edge) => setSelected(edge.source)}
            onPaneClick={() => setSelected('')}
            fitView
            fitViewOptions={{ maxZoom: 1, padding: 0.18 }}
            minZoom={minZoom}
          >
            <Controls showInteractive={false} showFitView={false}>
              <ControlButton
                aria-label={full ? '退出全屏' : '全览'}
                title={full ? '退出全屏（Esc）' : '全览（全屏查看）'}
                onClick={full ? leaveFullscreen : enterFullscreen}
              >
                {full ? <Minimize2 /> : <Maximize2 />}
              </ControlButton>
            </Controls>
            <Background color="#cdd6e6" gap={18} />
          </ReactFlow>
        </div>
        <div className="graph-info">
          {current ? (
            <>
              <strong>{current.title}</strong>
              <button onClick={() => edit(current.id)}>
                <Pencil size={14} />
                编辑需求与关系
              </button>
            </>
          ) : (
            <strong>关系明细</strong>
          )}
          {!adjacent.length && <p className="muted">当前范围内暂无关系。选择需求后可编辑关联。</p>}
          {adjacent.map(({ from, to, type, reason }, i) => (
            <div key={i} className="graph-pair">
              <span style={{ color: colors[type] }}>{type}</span>
              <button onClick={() => select(from)}>{byId.get(from)?.title}</button>
              <small className="muted">
                {
                  {
                    父子: '包含',
                    递进: '先做有助于',
                    依赖: '完成后才可做',
                    协同: '与之协同',
                    重复: '与之重复',
                    冲突: '与之冲突',
                  }[type]
                }
              </small>
              <button onClick={() => select(to)}>{byId.get(to)?.title}</button>
              {reason && <p className="muted">{reason}</p>}
            </div>
          ))}
        </div>
      </div>
    </section>
  )
}
export default function Graph(props: GraphProps) {
  return (
    <ReactFlowProvider>
      <Canvas {...props} />
    </ReactFlowProvider>
  )
}
