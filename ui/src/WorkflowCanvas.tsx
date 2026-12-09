import { fitCamera, zoomAt, type Camera, type GpuCanvas as CanvasInstance } from 'gpucanvas'
import { CanvasNode, GpuCanvas } from 'gpucanvas/react'
import { Copy, EyeOff, Group, LayoutGrid, Lock, LockOpen, Minus, Plus, Scan, Trash2, Ungroup } from 'lucide-react'
import { useEffect, useEffectEvent, useId, useRef, useState, type CSSProperties, type KeyboardEvent, type MouseEvent, type PointerEvent, type ReactNode } from 'react'
import { WorkflowContextMenu } from './WorkflowContextMenu'
import { WorkflowMultiSelectToolbar } from './WorkflowMultiSelectToolbar'
import { WorkflowNodeOptions } from './WorkflowNodeOptions'
import { WorkspaceSelect } from './WorkspaceSelect'
import { WorkflowLibrary, type WorkflowLibraryActions } from './WorkflowLibrary'
import {
  alignNodePositions,
  arrangeNodePositions,
  distributeNodePositions,
  groupFrameBounds,
  normalizeRect,
  rectIntersects,
  type AlignMode,
  type DistributeAxis,
} from './workflowLayout'
import type { WorkflowKind } from './workflow'
import './WorkflowCanvas.css'

type Point = { x: number; y: number }
type Box = Point & { width: number; height: number }
type Direction = 'input' | 'output'
type TrackpadGesture = Event & { scale?: number; clientX?: number; clientY?: number }
type EdgeDisplayMode = 'curved' | 'orthogonal' | 'hidden'
type CanvasDisplay = { showGrid: boolean; edgeMode: EdgeDisplayMode }

export type WorkflowPort = { id: string; type: string; label?: string }
export type WorkflowCanvasNode = Box & {
  id: string
  kind: string
  groupId?: string
  collapsed?: boolean
  color?: string
  positionLocked?: boolean
  inputs?: readonly WorkflowPort[]
  outputs?: readonly WorkflowPort[]
}
export type WorkflowEndpoint = { nodeId: string; portId: string }
export type WorkflowCanvasEdge = { id: string; source: WorkflowEndpoint; target: WorkflowEndpoint }

type Props<T extends WorkflowCanvasNode> = {
  nodes: readonly T[]
  edges: readonly WorkflowCanvasEdge[]
  renderNode: (node: T) => ReactNode
  selectedId: string | null
  onSelect: (id: string | null) => void
  onMove: (id: string, position: Point) => void
  onMoveNodes?: (positions: ReadonlyMap<string, Point>) => void
  onGroupSelected?: (ids: readonly string[]) => void
  onUngroupSelected?: (ids: readonly string[]) => void
  onCopyNodes?: (ids: readonly string[]) => void
  onDeleteNodes?: (ids: readonly string[]) => void
  onAddNode: (kind: WorkflowKind, position: Point) => void
  onCopyNode: (node: T) => void
  onTogglePositionLock: (id: string) => void
  onDeleteNode: (node: T) => void
  canDeleteNode: (node: T) => boolean
  onConnect: (source: WorkflowEndpoint, target: WorkflowEndpoint) => void
  onRemoveEdge: (id: string) => void
  onViewportChange?: (center: Point) => void
  library?: WorkflowLibraryActions
  empty?: ReactNode
}

type PortPosition = { endpoint: WorkflowEndpoint; direction: Direction; port: WorkflowPort; point: Point }
type MapFrame = { x: number; y: number; scale: number }
type ContextMenu = { anchor: Point; origin: HTMLElement } & (
  { kind: 'pane'; position: Point } | { kind: 'node'; id: string }
)

const START_CAMERA = { x: 0, y: 0, zoom: 1 }
const CAMERA_KEY = 'plintharc.workflow-camera'
const DISPLAY_KEY = 'plintharc.workflow-display'
const EDGE_DISPLAY: Record<EdgeDisplayMode, { label: string; next: EdgeDisplayMode; action: string }> = {
  curved: { label: '曲线', next: 'hidden', action: '隐藏连线' },
  hidden: { label: '隐藏', next: 'orthogonal', action: '切换为直角连线' },
  orthogonal: { label: '直角', next: 'curved', action: '切换为曲线连线' },
}
const MAP_WIDTH = 178
const MAP_HEIGHT = 118
const ZOOM_PRESETS = [10, 25, 35, 50, 75, 100, 150, 200, 300, 500]
const PORT_SIZE = 24
const PORT_TOP = 62
const PORT_GAP = 24

function portAccent(portType: string, nodeKind?: string): string {
  if (portType === 'media:image') return '#22c58b'
  if (portType === 'media:video') return '#3b9eff'
  if (portType === 'model-package') return '#7c85ff'
  if (portType.endsWith(':sampler')) return '#f59e0b'
  if (portType.endsWith(':audio_vae')) return '#f43f5e'
  if (portType.endsWith(':text_encoder')) return '#0ea5e9'
  if (portType.endsWith(':embeddings_connectors')) return '#fbbf24'
  if (portType.endsWith(':video_vae') || portType.endsWith(':vae')) return '#10b981'
  if (portType.endsWith(':diffusion_model')) return '#818cf8'
  if (nodeKind === 'preview-image') return '#22c58b'
  if (nodeKind === 'preview-video') return '#3b9eff'
  if (nodeKind === 'preview-audio') return '#f43f5e'
  if (nodeKind === 'group') return '#a855f7'
  if (nodeKind === 'image') return '#22c58b'
  if (nodeKind === 'video') return '#3b9eff'
  if (nodeKind === 'sampler') return '#f59e0b'
  return '#7c85ff'
}

function edgeSemantic(portType: string): string {
  if (portType.startsWith('media:')) return 'media'
  if (portType.endsWith(':sampler')) return 'sampler'
  if (portType === 'model-package') return 'model'
  return 'component'
}

function readCamera(): Camera | null {
  try {
    const saved = JSON.parse(window.localStorage.getItem(CAMERA_KEY) ?? 'null') as Camera | null
    if (saved && Number.isFinite(saved.x) && Number.isFinite(saved.y) && Number.isFinite(saved.zoom)
      && saved.zoom >= 0.02 && saved.zoom <= 16) return saved
  } catch {
    // Use the initial view if the saved camera is damaged.
  }
  return null
}

function readDisplay(): CanvasDisplay {
  try {
    const saved = JSON.parse(window.localStorage.getItem(DISPLAY_KEY) ?? 'null') as Partial<CanvasDisplay> | null
    const edgeMode = saved?.edgeMode === 'orthogonal' || saved?.edgeMode === 'hidden' ? saved.edgeMode : 'curved'
    return { showGrid: saved?.showGrid !== false, edgeMode }
  } catch {
    return { showGrid: true, edgeMode: 'curved' }
  }
}

function writeCanvasSetting(key: string, value: Camera | CanvasDisplay) {
  try {
    window.localStorage.setItem(key, JSON.stringify(value))
  } catch {
    // The working view stays usable without storage.
  }
}

function scrollableNodeArea(target: EventTarget | null, horizontal: boolean) {
  if (!(target instanceof Element)) return false
  const boundary = target.closest('[data-workflow-interactive]')
  if (!boundary) return false
  for (let element: Element | null = target; element && boundary.contains(element); element = element.parentElement) {
    const style = getComputedStyle(element)
    const size = horizontal ? element.scrollWidth - element.clientWidth : element.scrollHeight - element.clientHeight
    if (size > 1 && /auto|scroll|overlay/.test(horizontal ? style.overflowX : style.overflowY)) return true
  }
  return false
}

function wheelFactor(event: WheelEvent) {
  const sensitivity = event.deltaMode === 1
    ? 0.05
    : event.deltaMode === 2
      ? 0.2
      : (event.ctrlKey || event.metaKey ? 0.006 : 0.002)
  return Math.exp(-event.deltaY * sensitivity)
}

function boundsOf(boxes: readonly Box[]): Box {
  const left = Math.min(...boxes.map((box) => box.x))
  const top = Math.min(...boxes.map((box) => box.y))
  const right = Math.max(...boxes.map((box) => box.x + box.width))
  const bottom = Math.max(...boxes.map((box) => box.y + box.height))
  return { x: left, y: top, width: right - left, height: bottom - top }
}

function portPoint(node: WorkflowCanvasNode, direction: Direction, index: number): Point {
  const count = (direction === 'input' ? node.inputs : node.outputs)?.length ?? 1
  const baseTop = node.kind === 'group' ? 106 : PORT_TOP
  const first = Math.min(baseTop, node.height / 2)
  const gap = Math.min(PORT_GAP, (node.height - PORT_SIZE / 2 - first) / Math.max(1, count - 1))
  return {
    x: node.x + (direction === 'input' ? PORT_SIZE / 2 : node.width - PORT_SIZE / 2),
    y: node.y + first + index * gap,
  }
}

function sameEndpoint(left: WorkflowEndpoint, right: WorkflowEndpoint) {
  return left.nodeId === right.nodeId && left.portId === right.portId
}

function compatible(left: PortPosition, right: PortPosition) {
  return left.direction !== right.direction && left.endpoint.nodeId !== right.endpoint.nodeId && left.port.type === right.port.type
}

function cable(from: Point, to: Point, mode: EdgeDisplayMode = 'curved') {
  if (mode === 'orthogonal') {
    if (from.x <= to.x) {
      return `M ${from.x} ${from.y} H ${(from.x + to.x) / 2} V ${to.y} H ${to.x}`
    }
    // 节点顺序反过来时，先从端口向外走，再绕过节点顶部。
    const above = Math.min(from.y, to.y) - PORT_TOP - 20
    return `M ${from.x} ${from.y} H ${from.x + 24} V ${above} H ${to.x - 24} V ${to.y} H ${to.x}`
  }
  const curve = Math.max(42, Math.min(156, Math.abs(to.x - from.x) * 0.45))
  return `M ${from.x} ${from.y} C ${from.x + curve} ${from.y}, ${to.x - curve} ${to.y}, ${to.x} ${to.y}`
}

function edgeHitArea(view: Box, ports: readonly PortPosition[], nodes: readonly Box[]) {
  const bounds = `M ${view.x} ${view.y} h ${view.width} v ${view.height} h ${-view.width} Z`
  const portHoles = ports.map(({ point: { x, y } }) => {
    const r = PORT_SIZE / 2
    return `M ${x - r} ${y} a ${r} ${r} 0 1 0 ${r * 2} 0 a ${r} ${r} 0 1 0 ${-r * 2} 0 Z`
  })
  const nodeHoles = nodes.map(({ x, y, width, height }) => `M ${x} ${y} h ${width} v ${height} h ${-width} Z`)
  return `${bounds} ${portHoles.join(' ')} ${nodeHoles.join(' ')}`
}

function mapOf(bounds: Box): MapFrame {
  const scale = Math.min((MAP_WIDTH - 12) / Math.max(bounds.width, 1), (MAP_HEIGHT - 12) / Math.max(bounds.height, 1))
  return {
    scale,
    x: bounds.x - (MAP_WIDTH / scale - bounds.width) / 2,
    y: bounds.y - (MAP_HEIGHT / scale - bounds.height) / 2,
  }
}

function inMap(box: Box, frame: MapFrame): Box {
  return {
    x: (box.x - frame.x) * frame.scale,
    y: (box.y - frame.y) * frame.scale,
    width: box.width * frame.scale,
    height: box.height * frame.scale,
  }
}

export function WorkflowCanvas<T extends WorkflowCanvasNode>({
  nodes, edges, renderNode, selectedId, onSelect, onMove, onMoveNodes,
  onGroupSelected, onUngroupSelected, onCopyNodes, onDeleteNodes,
  onAddNode, onCopyNode, onTogglePositionLock,
  onDeleteNode, canDeleteNode, onConnect, onRemoveEdge, onViewportChange, library, empty,
}: Props<T>) {
  const edgeHitClip = useId()
  const minimapMask = useId()
  const gridPattern = useId()
  const gridMask = useId()
  const stage = useRef<HTMLDivElement>(null)
  const minimap = useRef<SVGSVGElement>(null)
  const canvas = useRef<CanvasInstance | null>(null)
  const [savedCamera] = useState(readCamera)
  const initialFit = useRef(savedCamera !== null)
  const fitInsertedGraph = useRef(false)
  const currentCamera = useRef(savedCamera ?? START_CAMERA)
  const writeTimer = useRef<number | undefined>(undefined)
  const pointerSession = useRef<AbortController | null>(null)
  const suppressPortClick = useRef(false)
  const suppressCanvasClick = useRef(false)
  const spaceHeld = useRef(false)
  const [camera, setCamera] = useState<Camera>(savedCamera ?? START_CAMERA)
  const [display, setDisplay] = useState(readDisplay)
  const [usesGpu, setUsesGpu] = useState(false)
  const [size, setSize] = useState({ width: 1, height: 1 })
  const [moving, setMoving] = useState<ReadonlyMap<string, Point> | null>(null)
  const [marquee, setMarquee] = useState<{ start: Point; current: Point } | null>(null)
  const [armed, setArmed] = useState<{ endpoint: WorkflowEndpoint; direction: Direction } | null>(null)
  const [wire, setWire] = useState<{ endpoint: WorkflowEndpoint; direction: Direction; point: Point } | null>(null)
  const [selectedEdge, setSelectedEdge] = useState<string | null>(null)
  const [contextMenu, setContextMenu] = useState<ContextMenu | null>(null)
  const [libraryOpen, setLibraryOpen] = useState(false)
  const [multiSelection, setMultiSelection] = useState<string[]>([])
  const [handMode, setHandMode] = useState(false)
  const [panning, setPanning] = useState(false)
  const [frozenMap, setFrozenMap] = useState<MapFrame | null>(null)
  const [measuredHeights, setMeasuredHeights] = useState<Record<string, number>>({})
  const [hoveredPortKey, setHoveredPortKey] = useState<string | null>(null)
  const measureNodes = useRef(new Map<string, HTMLDivElement>())
  const measureObserver = useRef<ResizeObserver | null>(null)
  const minimapDrag = useRef<{ pointerId: number; frame: MapFrame; offset: Point; moved: boolean } | null>(null)

  useEffect(() => {
    const observer = new ResizeObserver((entries) => {
      setMeasuredHeights((current) => {
        let changed = false
        const next = { ...current }
        for (const entry of entries) {
          const el = entry.target as HTMLElement
          const id = el.dataset.measureId
          if (!id) continue
          const measured = Math.ceil(el.offsetHeight)
          if (measured > 0 && Math.abs((next[id] ?? 0) - measured) > 1) {
            next[id] = measured
            changed = true
          }
        }
        return changed ? next : current
      })
    })
    measureObserver.current = observer
    for (const el of measureNodes.current.values()) observer.observe(el)
    return () => {
      observer.disconnect()
      measureObserver.current = null
    }
  }, [])

  function bindMeasure(id: string) {
    return (el: HTMLDivElement | null) => {
      const prev = measureNodes.current.get(id)
      if (prev && prev !== el) {
        measureObserver.current?.unobserve(prev)
        measureNodes.current.delete(id)
      }
      if (el) {
        measureNodes.current.set(id, el)
        measureObserver.current?.observe(el)
      }
    }
  }

  const baseDisplayedNodes = nodes.map((node) => {
    const pos = moving?.get(node.id)
    const measured = measuredHeights[node.id]
    const isExpandedGroup = node.kind === 'group' && node.collapsed === false
    const height = isExpandedGroup
      ? node.height
      : measured
        ? (node.kind === 'group' ? Math.max(node.height, measured) : measured)
        : node.height
    return pos ? { ...node, ...pos, height } : height !== node.height ? { ...node, height } : node
  })
  const displayedNodes = baseDisplayedNodes.map((node) => {
    if (node.kind !== 'group' || node.collapsed !== false) return node
    const members = baseDisplayedNodes.filter((m) => m.groupId === node.id)
    const frame = groupFrameBounds(members)
    return frame ? { ...node, ...frame } : node
  })
  const solidNodes = displayedNodes.filter((node) => !(node.kind === 'group' && node.collapsed === false))
  const selected = !selectedId ? [] : multiSelection.includes(selectedId)
    ? multiSelection.filter((id) => nodes.some((node) => node.id === id))
    : nodes.some((node) => node.id === selectedId) ? [selectedId] : []
  const selectedNodesList = selected
    .map((id) => displayedNodes.find((n) => n.id === id))
    .filter((n): n is T => Boolean(n))
  const selectionHasGroup = selectedNodesList.some((n) => n.kind === 'group' || Boolean(n.groupId))
  const canDeleteSelected = selectedNodesList.length > 0 && selectedNodesList.some((n) => canDeleteNode(n))
  const ports = displayedNodes.flatMap((node) => [
    ...node.inputs?.map((port, index) => ({ port, index, direction: 'input' as const })) ?? [],
    ...node.outputs?.map((port, index) => ({ port, index, direction: 'output' as const })) ?? [],
  ].map(({ port, direction, index }): PortPosition => ({
    endpoint: { nodeId: node.id, portId: port.id }, direction, port, point: portPoint(node, direction, index),
  })))
  const findPort = (endpoint: WorkflowEndpoint, direction: Direction) =>
    ports.find((port) => port.direction === direction && sameEndpoint(port.endpoint, endpoint))
  const activePort = wire ?? armed
  const origin = activePort && findPort(activePort.endpoint, activePort.direction)
  const connectedPorts = new Set<string>()
  for (const edge of edges) {
    connectedPorts.add(`${edge.source.nodeId}:output:${edge.source.portId}`)
    connectedPorts.add(`${edge.target.nodeId}:input:${edge.target.portId}`)
  }
  const edgesVisible = display.edgeMode !== 'hidden'
  const selectedConnection = edgesVisible ? edges.find((edge) => edge.id === selectedEdge) : undefined
  const contextNode = contextMenu?.kind === 'node' ? nodes.find((node) => node.id === contextMenu.id) : undefined
  const edgeControl = EDGE_DISPLAY[display.edgeMode]
  const gridAction = display.showGrid ? '隐藏背景网格' : '显示背景网格'
  const gridOverlay = display.showGrid && usesGpu
  const worldTransform = `translate(${-camera.x * camera.zoom} ${-camera.y * camera.zoom}) scale(${camera.zoom})`
  const view = { x: camera.x, y: camera.y, width: size.width / camera.zoom, height: size.height / camera.zoom }
  const mapFrame = frozenMap ?? mapOf(boundsOf([view, ...displayedNodes]))
  const mapView = inMap(view, mapFrame)
  const zoomPercent = Math.round(camera.zoom * 100)
  const zoomLevels = ZOOM_PRESETS.includes(zoomPercent)
    ? ZOOM_PRESETS : [...ZOOM_PRESETS, zoomPercent].sort((a, b) => a - b)

  const reportViewport = useEffectEvent((center: Point) => onViewportChange?.(center))
  useEffect(() => {
    reportViewport({ x: camera.x + size.width / (2 * camera.zoom), y: camera.y + size.height / (2 * camera.zoom) })
  }, [camera, size])

  useEffect(() => {
    writeCanvasSetting(DISPLAY_KEY, display)
  }, [display])

  useEffect(() => {
    function flush() {
      window.clearTimeout(writeTimer.current)
      writeCanvasSetting(CAMERA_KEY, currentCamera.current)
    }
    window.addEventListener('pagehide', flush)
    return () => {
      window.removeEventListener('pagehide', flush)
      flush()
    }
  }, [])

  useEffect(() => {
    const host = stage.current
    const map = minimap.current
    if (!host) return
    let gestureScale: number | null = null

    const observer = new ResizeObserver(([entry]) => {
      if (!entry) return
      const { width, height } = entry.contentRect
      setSize({ width: Math.max(1, width), height: Math.max(1, height) })
    })
    observer.observe(host)

    const themeObserver = new MutationObserver(() => {
      const instance = canvas.current
      if (instance?.mode !== 'gpu' || !instance.surface.isConnected) return
      instance.setBackground(getComputedStyle(host).backgroundColor)
      instance.invalidate()
    })
    themeObserver.observe(document.documentElement, { attributeFilter: ['data-theme'] })

    function zoomCanvas(factor: number, pointer?: { clientX?: number; clientY?: number }) {
      const instance = canvas.current
      if (!instance?.surface.isConnected) return
      const { left, top, width, height } = instance.surface.getBoundingClientRect()
      const { clientX = NaN, clientY = NaN } = pointer ?? {}
      const x = Number.isFinite(clientX) ? clientX - left : width / 2
      const y = Number.isFinite(clientY) ? clientY - top : height / 2
      instance.setCamera(zoomAt(instance.getCamera(), x, y, factor))
    }

    function zoomWithWheel(event: WheelEvent) {
      const instance = canvas.current
      if (!instance?.surface.isConnected) return
      event.stopPropagation()
      const forceZoom = event.ctrlKey || event.metaKey
      const horizontal = event.shiftKey || Math.abs(event.deltaX) > Math.abs(event.deltaY)
      if (!forceZoom && gestureScale === null && !pointerSession.current && scrollableNodeArea(event.target, horizontal)) return
      event.preventDefault()
      if (pointerSession.current || gestureScale !== null || !event.deltaY) return
      zoomCanvas(wheelFactor(event), event)
    }

    function zoomFromMap(event: WheelEvent) {
      event.preventDefault()
      if (!pointerSession.current && gestureScale === null) zoomCanvas(wheelFactor(event))
    }

    function beginPinch(event: Event) {
      if (!canvas.current?.surface.isConnected) return
      event.preventDefault()
      gestureScale = 1
    }

    function updatePinch(event: TrackpadGesture) {
      if (gestureScale === null) return
      event.preventDefault()
      const { scale } = event
      if (scale === undefined || !Number.isFinite(scale) || scale <= 0) return
      const factor = scale / gestureScale
      gestureScale = scale
      if (!pointerSession.current) zoomCanvas(factor, event.currentTarget === map ? undefined : event)
    }

    function finishPinch(event: Event) {
      if (gestureScale === null) return
      event.preventDefault()
      gestureScale = null
    }

    function pressSpace(event: globalThis.KeyboardEvent) {
      if (event.code !== 'Space' || event.defaultPrevented || event.metaKey || event.ctrlKey || event.altKey) return
      if (event.target instanceof Element
        && event.target.closest('input, textarea, select, button, a[href], [contenteditable]:not([contenteditable="false"]), dialog[open]')) return
      event.preventDefault()
      spaceHeld.current = true
      setHandMode(true)
    }

    function resetHand() {
      spaceHeld.current = false
      setHandMode(false)
    }

    function releaseSpace(event: globalThis.KeyboardEvent) {
      if (event.code === 'Space') resetHand()
    }

    function resetInput() {
      gestureScale = null
      resetHand()
    }

    const listeners = new AbortController()
    const signal = listeners.signal
    const cancelable = { passive: false, signal }
    host.addEventListener('wheel', zoomWithWheel, { ...cancelable, capture: true })
    map?.addEventListener('wheel', zoomFromMap, cancelable)
    // Safari and WKWebView can send native gestures instead of Ctrl+Wheel.
    for (const target of [host, map]) {
      target?.addEventListener('gesturestart', beginPinch, cancelable)
      target?.addEventListener('gesturechange', updatePinch, cancelable)
      target?.addEventListener('gestureend', finishPinch, cancelable)
    }
    window.addEventListener('keydown', pressSpace, { signal })
    window.addEventListener('keyup', releaseSpace, { signal })
    window.addEventListener('blur', resetInput, { signal })
    return () => {
      listeners.abort()
      observer.disconnect()
      themeObserver.disconnect()
      pointerSession.current?.abort()
    }
  }, [])

  function handleCamera(next: Camera) {
    currentCamera.current = next
    setCamera(next)
    window.clearTimeout(writeTimer.current)
    writeTimer.current = window.setTimeout(() => writeCanvasSetting(CAMERA_KEY, next), 180)
  }

  function commitMovePositions(positions: ReadonlyMap<string, Point>) {
    if (!positions.size) return
    if (onMoveNodes) {
      onMoveNodes(positions)
      return
    }
    for (const [id, point] of positions) onMove(id, point)
  }

  function applySelection(nextIds: readonly string[]) {
    const unique = [...new Set(nextIds)].filter((id) => nodes.some((n) => n.id === id))
    setSelectedEdge(null)
    if (unique.length >= 2) {
      setMultiSelection(unique)
      onSelect(unique.at(-1) ?? null)
    } else if (unique.length === 1) {
      setMultiSelection([])
      onSelect(unique[0])
    } else {
      setMultiSelection([])
      onSelect(null)
    }
  }

  function selectAllNodes() {
    applySelection(solidNodes.map((n) => n.id))
  }

  function alignSelected(mode: AlignMode) {
    const positions = alignNodePositions(displayedNodes, selected, mode)
    commitMovePositions(positions)
  }

  function distributeSelected(axis: DistributeAxis) {
    const positions = distributeNodePositions(displayedNodes, selected, axis)
    commitMovePositions(positions)
  }

  function arrangeNodes(targetIds?: readonly string[]) {
    const positions = arrangeNodePositions(displayedNodes, edges, targetIds)
    commitMovePositions(positions)
  }

  function toggleGroupOnSelection() {
    if (!selected.length) return
    if (selectionHasGroup) {
      onUngroupSelected?.(selected)
      return
    }
    if (selected.length >= 2) {
      onGroupSelected?.(selected)
    }
  }

  function copySelectedNodes() {
    if (!selected.length) return
    if (onCopyNodes) {
      onCopyNodes(selected)
      return
    }
    const single = nodes.find((n) => n.id === selected[0])
    if (single) onCopyNode(single)
  }

  function deleteSelectedNodes() {
    const deletable = selectedNodesList.filter((n) => canDeleteNode(n))
    if (!deletable.length) return
    if (onDeleteNodes) {
      onDeleteNodes(deletable.map((n) => n.id))
    } else {
      for (const node of deletable) onDeleteNode(node)
    }
    setMultiSelection([])
    onSelect(null)
  }

  function startHandPan(event: PointerEvent<HTMLDivElement>) {
    const target = event.target
    if (!(target instanceof Element) || !event.currentTarget.contains(target)
      || !event.isPrimary || event.pointerType === 'touch') return
    suppressCanvasClick.current = false
    const isBlankSurface = target.matches('[data-gpucanvas-surface]')
      || !target.closest('.workflow-node, .workflow-edge__hit, .workflow-port')

    if (event.button !== 1 && (event.button !== 0 || !spaceHeld.current)) {
      // Left-drag on blank canvas draws a marquee box selection instead of gpucanvas background drag.
      if (event.button === 0 && isBlankSurface && !pointerSession.current) {
        if (target.matches('[data-gpucanvas-surface]')) event.stopPropagation()
        const startWorld = worldAt(event)
        if (!startWorld) return
        const additive = event.shiftKey || event.ctrlKey || event.metaKey
        const baseSelection = additive ? [...selected] : []
        const snapshotNodes = solidNodes
        trackPointer(event, (move) => {
          const currentWorld = worldAt(move)
          if (!currentWorld) return
          setMarquee({ start: startWorld, current: currentWorld })
          const box = normalizeRect(startWorld, currentWorld)
          const hitIds = snapshotNodes.filter((n) => rectIntersects(box, n)).map((n) => n.id)
          applySelection(additive ? [...baseSelection, ...hitIds] : hitIds)
        }, (_end, moved) => {
          setMarquee(null)
          if (moved) {
            suppressCanvasClick.current = true
            stage.current?.focus({ preventScroll: true })
          }
        })
      }
      return
    }
    const instance = canvas.current
    if (!instance?.surface.isConnected || pointerSession.current) return
    event.stopPropagation()
    event.preventDefault()
    suppressCanvasClick.current = event.button === 0
    setPanning(true)
    const { clientX, clientY } = event
    const view = instance.getCamera()
    trackPointer(event, (move) => {
      if (!instance.surface.isConnected) return
      instance.setCamera({
        ...view,
        x: view.x - (move.clientX - clientX) / view.zoom,
        y: view.y - (move.clientY - clientY) / view.zoom,
      })
    }, () => setPanning(false))
  }

  function fit(instance: CanvasInstance, bounds = nodes.length ? boundsOf(nodes) : null) {
    if (!bounds) {
      instance.setCamera(START_CAMERA)
      return
    }
    const { clientWidth: width, clientHeight: height } = instance.surface
    const padding = Math.min(64, width / 5, height / 5)
    const fitted = fitCamera(bounds, width, height, padding)
    instance.setCamera(fitted.zoom <= 1 ? fitted : {
      x: bounds.x + (bounds.width - width) / 2,
      y: bounds.y + (bounds.height - height) / 2,
      zoom: 1,
    })
  }

  const fitCurrentGraph = useEffectEvent(() => {
    if (canvas.current?.surface.isConnected) fit(canvas.current)
  })
  useEffect(() => {
    if (!fitInsertedGraph.current) return
    fitInsertedGraph.current = false
    fitCurrentGraph()
  }, [nodes])

  function handleReady(instance: CanvasInstance) {
    canvas.current = instance
    setUsesGpu(instance.mode === 'gpu')
    if (instance.mode === 'gpu' && stage.current) {
      instance.setBackground(getComputedStyle(stage.current).backgroundColor)
    }
    if (!initialFit.current) {
      initialFit.current = true
      const bounds = nodes.length ? boundsOf(nodes) : null
      const { clientWidth, clientHeight } = instance.surface
      if (bounds && (bounds.x < 72 || bounds.y < 0 || bounds.x + bounds.width + 32 > clientWidth || bounds.y + bounds.height + 24 > clientHeight)) {
        fit(instance, bounds)
        return
      }
    }
    instance.setCamera(currentCamera.current)
  }

  function worldAt(event: { clientX: number; clientY: number }): Point | undefined {
    const instance = canvas.current
    if (!instance?.surface.isConnected) return
    const { left, top } = instance.surface.getBoundingClientRect()
    return instance.screenToWorld({ x: event.clientX - left, y: event.clientY - top })
  }

  function trackPointer(
    start: PointerEvent<HTMLElement>,
    move: (event: globalThis.PointerEvent) => void,
    finish: (event: globalThis.PointerEvent, moved: boolean) => void,
  ) {
    pointerSession.current?.abort()
    const controller = new AbortController()
    pointerSession.current = controller
    const { pointerId, clientX, clientY } = start
    let moved = false
    const options = { signal: controller.signal }
    window.addEventListener('pointermove', (event) => {
      if (event.pointerId !== pointerId) return
      moved ||= Math.hypot(event.clientX - clientX, event.clientY - clientY) >= 4
      if (moved) move(event)
    }, options)
    function end(event: globalThis.PointerEvent) {
      if (event.pointerId !== pointerId) return
      controller.abort()
      pointerSession.current = null
      finish(event, moved && event.type === 'pointerup')
    }
    window.addEventListener('pointerup', end, options)
    window.addEventListener('pointercancel', end, options)
    window.addEventListener('blur', () => {
      controller.abort()
      pointerSession.current = null
      finish(start.nativeEvent, false)
    }, options)
  }

  function chooseNode(node: WorkflowCanvasNode, toggle = false) {
    setSelectedEdge(null)
    if (toggle) {
      const next = selected.includes(node.id) ? selected.filter((id) => id !== node.id) : [...selected, node.id]
      applySelection(next)
    } else {
      setMultiSelection([])
      onSelect(node.id)
    }
  }

  function openContextMenu(anchor: Point, position: Point, element: Element | null) {
    const backdrop = stage.current
    if (!backdrop) return
    const origin = element?.closest<HTMLElement>('.workflow-node')
    const node = nodes.find((item) => item.id === origin?.dataset.nodeId)
    setArmed(null)
    setSelectedEdge(null)
    if (node && origin) {
      if (!selected.includes(node.id)) chooseNode(node)
      setContextMenu({ kind: 'node', anchor, origin, id: node.id })
    } else {
      setMultiSelection([])
      onSelect(null)
      setContextMenu({ kind: 'pane', anchor, origin: backdrop, position })
    }
  }

  function showContextMenu(event: MouseEvent<HTMLDivElement>) {
    const target = event.target instanceof Element ? event.target : null
    const position = worldAt(event)
    const hit = position && usesGpu && !target?.closest('.workflow-node, .workflow-edge__hit')
      ? canvas.current?.getElementAt(position) ?? target : target
    if (hit?.closest('input, textarea, [contenteditable]:not([contenteditable="false"])')) return
    event.preventDefault()
    if (!position || pointerSession.current || hit?.closest('.workflow-edge__hit')) return
    openContextMenu({ x: event.clientX, y: event.clientY }, position, hit)
  }

  function contextMenuWithKeys(event: KeyboardEvent<HTMLDivElement>) {
    const target = event.target
    if (!(target instanceof HTMLElement) || (target !== event.currentTarget && !target.matches('.workflow-node'))) return
    if (event.key !== 'ContextMenu' && !(event.shiftKey && event.key === 'F10')) return
    const rect = target.getBoundingClientRect()
    const x = rect.left + rect.width / 2
    const y = rect.top + Math.min(rect.height / 2, target === event.currentTarget ? rect.height / 2 : 24)
    const position = worldAt({ clientX: x, clientY: y })
    if (!position) return
    event.preventDefault()
    openContextMenu({ x, y }, position, target)
  }

  function closeContextMenu(restoreFocus: boolean, fallback = false) {
    if (restoreFocus) {
      const origin = contextMenu?.origin
      const focus = !fallback && origin?.isConnected ? origin : stage.current
      focus?.focus({ preventScroll: true })
    }
    setContextMenu(null)
  }

  function startNode(event: PointerEvent<HTMLDivElement>, node: WorkflowCanvasNode) {
    if (event.button !== 0 || !event.isPrimary) return
    const target = event.target as Element
    if (target.closest('.workflow-port')) return
    const toggleKey = event.shiftKey || event.ctrlKey || event.metaKey
    if (toggleKey && !target.closest('button, input, textarea, select, [contenteditable]')) {
      event.preventDefault()
      chooseNode(node, true)
      event.currentTarget.focus({ preventScroll: true })
      return
    }
    const alreadyMultiSelected = selected.length >= 2 && selected.includes(node.id)
    if (!alreadyMultiSelected) chooseNode(node)
    const control = target.closest('button, input, select, textarea, a, label, [contenteditable], [data-workflow-interactive]')
    if (control && !target.closest('[data-workflow-drag-handle]')) return
    event.preventDefault()
    event.currentTarget.focus({ preventScroll: true })

    // Determine all nodes to drag together (multi-selection or single node + expanded group members)
    const dragBaseIds = alreadyMultiSelected ? selected : [node.id]
    const dragIdSet = new Set<string>()
    for (const id of dragBaseIds) {
      const item = displayedNodes.find((n) => n.id === id)
      if (!item || item.positionLocked) continue
      dragIdSet.add(item.id)
      if (item.kind === 'group') {
        for (const member of displayedNodes) {
          if (member.groupId === item.id && !member.positionLocked) dragIdSet.add(member.id)
        }
      }
    }
    if (!dragIdSet.size) return

    const start = worldAt(event)
    if (!start) return
    const origins = new Map<string, Point>()
    for (const id of dragIdSet) {
      const item = displayedNodes.find((n) => n.id === id)
      if (item) origins.set(id, { x: item.x, y: item.y })
    }
    const computePositions = (point: Point) => {
      const dx = point.x - start.x
      const dy = point.y - start.y
      const next = new Map<string, Point>()
      for (const [id, originPos] of origins) {
        next.set(id, { x: originPos.x + dx, y: originPos.y + dy })
      }
      return next
    }
    trackPointer(event, (move) => {
      const point = worldAt(move)
      if (point) setMoving(computePositions(point))
    }, (end, moved) => {
      if (moved) {
        const point = worldAt(end)
        if (point) commitMovePositions(computePositions(point))
      } else if (alreadyMultiSelected) {
        // Clicking without dragging on a node inside a multi-selection collapses selection to that node
        chooseNode(node)
      }
      setMoving(null)
    })
  }

  function moveNodeWithKeys(event: KeyboardEvent<HTMLDivElement>, node: WorkflowCanvasNode) {
    if (event.target !== event.currentTarget) return
    const direction = arrowDirection(event.key)
    if (direction) {
      event.preventDefault()
      const distance = event.shiftKey ? 36 : 12
      const targets = selected.includes(node.id) ? selected : [node.id]
      if (!selected.includes(node.id)) chooseNode(node)
      const positions = new Map<string, Point>()
      for (const id of targets) {
        const item = displayedNodes.find((n) => n.id === id)
        if (!item || item.positionLocked) continue
        positions.set(id, { x: item.x + direction.x * distance, y: item.y + direction.y * distance })
      }
      commitMovePositions(positions)
    } else if (event.key === 'Enter') {
      event.preventDefault()
      chooseNode(node, event.shiftKey)
    }
  }

  function join(first: PortPosition, second: PortPosition) {
    if (first.direction === second.direction) return false
    const [source, target] = first.direction === 'output' ? [first.endpoint, second.endpoint] : [second.endpoint, first.endpoint]
    onConnect(source, target)
    setArmed(null)
    return true
  }

  function pressPort(port: PortPosition, detail: number) {
    if (detail > 0 && suppressPortClick.current) {
      suppressPortClick.current = false
      return
    }
    if (origin && join(origin, port)) return
    setSelectedEdge(null)
    setArmed(origin?.direction === port.direction && sameEndpoint(origin.endpoint, port.endpoint) ? null : port)
  }

  function startPort(event: PointerEvent<HTMLButtonElement>, port: PortPosition) {
    if (event.button !== 0 || !event.isPrimary) return
    suppressPortClick.current = false
    event.stopPropagation()
    trackPointer(event, (move) => {
      const point = worldAt(move)
      if (point) setWire({ endpoint: port.endpoint, direction: port.direction, point })
    }, (end, moved) => {
      setWire(null)
      if (!moved) return
      suppressPortClick.current = true
      setArmed(null)
      const point = worldAt(end)
      if (!point) return
      let nearest: PortPosition | undefined
      let distance = Math.max(PORT_SIZE / 2, 14 / (canvas.current?.getCamera().zoom ?? 1))
      for (const candidate of ports) {
        if (port.direction === candidate.direction) continue
        const delta = Math.hypot(candidate.point.x - point.x, candidate.point.y - point.y)
        if (delta < distance) {
          nearest = candidate
          distance = delta
        }
      }
      if (nearest) join(port, nearest)
    })
  }

  function chooseEdge(id: string) {
    setSelectedEdge(id)
    setArmed(null)
    setMultiSelection([])
    onSelect(null)
  }

  function removeEdge(id: string) {
    onRemoveEdge(id)
    setSelectedEdge(null)
  }

  function zoom(value: number, kind: 'relative' | 'absolute' = 'relative') {
    const instance = canvas.current
    if (instance?.surface.isConnected) {
      const current = instance.getCamera()
      const factor = kind === 'absolute' ? value / current.zoom : value
      instance.setCamera(zoomAt(current, size.width / 2, size.height / 2, factor))
    }
  }

  function panTo(center: Point) {
    const instance = canvas.current
    if (!instance?.surface.isConnected) return
    const { zoom } = instance.getCamera()
    instance.setCamera({ x: center.x - size.width / (2 * zoom), y: center.y - size.height / (2 * zoom), zoom })
  }

  function mapLocation(event: PointerEvent<SVGSVGElement>, frame: MapFrame) {
    const { left, top, width, height } = event.currentTarget.getBoundingClientRect()
    return {
      x: frame.x + (event.clientX - left) * MAP_WIDTH / width / frame.scale,
      y: frame.y + (event.clientY - top) * MAP_HEIGHT / height / frame.scale,
    }
  }

  function startMinimap(event: PointerEvent<SVGSVGElement>) {
    if (event.button !== 0 || !event.isPrimary) return
    const point = mapLocation(event, mapFrame)
    const inside = point.x >= view.x && point.x <= view.x + view.width && point.y >= view.y && point.y <= view.y + view.height
    const offset = inside ? { x: point.x - view.x - view.width / 2, y: point.y - view.y - view.height / 2 } : { x: 0, y: 0 }
    minimapDrag.current = { pointerId: event.pointerId, frame: mapFrame, offset, moved: !inside }
    setFrozenMap(mapFrame)
    event.currentTarget.setPointerCapture(event.pointerId)
    event.currentTarget.focus({ preventScroll: true })
    if (!inside) panTo(point)
  }

  function moveMinimap(event: PointerEvent<SVGSVGElement>) {
    const drag = minimapDrag.current
    if (!drag || drag.pointerId !== event.pointerId) return
    drag.moved = true
    const point = mapLocation(event, drag.frame)
    panTo({ x: point.x - drag.offset.x, y: point.y - drag.offset.y })
  }

  function endMinimap(event: PointerEvent<SVGSVGElement>) {
    const drag = minimapDrag.current
    if (!drag || drag.pointerId !== event.pointerId) return
    if (!drag.moved && event.type === 'pointerup') panTo(mapLocation(event, drag.frame))
    minimapDrag.current = null
    setFrozenMap(null)
  }

  const marqueeScreen = marquee ? (() => {
    const box = normalizeRect(marquee.start, marquee.current)
    return {
      left: (box.x - camera.x) * camera.zoom,
      top: (box.y - camera.y) * camera.zoom,
      width: box.width * camera.zoom,
      height: box.height * camera.zoom,
    }
  })() : null

  return (
    <section className="workflow-canvas" aria-label="工作流画布" onKeyDown={(event) => {
      const inEditable = event.target instanceof Element
        && Boolean(event.target.closest('input, textarea, select, [contenteditable]:not([contenteditable="false"])'))
      if (event.key === 'Escape') {
        if (armed || selectedEdge || selected.length > 0) {
          setArmed(null)
          setSelectedEdge(null)
          setMultiSelection([])
          onSelect(null)
        }
        return
      }
      if (inEditable) return
      const mod = event.ctrlKey || event.metaKey
      if (mod && event.key.toLowerCase() === 'a') {
        event.preventDefault()
        selectAllNodes()
        return
      }
      if (mod && event.key.toLowerCase() === 'g') {
        event.preventDefault()
        toggleGroupOnSelection()
        return
      }
      if ((event.key === 'Delete' || event.key === 'Backspace') && selected.length > 0) {
        event.preventDefault()
        deleteSelectedNodes()
      }
    }}>
      <div className={`workflow-canvas__stage${panning ? ' is-panning' : handMode ? ' is-hand-mode' : ''}`}
        data-grid={display.showGrid && !usesGpu}
        ref={stage} tabIndex={0} onContextMenu={showContextMenu} onKeyDown={contextMenuWithKeys}
        onPointerDownCapture={startHandPan} onClickCapture={(event) => {
          if (event.detail === 0 || !suppressCanvasClick.current || !event.currentTarget.contains(event.target as Node)) return
          suppressCanvasClick.current = false
          event.preventDefault()
          event.stopPropagation()
        }} onClick={(event) => {
        if (!(event.target as Element).closest('.workflow-node, .workflow-edge__hit')) {
          setArmed(null)
          setSelectedEdge(null)
          setMultiSelection([])
          onSelect(null)
        }
      }}>
        <GpuCanvas className="workflow-canvas__host" mode="auto" background="transparent" atlasSize={2048}
          atlasLayers={3} onCameraChange={handleCamera} onReady={handleReady}>
          {displayedNodes.map((node, index) => (
            <CanvasNode key={node.id} x={node.x} y={node.y} width={node.width} height={node.height}>
              <div className={`ui-card workflow-node${selected.includes(node.id) ? ' is-selected' : ''}${moving?.has(node.id) ? ' is-moving' : ''}${node.kind === 'group' && node.collapsed === false ? ' is-group-frame' : ''}`}
                data-node-id={node.id} data-kind={node.kind} data-position-locked={node.positionLocked || undefined}
                data-group-expanded={node.kind === 'group' && node.collapsed === false ? 'true' : undefined}
                data-port-list={Math.max(node.inputs?.length ?? 0, node.outputs?.length ?? 0) > 1 || undefined}
                style={{
                  '--workflow-port-rows': Math.max(node.inputs?.length ?? 0, node.outputs?.length ?? 0),
                  ...(node.color ? { '--widget-accent': node.color } : {}),
                } as CSSProperties}
                role="group" tabIndex={0} aria-description={[
                  node.positionLocked && '位置已锁定', selected.includes(node.id) && '已选中', '按 Shift 点击可多选',
                ].filter(Boolean).join('。') || undefined}
                aria-label={node.kind === 'model' ? '模型节点' : node.kind === 'image' ? '图像生成节点' : node.kind === 'video' ? 'H3 视频生成节点' : node.kind === 'preview-image' ? '图片预览节点' : node.kind === 'preview-video' ? '视频预览节点' : node.kind === 'preview-audio' ? '音频预览节点' : '工作流节点'}
                aria-labelledby={['component', 'sampler'].includes(node.kind) ? node.id + '-component-title' : undefined}
                onPointerDown={(event) => startNode(event, node)} onKeyDown={(event) => moveNodeWithKeys(event, node)}>
                <div className="workflow-node__measure" data-measure-id={node.id} ref={bindMeasure(node.id)}>
                  {renderNode(nodes[index])}
                </div>
                {ports.filter((port) => port.endpoint.nodeId === node.id).map((port) => {
                  const portKey = `${port.endpoint.nodeId}:${port.direction}:${port.port.id}`
                  const isConnected = connectedPorts.has(portKey)
                  return <button key={`${port.direction}:${port.port.id}`} type="button"
                    className={`workflow-port${origin && compatible(origin, port) ? ' is-compatible' : ''}${isConnected ? ' is-connected' : ''}`}
                    data-direction={port.direction} data-port-id={port.port.id} data-port-type={port.port.type}
                    data-connected={isConnected || undefined}
                    style={{
                      top: port.point.y - node.y - PORT_SIZE / 2 - 1,
                      '--port-accent': portAccent(port.port.type, node.kind),
                    } as CSSProperties}
                    aria-label={`${port.port.label ?? port.port.id}${port.direction === 'input' ? '输入' : '输出'}`}
                    aria-pressed={origin?.direction === port.direction && sameEndpoint(origin.endpoint, port.endpoint)}
                    title={`${port.port.label ?? port.port.id} · ${port.direction === 'input' ? '输入' : '输出'}`}
                    onPointerDown={(event) => startPort(event, port)}
                    onPointerEnter={() => setHoveredPortKey(portKey)}
                    onPointerLeave={() => setHoveredPortKey(null)}
                    onClick={(event) => pressPort(port, event.detail)} />
                })}
              </div>
            </CanvasNode>
          ))}
        </GpuCanvas>

        <svg className="workflow-canvas__wires" width="100%" height="100%" aria-label="工作流连线">
          <defs>
            {edgesVisible && <clipPath id={edgeHitClip}><path d={edgeHitArea(view, ports, solidNodes)} clipRule="evenodd" /></clipPath>}
            {edgesVisible && edges.map((edge, idx) => {
              const source = findPort(edge.source, 'output')
              const target = findPort(edge.target, 'input')
              if (!source || !target) return null
              const srcNode = displayedNodes.find((n) => n.id === edge.source.nodeId)
              const dstNode = displayedNodes.find((n) => n.id === edge.target.nodeId)
              const c1 = portAccent(source.port.type, srcNode?.kind)
              const c2 = dstNode?.kind === 'video' ? '#3b9eff'
                : dstNode?.kind === 'image' ? '#22c58b'
                : dstNode?.kind === 'group' ? '#a855f7'
                : portAccent(target.port.type, dstNode?.kind)
              return <linearGradient key={edge.id} id={`${edgeHitClip}-g-${idx}`} gradientUnits="userSpaceOnUse"
                x1={source.point.x} y1={source.point.y} x2={target.point.x} y2={target.point.y}>
                <stop offset="0%" stopColor={c1} />
                <stop offset="100%" stopColor={c2} />
              </linearGradient>
            })}
            {gridOverlay && (
              <pattern id={gridPattern} width="22" height="22" patternUnits="userSpaceOnUse">
                <circle className="workflow-canvas__grid-dot" cx="11" cy="11" r="1" />
              </pattern>
            )}
            {(gridOverlay || edgesVisible) && (
              <mask id={gridMask} x="0" y="0" width="100%" height="100%" maskUnits="userSpaceOnUse">
                <rect width="100%" height="100%" fill="white" />
                <g transform={worldTransform}>
                  {solidNodes.map(({ id, x, y, width, height }) => <rect key={id} x={x} y={y} width={width} height={height} rx={22} fill="black" />)}
                </g>
              </mask>
            )}
          </defs>
          {/* GPUCanvas 的画布是实色的，因此把点阵和连线画在上方，再用节点区域遮罩挖空，使连线始终位于节点之下。 */}
          {gridOverlay && <rect aria-hidden="true" width="100%" height="100%" fill={`url(#${gridPattern})`} mask={`url(#${gridMask})`} />}
          <g mask={edgesVisible ? `url(#${gridMask})` : undefined}>
            <g transform={worldTransform}>
              {edgesVisible && edges.map((edge, idx) => {
                const source = findPort(edge.source, 'output')
                const target = findPort(edge.target, 'input')
                if (!source || !target) return null
                const path = cable(source.point, target.point, display.edgeMode)
                const grad = `url(#${edgeHitClip}-g-${idx})`
                const semantic = edgeSemantic(source.port.type)
                return <g key={edge.id} className={`workflow-edge workflow-edge--${semantic}${selectedEdge === edge.id ? ' is-selected' : ''}`}>
                  <path className="workflow-edge__glow" d={path} stroke={grad} vectorEffect="non-scaling-stroke" />
                  <path className="workflow-edge__line" d={path} stroke={grad} vectorEffect="non-scaling-stroke" />
                  <path className="workflow-edge__pulse" d={path} stroke={grad} vectorEffect="non-scaling-stroke" />
                  <path className="workflow-edge__hit" d={path} vectorEffect="non-scaling-stroke" role="button" tabIndex={0}
                    clipPath={`url(#${edgeHitClip})`}
                    aria-label={`${source.port.label ?? source.port.id}输出到${target.port.label ?? target.port.id}输入的连线`}
                    aria-pressed={selectedEdge === edge.id}
                    onClick={(event) => { event.currentTarget.focus(); chooseEdge(edge.id) }}
                    onKeyDown={(event) => {
                      if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); chooseEdge(edge.id) }
                      if (event.key === 'Delete' || event.key === 'Backspace') { event.preventDefault(); removeEdge(edge.id) }
                    }} />
                </g>
              })}
            </g>
          </g>
          {wire && origin && <g transform={worldTransform}>
            <path className="workflow-edge__preview" vectorEffect="non-scaling-stroke"
              style={{ stroke: portAccent(origin.port.type) }}
              d={origin.direction === 'output' ? cable(origin.point, wire.point) : cable(wire.point, origin.point)} />
          </g>}
        </svg>

        <div className="workflow-canvas__port-labels" aria-hidden="true">
          <div className="workflow-canvas__port-labels-world" style={{
            transform: `translate(${-camera.x * camera.zoom}px, ${-camera.y * camera.zoom}px) scale(${camera.zoom})`,
          }}>
            {ports.map((port) => {
              const host = displayedNodes.find((n) => n.id === port.endpoint.nodeId)
              if (!host) return null
              const portKey = `${port.endpoint.nodeId}:${port.direction}:${port.port.id}`
              const isMulti = Math.max(host.inputs?.length ?? 0, host.outputs?.length ?? 0) > 1
              const isCompat = Boolean(origin && compatible(origin, port))
              const isHover = hoveredPortKey === portKey
              if (!isMulti && !isCompat && !isHover) return null
              const accent = portAccent(port.port.type, host.kind)
              const x = port.direction === 'input' ? port.point.x - 15 : port.point.x + 15
              return (
                <span
                  key={portKey}
                  className={`workflow-port__label workflow-port__label--external${isCompat ? ' is-compatible' : ''}`}
                  data-direction={port.direction}
                  style={{
                    left: x,
                    top: port.point.y,
                    '--port-accent': accent,
                  } as CSSProperties}
                >
                  {port.port.label ?? port.port.id}
                </span>
              )
            })}
          </div>
        </div>
        {marqueeScreen && (
          <div
            className="workflow-canvas__marquee"
            aria-hidden="true"
            style={{
              left: marqueeScreen.left,
              top: marqueeScreen.top,
              width: marqueeScreen.width,
              height: marqueeScreen.height,
            }}
          />
        )}
      </div>

      <WorkflowMultiSelectToolbar
        nodes={displayedNodes}
        selectedIds={selected}
        camera={camera}
        stageSize={size}
        isGrouped={selectionHasGroup}
        canDelete={canDeleteSelected}
        worldAt={worldAt}
        onAlign={alignSelected}
        onDistribute={distributeSelected}
        onApplyPositions={commitMovePositions}
        onArrange={() => arrangeNodes(selected)}
        onToggleGroup={toggleGroupOnSelection}
        onCopy={copySelectedNodes}
        onDelete={deleteSelectedNodes}
      />

      {library && <WorkflowLibrary actions={{ ...library, onAddPreset: (point) => {
        fitInsertedGraph.current = true
        library.onAddPreset(point)
        setLibraryOpen(false)
      } }} selected={selected} open={libraryOpen} setOpen={setLibraryOpen}
        center={{ x: view.x + view.width / 2, y: view.y + view.height / 2 }} dropAt={worldAt} />}
      {contextMenu && (contextMenu.kind === 'pane' || contextNode) &&
        <WorkflowContextMenu {...contextMenu.anchor} label={contextNode ? (selected.length >= 2 ? '多选操作' : '节点操作') : '添加节点'} onDismiss={closeContextMenu}>
          {contextMenu.kind === 'pane' ? <>
            <WorkflowNodeOptions onSelect={(kind) => {
              closeContextMenu(true)
              onAddNode(kind, contextMenu.position)
            }} />
            <div className="ui-menu__sep" aria-hidden="true" />
            <button type="button" className="ui-menu__item" disabled={solidNodes.length < 2} onClick={() => {
              closeContextMenu(true)
              arrangeNodes()
            }}><LayoutGrid size={16} aria-hidden="true" />整理画布节点</button>
            <button type="button" className="ui-menu__item" disabled={solidNodes.length === 0} onClick={() => {
              closeContextMenu(true)
              selectAllNodes()
            }}><Group size={16} aria-hidden="true" />全选节点</button>
            {library && <button type="button" className="ui-menu__item" onClick={() => {
              closeContextMenu(true)
              setLibraryOpen(true)
            }}><Plus size={16} aria-hidden="true" />打开节点库</button>}
          </> : contextNode && selected.length >= 2 && selected.includes(contextNode.id) ? <>
            <button type="button" className="ui-menu__item" onClick={() => {
              closeContextMenu(true)
              toggleGroupOnSelection()
            }}>
              {selectionHasGroup
                ? <><Ungroup size={16} aria-hidden="true" />取消分组</>
                : <><Group size={16} aria-hidden="true" />创建分组</>}
            </button>
            <button type="button" className="ui-menu__item" onClick={() => {
              closeContextMenu(true)
              arrangeNodes(selected)
            }}><LayoutGrid size={16} aria-hidden="true" />一键整理选中节点</button>
            <button type="button" className="ui-menu__item" onClick={() => {
              closeContextMenu(true)
              copySelectedNodes()
            }}><Copy size={16} aria-hidden="true" />复制选中节点 ({selected.length})</button>
            <div className="ui-menu__sep" aria-hidden="true" />
            <button type="button" className="ui-menu__item is-danger" disabled={!canDeleteSelected}
              title={canDeleteSelected ? undefined : '选中节点正在提交或生成'} onClick={() => {
                closeContextMenu(true, true)
                deleteSelectedNodes()
              }}><Trash2 size={16} aria-hidden="true" />删除选中节点 ({selected.length})</button>
          </> : contextNode && <>
            {(contextNode.kind === 'group' || contextNode.groupId) && onUngroupSelected && (
              <button type="button" className="ui-menu__item" onClick={() => {
                closeContextMenu(true)
                onUngroupSelected([contextNode.id])
              }}><Ungroup size={16} aria-hidden="true" />取消分组</button>
            )}
            <button type="button" className="ui-menu__item" onClick={() => {
              closeContextMenu(true)
              onCopyNode(contextNode)
            }}><Copy size={16} aria-hidden="true" />复制节点</button>
            <button type="button" className="ui-menu__item" onClick={() => {
              closeContextMenu(true)
              onTogglePositionLock(contextNode.id)
            }}>{contextNode.positionLocked ? <><LockOpen size={16} aria-hidden="true" />解锁位置</>
              : <><Lock size={16} aria-hidden="true" />锁定位置</>}</button>
            <div className="ui-menu__sep" aria-hidden="true" />
            <button type="button" className="ui-menu__item is-danger" disabled={!canDeleteNode(contextNode)}
              title={canDeleteNode(contextNode) ? undefined : '节点正在提交或生成'} onClick={() => {
                closeContextMenu(true, true)
                onDeleteNode(contextNode)
              }}><Trash2 size={16} aria-hidden="true" />删除节点</button>
          </>}
        </WorkflowContextMenu>}

      {nodes.length === 0 && <div className="workflow-canvas__empty ui-text-muted">{empty ?? '添加节点以开始编排'}</div>}
      {selectedConnection && <button className="ui-btn ui-btn--secondary ui-btn--sm workflow-canvas__remove"
        type="button" aria-label="删除连线" onClick={() => removeEdge(selectedConnection.id)}><Trash2 size={13} aria-hidden="true" />删除连线</button>}

      <div className="workflow-canvas__navigation">
        <svg ref={minimap} className="workflow-canvas__minimap glass-bevel glass-bevel--floating" viewBox={`0 0 ${MAP_WIDTH} ${MAP_HEIGHT}`}
          role="group" aria-label="小地图" tabIndex={0}
          onPointerDown={startMinimap} onPointerMove={moveMinimap} onPointerUp={endMinimap}
          onPointerCancel={endMinimap} onLostPointerCapture={endMinimap}
          onKeyDown={(event) => {
            const direction = arrowDirection(event.key)
            if (direction) {
              event.preventDefault()
              panTo({ x: view.x + view.width * (0.5 + direction.x / 5), y: view.y + view.height * (0.5 + direction.y / 5) })
            }
          }}>
          <defs>
            <mask id={minimapMask} maskUnits="userSpaceOnUse" x={0} y={0} width={MAP_WIDTH} height={MAP_HEIGHT}>
              <rect width={MAP_WIDTH} height={MAP_HEIGHT} fill="white" />
              <rect {...mapView} rx={6} fill="black" />
            </mask>
          </defs>
          {displayedNodes.map((node) => <rect key={node.id} {...inMap(node, mapFrame)} rx={3} data-kind={node.kind} />)}
          <rect className="workflow-canvas__minimap-mask" width={MAP_WIDTH} height={MAP_HEIGHT} mask={`url(#${minimapMask})`} />
          <rect className="workflow-canvas__minimap-view" {...mapView} rx={6} vectorEffect="non-scaling-stroke" />
        </svg>
        <div className="workflow-canvas__zoom ui-pad-sm glass-bevel glass-bevel--floating" role="group" aria-label="画布显示和缩放">
          <button type="button" className="workflow-canvas__display-button ui-icon-btn ui-icon-btn--sm ui-icon-btn--ghost"
            aria-label={gridAction} aria-pressed={display.showGrid} title={gridAction}
            onClick={() => setDisplay((current) => ({ ...current, showGrid: !current.showGrid }))}>
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3"
              strokeLinecap="round" aria-hidden="true">
              <path d="M5 5h.01m7 0h.01m7 0h.01M5 12h.01m7 0h.01m7 0h.01M5 19h.01m7 0h.01m7 0h.01" />
            </svg>
          </button>
          <button type="button" className="workflow-canvas__display-button ui-icon-btn ui-icon-btn--sm ui-icon-btn--ghost"
            aria-label={edgeControl.action} title={`连线类型：${edgeControl.label} → ${edgeControl.action}`}
            onClick={() => {
              if (edgeControl.next === 'hidden') setSelectedEdge(null)
              setDisplay((current) => ({ ...current, edgeMode: edgeControl.next }))
            }}>
            {display.edgeMode === 'hidden' ? <EyeOff size={14} aria-hidden="true" /> :
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"
                strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d={display.edgeMode === 'orthogonal' ? 'M4 18h8V6h8' : 'M4 20Q12 8 20 4'} />
              </svg>}
          </button>
          <span className="workflow-canvas__tools-divider ui-divider" aria-hidden="true" />
          <button type="button" className="ui-icon-btn ui-icon-btn--sm ui-icon-btn--ghost"
            aria-label="一键整理节点" title="一键整理画布节点" disabled={solidNodes.length < 2}
            onClick={() => arrangeNodes()}><LayoutGrid size={14} aria-hidden="true" /></button>
          <button type="button" className="ui-icon-btn ui-icon-btn--sm ui-icon-btn--ghost" aria-label="适配工作流" title="适配工作流"
            onClick={() => { if (canvas.current?.surface.isConnected) fit(canvas.current) }}><Scan size={14} aria-hidden="true" /></button>
          <button type="button" className="ui-icon-btn ui-icon-btn--sm ui-icon-btn--ghost" aria-label="缩小画布"
            onClick={() => zoom(1 / 1.2)}><Minus size={14} aria-hidden="true" /></button>
          <div className="workflow-canvas__zoom-level">
            <WorkspaceSelect label="画布缩放比例" value={`${zoomPercent}%`} placement="top" compact
              options={zoomLevels.map((level) => ({ value: `${level}%`, label: `${level}%` }))}
              onChange={(value) => zoom(Number.parseInt(value, 10) / 100, 'absolute')} />
          </div>
          <button type="button" className="ui-icon-btn ui-icon-btn--sm ui-icon-btn--ghost" aria-label="放大画布"
            onClick={() => zoom(1.2)}><Plus size={14} aria-hidden="true" /></button>
        </div>
      </div>
    </section>
  )
}

function arrowDirection(key: string): Point | undefined {
  if (key === 'ArrowLeft') return { x: -1, y: 0 }
  if (key === 'ArrowRight') return { x: 1, y: 0 }
  if (key === 'ArrowUp') return { x: 0, y: -1 }
  if (key === 'ArrowDown') return { x: 0, y: 1 }
}
