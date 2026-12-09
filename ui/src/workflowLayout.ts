export type Point = { x: number; y: number }
export type Box = Point & { width: number; height: number }

export type AlignMode = 'left' | 'center' | 'right' | 'top' | 'middle' | 'bottom'
export type DistributeAxis = 'horizontal' | 'vertical'

export type LayoutNode = Box & {
  id: string
  kind: string
  positionLocked?: boolean
  groupId?: string
  collapsed?: boolean
}

export type LayoutEdge = {
  source: { nodeId: string; portId: string }
  target: { nodeId: string; portId: string }
}

export const GROUP_PAD_X = 28
export const GROUP_HEADER_H = 56
export const GROUP_PAD_TOP = 18
export const GROUP_PAD_BOTTOM = 28

export function groupFrameBounds(members: readonly Box[]): Box | null {
  if (!members.length) return null
  const minX = Math.min(...members.map((m) => m.x))
  const minY = Math.min(...members.map((m) => m.y))
  const maxRight = Math.max(...members.map((m) => m.x + m.width))
  const maxBottom = Math.max(...members.map((m) => m.y + m.height))
  return {
    x: minX - GROUP_PAD_X,
    y: minY - GROUP_HEADER_H - GROUP_PAD_TOP,
    width: Math.max(280, maxRight - minX + GROUP_PAD_X * 2),
    height: Math.max(186, maxBottom - minY + GROUP_HEADER_H + GROUP_PAD_TOP + GROUP_PAD_BOTTOM),
  }
}

export function rectIntersects(a: Box, b: Box): boolean {
  return a.x <= b.x + b.width && a.x + a.width >= b.x && a.y <= b.y + b.height && a.y + a.height >= b.y
}

export function normalizeRect(start: Point, end: Point): Box {
  return {
    x: Math.min(start.x, end.x),
    y: Math.min(start.y, end.y),
    width: Math.abs(end.x - start.x),
    height: Math.abs(end.y - start.y),
  }
}

function isExpandedGroup(node: LayoutNode): boolean {
  return node.kind === 'group' && node.collapsed === false
}

function movableSelection<T extends LayoutNode>(nodes: readonly T[], selectedIds: readonly string[]): T[] {
  const idSet = new Set(selectedIds)
  return nodes.filter((node) => idSet.has(node.id) && !isExpandedGroup(node))
}

export function alignNodePositions<T extends LayoutNode>(
  nodes: readonly T[],
  selectedIds: readonly string[],
  mode: AlignMode,
): Map<string, Point> {
  const result = new Map<string, Point>()
  const targets = movableSelection(nodes, selectedIds)
  if (targets.length < 2) return result

  const isX = mode === 'left' || mode === 'center' || mode === 'right'
  const anchor = mode === 'left'
    ? Math.min(...targets.map((n) => n.x))
    : mode === 'center'
      ? targets.reduce((sum, n) => sum + n.x + n.width / 2, 0) / targets.length
      : mode === 'right'
        ? Math.max(...targets.map((n) => n.x + n.width))
        : mode === 'top'
          ? Math.min(...targets.map((n) => n.y))
          : mode === 'middle'
            ? targets.reduce((sum, n) => sum + n.y + n.height / 2, 0) / targets.length
            : Math.max(...targets.map((n) => n.y + n.height))

  for (const node of targets) {
    if (node.positionLocked) continue
    const nextX = isX
      ? (mode === 'left' ? anchor : mode === 'center' ? anchor - node.width / 2 : anchor - node.width)
      : node.x
    const nextY = !isX
      ? (mode === 'top' ? anchor : mode === 'middle' ? anchor - node.height / 2 : anchor - node.height)
      : node.y
    const roundedX = Math.round(nextX)
    const roundedY = Math.round(nextY)
    if (roundedX !== node.x || roundedY !== node.y) {
      result.set(node.id, { x: roundedX, y: roundedY })
    }
  }
  return result
}

export type DistributionItem<T extends LayoutNode = LayoutNode> = {
  node: T
  start: number
  end: number
  size: number
  center: number
  crossStart: number
  crossEnd: number
}

export function getDistributionItems<T extends LayoutNode>(
  nodes: readonly T[],
  selectedIds: readonly string[],
  axis: DistributeAxis,
): DistributionItem<T>[] {
  const isHorizontal = axis === 'horizontal'
  return movableSelection(nodes, selectedIds)
    .map((node) => ({
      node,
      start: isHorizontal ? node.x : node.y,
      end: isHorizontal ? node.x + node.width : node.y + node.height,
      size: isHorizontal ? node.width : node.height,
      center: isHorizontal ? node.x + node.width / 2 : node.y + node.height / 2,
      crossStart: isHorizontal ? node.y : node.x,
      crossEnd: isHorizontal ? node.y + node.height : node.x + node.width,
    }))
    .sort((a, b) => {
      if (isHorizontal) return a.center - b.center || a.crossStart - b.crossStart
      return a.center - b.center || a.crossStart - b.crossStart
    })
}

export function getItemGap(before: DistributionItem, after: DistributionItem): number {
  return after.start - before.end
}

export function prepareDistributionLayout<T extends LayoutNode>(
  items: readonly DistributionItem<T>[],
  axis: DistributeAxis,
) {
  const extentStart = items.length === 0 ? 0 : Math.min(...items.map((item) => item.start))
  const extentEnd = items.length === 0 ? 0 : Math.max(...items.map((item) => item.end))
  const totalSize = items.reduce((sum, item) => sum + item.size, 0)
  const layoutCenter = (extentStart + extentEnd) / 2
  const isHorizontal = axis === 'horizontal'

  return {
    equalGap(requestedGap?: number): Map<string, Point> {
      const positions = new Map<string, Point>()
      if (items.length < 3) return positions
      const gap = Math.max(0, requestedGap ?? (extentEnd - extentStart - totalSize) / (items.length - 1))
      let cursor = layoutCenter - (totalSize + gap * (items.length - 1)) / 2
      for (const item of items) {
        if (!item.node.positionLocked) {
          positions.set(item.node.id, isHorizontal
            ? { x: Math.round(cursor), y: item.node.y }
            : { x: item.node.x, y: Math.round(cursor) })
        }
        cursor += item.size + gap
      }
      return positions
    },
    adjacentGap(gapIndex: number, requestedGap: number): Map<string, Point> {
      const positions = new Map<string, Point>()
      const before = items[gapIndex]
      const after = items[gapIndex + 1]
      if (!before || !after) return positions
      const delta = Math.max(0, requestedGap) - getItemGap(before, after)
      if (!before.node.positionLocked) {
        const nextBefore = Math.round(before.start - delta / 2)
        positions.set(before.node.id, isHorizontal
          ? { x: nextBefore, y: before.node.y }
          : { x: before.node.x, y: nextBefore })
      }
      if (!after.node.positionLocked) {
        const nextAfter = Math.round(after.start + delta / 2)
        positions.set(after.node.id, isHorizontal
          ? { x: nextAfter, y: after.node.y }
          : { x: after.node.x, y: nextAfter })
      }
      return positions
    },
  }
}

export function distributeNodePositions<T extends LayoutNode>(
  nodes: readonly T[],
  selectedIds: readonly string[],
  axis: DistributeAxis,
  requestedGap?: number,
): Map<string, Point> {
  const items = getDistributionItems(nodes, selectedIds, axis)
  return prepareDistributionLayout(items, axis).equalGap(requestedGap)
}

/**
 * 一键整理（DAG 拓扑分层 + 同层对齐 + 无连线节点网格化）
 * - 有连线的节点按上游 → 下游从左到右分层排布，每层内尽量按上游重心排序减少交叉
 * - 独立节点按紧凑网格排在下方/右侧，消除重叠
 * - 保持整体左上角锚点不漂移
 */
export function arrangeNodePositions<T extends LayoutNode>(
  nodes: readonly T[],
  edges: readonly LayoutEdge[],
  targetIds?: readonly string[],
  options: { gapX?: number; gapY?: number } = {},
): Map<string, Point> {
  const result = new Map<string, Point>()
  const gapX = options.gapX ?? 84
  const gapY = options.gapY ?? 36
  const filterSet = targetIds ? new Set(targetIds) : null
  const targets = nodes.filter((node) =>
    (!filterSet || filterSet.has(node.id)) && !isExpandedGroup(node) && !node.positionLocked,
  )
  if (targets.length < 2) return result

  const targetMap = new Map(targets.map((n) => [n.id, n]))
  const anchorX = Math.min(...targets.map((n) => n.x))
  const anchorY = Math.min(...targets.map((n) => n.y))

  // Build adjacency among target nodes only
  const incoming = new Map<string, Set<string>>()
  const outgoing = new Map<string, Set<string>>()
  for (const n of targets) {
    incoming.set(n.id, new Set())
    outgoing.set(n.id, new Set())
  }
  for (const edge of edges) {
    const s = edge.source.nodeId
    const t = edge.target.nodeId
    if (s !== t && targetMap.has(s) && targetMap.has(t)) {
      outgoing.get(s)!.add(t)
      incoming.get(t)!.add(s)
    }
  }

  const hasAnyEdges = targets.some((n) => (incoming.get(n.id)?.size ?? 0) > 0 || (outgoing.get(n.id)?.size ?? 0) > 0)

  if (!hasAnyEdges) {
    // Clean grid layout for unconnected nodes, preserving approximate reading order
    const ordered = [...targets].sort((a, b) => a.y - b.y || a.x - b.x)
    const cols = Math.min(ordered.length, Math.max(2, Math.ceil(Math.sqrt(ordered.length))))
    const colWidths = new Array<number>(cols).fill(0)
    const rowCount = Math.ceil(ordered.length / cols)
    const rowHeights = new Array<number>(rowCount).fill(0)

    ordered.forEach((node, index) => {
      const col = index % cols
      const row = Math.floor(index / cols)
      colWidths[col] = Math.max(colWidths[col], node.width)
      rowHeights[row] = Math.max(rowHeights[row], node.height)
    })

    const colOffsets: number[] = []
    let cx = anchorX
    for (let c = 0; c < cols; c++) {
      colOffsets.push(cx)
      cx += colWidths[c] + gapX
    }
    const rowOffsets: number[] = []
    let cy = anchorY
    for (let r = 0; r < rowCount; r++) {
      rowOffsets.push(cy)
      cy += rowHeights[r] + gapY
    }

    ordered.forEach((node, index) => {
      const col = index % cols
      const row = Math.floor(index / cols)
      result.set(node.id, { x: Math.round(colOffsets[col]), y: Math.round(rowOffsets[row]) })
    })
    return result
  }

  // Kahn's algorithm with longest-path layering (fallback for any cycle)
  const inDegree = new Map<string, number>()
  for (const n of targets) inDegree.set(n.id, incoming.get(n.id)!.size)

  const layer = new Map<string, number>()
  const queue: string[] = []
  for (const n of targets) {
    if (inDegree.get(n.id) === 0) {
      queue.push(n.id)
      layer.set(n.id, 0)
    }
  }
  queue.sort((a, b) => targetMap.get(a)!.y - targetMap.get(b)!.y || targetMap.get(a)!.x - targetMap.get(b)!.x)

  let cursor = 0
  while (cursor < queue.length) {
    const id = queue[cursor++]
    const currentLayer = layer.get(id) ?? 0
    for (const next of outgoing.get(id)!) {
      layer.set(next, Math.max(layer.get(next) ?? 0, currentLayer + 1))
      const nextDeg = (inDegree.get(next) ?? 1) - 1
      inDegree.set(next, nextDeg)
      if (nextDeg === 0) queue.push(next)
    }
  }
  for (const n of targets) {
    if (!layer.has(n.id)) layer.set(n.id, 0)
  }

  // Group into columns by layer
  const columns = new Map<number, T[]>()
  for (const n of targets) {
    const col = layer.get(n.id) ?? 0
    const list = columns.get(col) ?? []
    list.push(n)
    columns.set(col, list)
  }

  const sortedLayers = [...columns.keys()].sort((a, b) => a - b)
  const placedCenterY = new Map<string, number>()
  let colX = anchorX

  for (const colIdx of sortedLayers) {
    const colNodes = columns.get(colIdx)!
    colNodes.sort((a, b) => {
      const aParents = [...(incoming.get(a.id) ?? [])].filter((id) => placedCenterY.has(id))
      const bParents = [...(incoming.get(b.id) ?? [])].filter((id) => placedCenterY.has(id))
      const aScore = aParents.length ? aParents.reduce((s, id) => s + placedCenterY.get(id)!, 0) / aParents.length : a.y
      const bScore = bParents.length ? bParents.reduce((s, id) => s + placedCenterY.get(id)!, 0) / bParents.length : b.y
      return aScore - bScore || a.y - b.y || a.x - b.x
    })

    const colWidth = Math.max(...colNodes.map((n) => n.width))
    let colY = anchorY
    for (const node of colNodes) {
      result.set(node.id, { x: Math.round(colX), y: Math.round(colY) })
      placedCenterY.set(node.id, colY + node.height / 2)
      colY += node.height + gapY
    }
    colX += colWidth + gapX
  }

  return result
}
