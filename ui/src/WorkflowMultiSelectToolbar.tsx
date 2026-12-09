import {
  AlignCenterHorizontal,
  AlignCenterVertical,
  AlignEndHorizontal,
  AlignEndVertical,
  AlignHorizontalSpaceAround,
  AlignStartHorizontal,
  AlignStartVertical,
  AlignVerticalSpaceAround,
  Copy,
  Group,
  LayoutGrid,
  Trash2,
  Ungroup,
} from 'lucide-react'
import { useCallback, useEffect, useMemo, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react'
import {
  getDistributionItems,
  getItemGap,
  prepareDistributionLayout,
  type AlignMode,
  type DistributeAxis,
  type LayoutNode,
  type Point,
} from './workflowLayout'

type AlignAction = {
  key: AlignMode
  label: string
  Icon: typeof AlignStartVertical
}

const ALIGN_ACTIONS: readonly AlignAction[] = [
  { key: 'left', label: '左对齐', Icon: AlignStartVertical },
  { key: 'center', label: '水平居中', Icon: AlignCenterVertical },
  { key: 'right', label: '右对齐', Icon: AlignEndVertical },
  { key: 'top', label: '顶对齐', Icon: AlignStartHorizontal },
  { key: 'middle', label: '垂直居中', Icon: AlignCenterHorizontal },
  { key: 'bottom', label: '底对齐', Icon: AlignEndHorizontal },
]

const DISTRIBUTE_ACTIONS: readonly { key: DistributeAxis; label: string; Icon: typeof AlignHorizontalSpaceAround }[] = [
  { key: 'horizontal', label: '横向平均分布', Icon: AlignHorizontalSpaceAround },
  { key: 'vertical', label: '纵向平均分布', Icon: AlignVerticalSpaceAround },
]

type DistributionMode = {
  axis: DistributeAxis
  selectionKey: string
}

function getSelectionKey(ids: readonly string[]): string {
  return [...ids].sort().join('\0')
}

export type MultiSelectToolbarProps<T extends LayoutNode> = {
  nodes: readonly T[]
  selectedIds: readonly string[]
  camera: { x: number; y: number; zoom: number }
  stageSize: { width: number; height: number }
  isGrouped: boolean
  canDelete: boolean
  worldAt: (event: { clientX: number; clientY: number }) => Point | undefined
  onAlign: (mode: AlignMode) => void
  onDistribute: (axis: DistributeAxis) => void
  onApplyPositions: (positions: ReadonlyMap<string, Point>) => void
  onArrange: () => void
  onToggleGroup: () => void
  onCopy: () => void
  onDelete: () => void
}

export function WorkflowMultiSelectToolbar<T extends LayoutNode>({
  nodes,
  selectedIds,
  camera,
  stageSize,
  isGrouped,
  canDelete,
  worldAt,
  onAlign,
  onDistribute,
  onApplyPositions,
  onArrange,
  onToggleGroup,
  onCopy,
  onDelete,
}: MultiSelectToolbarProps<T>) {
  const [distributionMode, setDistributionMode] = useState<DistributionMode | null>(null)
  const dragCleanupRef = useRef<(() => void) | null>(null)

  const selectionKey = useMemo(() => getSelectionKey(selectedIds), [selectedIds])
  const distributionAxis = distributionMode?.selectionKey === selectionKey ? distributionMode.axis : null

  useEffect(() => () => {
    dragCleanupRef.current?.()
    dragCleanupRef.current = null
  }, [selectionKey, distributionAxis])

  const selectedNodes = useMemo(() => {
    if (selectedIds.length < 2) return []
    const set = new Set(selectedIds)
    return nodes.filter((node) => set.has(node.id))
  }, [nodes, selectedIds])

  const toolbarPos = useMemo(() => {
    if (selectedNodes.length < 2) return null
    const minX = Math.min(...selectedNodes.map((n) => n.x))
    const maxX = Math.max(...selectedNodes.map((n) => n.x + n.width))
    const minY = Math.min(...selectedNodes.map((n) => n.y))
    const screenX = ((minX + maxX) / 2 - camera.x) * camera.zoom
    const screenY = (minY - camera.y) * camera.zoom - 16
    return {
      x: Math.max(180, Math.min(stageSize.width - 180, screenX)),
      y: Math.max(54, Math.min(stageSize.height - 64, screenY)),
    }
  }, [selectedNodes, camera, stageSize])

  const movableCount = useMemo(
    () => selectedNodes.filter((n) => !(n.kind === 'group' && n.collapsed === false)).length,
    [selectedNodes],
  )

  const gapHandles = useMemo(() => {
    if (!distributionAxis) return []
    const items = getDistributionItems(nodes, selectedIds, distributionAxis)
    return items.slice(0, -1).map((item, gapIndex) => {
      const next = items[gapIndex + 1]
      const crossCenter = (Math.max(item.crossStart, next.crossStart) + Math.min(item.crossEnd, next.crossEnd)) / 2
      const world = distributionAxis === 'horizontal'
        ? { x: (item.end + next.start) / 2, y: crossCenter }
        : { x: crossCenter, y: (item.end + next.start) / 2 }
      return {
        gapIndex,
        screenX: (world.x - camera.x) * camera.zoom,
        screenY: (world.y - camera.y) * camera.zoom,
      }
    })
  }, [distributionAxis, nodes, selectedIds, camera])

  const startGapDrag = useCallback((gapIndex: number, event: ReactPointerEvent<HTMLButtonElement>) => {
    if (!distributionAxis || event.button !== 0 || !event.isPrimary) return
    const items = getDistributionItems(nodes, selectedIds, distributionAxis)
    const before = items[gapIndex]
    const after = items[gapIndex + 1]
    const startWorld = worldAt(event)
    if (!before || !after || !startWorld) return

    event.preventDefault()
    event.stopPropagation()

    const layout = prepareDistributionLayout(items, distributionAxis)
    const startGap = Math.max(0, getItemGap(before, after))
    const adjacentOnly = event.shiftKey
    const pointerId = event.pointerId
    const target = event.currentTarget

    const applyAt = (client: { clientX: number; clientY: number }) => {
      const currentWorld = worldAt(client)
      if (!currentWorld) return
      const delta = distributionAxis === 'horizontal'
        ? currentWorld.x - startWorld.x
        : currentWorld.y - startWorld.y
      const gap = Math.max(0, startGap + delta)
      const positions = adjacentOnly ? layout.adjacentGap(gapIndex, gap) : layout.equalGap(gap)
      if (positions.size) onApplyPositions(positions)
    }

    const onMove = (moveEvent: PointerEvent) => {
      if (moveEvent.pointerId !== pointerId) return
      applyAt(moveEvent)
    }
    const cleanup = () => {
      window.removeEventListener('pointermove', onMove)
      window.removeEventListener('pointerup', onEnd)
      window.removeEventListener('pointercancel', onEnd)
      window.removeEventListener('blur', cleanup)
      if (target.hasPointerCapture(pointerId)) target.releasePointerCapture(pointerId)
      document.body.style.cursor = ''
      document.body.style.userSelect = ''
      dragCleanupRef.current = null
    }
    const onEnd = (endEvent: PointerEvent) => {
      if (endEvent.pointerId !== pointerId) return
      if (endEvent.type === 'pointerup') applyAt(endEvent)
      cleanup()
    }

    dragCleanupRef.current?.()
    dragCleanupRef.current = cleanup
    document.body.style.cursor = distributionAxis === 'horizontal' ? 'ew-resize' : 'ns-resize'
    document.body.style.userSelect = 'none'
    target.setPointerCapture(pointerId)
    window.addEventListener('pointermove', onMove)
    window.addEventListener('pointerup', onEnd)
    window.addEventListener('pointercancel', onEnd)
    window.addEventListener('blur', cleanup)
  }, [distributionAxis, nodes, selectedIds, worldAt, onApplyPositions])

  if (!toolbarPos) return null

  return (
    <>
      {distributionAxis && gapHandles.length > 0 && (
        <div className="workflow-gap-handles" aria-label="间距调整手柄">
          {gapHandles.map(({ gapIndex, screenX, screenY }) => (
            <button
              key={`${distributionAxis}-${gapIndex}`}
              type="button"
              className={`workflow-gap-handle workflow-gap-handle--${distributionAxis}`}
              style={{ left: screenX, top: screenY }}
              title="拖动调整全部间距，按住 Shift 仅调整相邻节点"
              aria-label={`${distributionAxis === 'horizontal' ? '横向' : '纵向'}间距手柄 ${gapIndex + 1}`}
              onPointerDown={(event) => startGapDrag(gapIndex, event)}
            />
          ))}
        </div>
      )}

      <div
        className="workflow-multiselect-bar glass-bevel glass-bevel--floating"
        role="toolbar"
        aria-label={`多选操作（已选 ${selectedNodes.length} 个节点）`}
        style={{ left: toolbarPos.x, top: toolbarPos.y }}
        onPointerDown={(event) => event.stopPropagation()}
        onClick={(event) => event.stopPropagation()}
      >
        <span className="workflow-multiselect-bar__count" aria-live="polite">
          {selectedNodes.length}
        </span>

        <button
          type="button"
          className="ui-icon-btn ui-icon-btn--sm ui-icon-btn--ghost"
          title={isGrouped ? '取消分组 (Ctrl+G)' : '创建分组 (Ctrl+G)'}
          aria-label={isGrouped ? '取消分组' : '创建分组'}
          onClick={() => { setDistributionMode(null); onToggleGroup() }}
        >
          {isGrouped ? <Ungroup size={15} aria-hidden="true" /> : <Group size={15} aria-hidden="true" />}
        </button>

        <button
          type="button"
          className="ui-icon-btn ui-icon-btn--sm ui-icon-btn--ghost"
          title="复制选中节点"
          aria-label="复制选中节点"
          onClick={onCopy}
        >
          <Copy size={14} aria-hidden="true" />
        </button>

        <button
          type="button"
          className="ui-icon-btn ui-icon-btn--sm ui-icon-btn--ghost workflow-multiselect-bar__danger"
          title={canDelete ? '删除选中节点 (Delete)' : '部分节点正在运行，暂不可删除'}
          aria-label="删除选中节点"
          disabled={!canDelete}
          onClick={onDelete}
        >
          <Trash2 size={14} aria-hidden="true" />
        </button>

        <span className="workflow-multiselect-bar__sep ui-divider" aria-hidden="true" />

        {ALIGN_ACTIONS.map(({ key, label, Icon }) => (
          <button
            key={key}
            type="button"
            className="ui-icon-btn ui-icon-btn--sm ui-icon-btn--ghost"
            title={label}
            aria-label={label}
            disabled={movableCount < 2}
            onClick={() => { setDistributionMode(null); onAlign(key) }}
          >
            <Icon size={15} aria-hidden="true" />
          </button>
        ))}

        {movableCount >= 3 && (
          <>
            <span className="workflow-multiselect-bar__sep ui-divider" aria-hidden="true" />
            {DISTRIBUTE_ACTIONS.map(({ key, label, Icon }) => (
              <button
                key={key}
                type="button"
                className="ui-icon-btn ui-icon-btn--sm ui-icon-btn--ghost"
                title={label}
                aria-label={label}
                aria-pressed={distributionAxis === key}
                onClick={() => {
                  onDistribute(key)
                  setDistributionMode({ axis: key, selectionKey })
                }}
              >
                <Icon size={15} aria-hidden="true" />
              </button>
            ))}
          </>
        )}

        <span className="workflow-multiselect-bar__sep ui-divider" aria-hidden="true" />

        <button
          type="button"
          className="ui-icon-btn ui-icon-btn--sm ui-icon-btn--ghost"
          title="一键整理选中节点"
          aria-label="一键整理选中节点"
          disabled={movableCount < 2}
          onClick={() => { setDistributionMode(null); onArrange() }}
        >
          <LayoutGrid size={15} aria-hidden="true" />
        </button>
      </div>
    </>
  )
}
