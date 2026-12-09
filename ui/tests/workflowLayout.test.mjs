import test from 'node:test'
import assert from 'node:assert/strict'
import * as w from '../src/workflow.ts'
import * as layout from '../src/workflowLayout.ts'

const empty = () => w.loadWorkflow({ version: 2, nodes: [], edges: [] }, null)

test('alignNodePositions aligns all 6 axes and respects positionLocked', () => {
  const nodes = [
    { id: 'a', kind: 'image', x: 100, y: 50, width: 100, height: 80 },
    { id: 'b', kind: 'image', x: 300, y: 150, width: 200, height: 120 },
    { id: 'c', kind: 'image', x: 200, y: 250, width: 100, height: 60, positionLocked: true },
  ]
  const ids = ['a', 'b', 'c']

  const left = layout.alignNodePositions(nodes, ids, 'left')
  assert.equal(left.get('b')?.x, 100)
  assert.equal(left.has('c'), false, 'locked node should not be moved')

  const right = layout.alignNodePositions(nodes, ids, 'right')
  assert.equal(right.get('a')?.x, 400) // maxRight = 500, width = 100 -> x = 400

  const top = layout.alignNodePositions(nodes, ids, 'top')
  assert.equal(top.get('b')?.y, 50)

  const bottom = layout.alignNodePositions(nodes, ids, 'bottom')
  assert.equal(bottom.get('a')?.y, 230) // maxBottom = 310, height = 80 -> y = 230

  const center = layout.alignNodePositions(nodes, ids, 'center')
  // centers: 150, 400, 250 -> avg = 266.67
  assert.equal(center.get('a')?.x, Math.round(266.6667 - 50))

  const middle = layout.alignNodePositions(nodes, ids, 'middle')
  // centers: 90, 210, 280 -> avg = 193.33
  assert.equal(middle.get('a')?.y, Math.round(193.3333 - 40))
})

test('distributeNodePositions spaces nodes with equal edge-to-edge gaps and supports adjacent drag', () => {
  const nodes = [
    { id: 'a', kind: 'image', x: 0, y: 0, width: 100, height: 80 },
    { id: 'b', kind: 'image', x: 110, y: 0, width: 200, height: 80 },
    { id: 'c', kind: 'image', x: 600, y: 0, width: 100, height: 80 },
  ]
  // extent: 0..700 (700), total width = 400, equal gap = (700-400)/2 = 150
  const dist = layout.distributeNodePositions(nodes, ['a', 'b', 'c'], 'horizontal')
  assert.equal(dist.get('a')?.x, 0)
  assert.equal(dist.get('b')?.x, 250) // 0 + 100 + 150
  assert.equal(dist.get('c')?.x, 600) // 250 + 200 + 150

  // Interactive adjacent gap adjustment
  const items = layout.getDistributionItems(nodes, ['a', 'b', 'c'], 'horizontal')
  const prepared = layout.prepareDistributionLayout(items, 'horizontal')
  const adj = prepared.adjacentGap(0, 50) // current gap between a and b is 10, delta = +40 -> -20 / +20
  assert.equal(adj.get('a')?.x, -20)
  assert.equal(adj.get('b')?.x, 130)
  assert.equal(adj.has('c'), false)
})

test('arrangeNodePositions lays out connected DAG left-to-right and unconnected nodes in a grid', () => {
  const n1 = { id: 'n1', kind: 'model', x: 500, y: 400, width: 200, height: 100 }
  const n2 = { id: 'n2', kind: 'image', x: 100, y: 100, width: 300, height: 200 }
  const n3 = { id: 'n3', kind: 'preview-image', x: 200, y: 300, width: 250, height: 180 }
  const edges = [
    { source: { nodeId: 'n1', portId: 'model' }, target: { nodeId: 'n2', portId: 'model' } },
    { source: { nodeId: 'n2', portId: 'image' }, target: { nodeId: 'n3', portId: 'image' } },
  ]
  const arranged = layout.arrangeNodePositions([n1, n2, n3], edges)
  assert.ok(arranged.get('n1').x < arranged.get('n2').x)
  assert.ok(arranged.get('n2').x < arranged.get('n3').x)
  assert.equal(arranged.get('n1').x, 100, 'preserves anchor minX')
  assert.equal(arranged.get('n1').y, 100, 'preserves anchor minY')

  // Unconnected nodes arrange cleanly without overlap
  const grid = layout.arrangeNodePositions([n1, n2, n3], [])
  const boxes = [n1, n2, n3].map((n) => ({ ...n, ...grid.get(n.id) }))
  for (let i = 0; i < boxes.length; i++) {
    for (let j = i + 1; j < boxes.length; j++) {
      assert.equal(layout.rectIntersects(boxes[i], boxes[j]), false, 'arranged grid nodes must not overlap')
    }
  }
})

test('expanded group frames wrap members, support rename, color, batch move, duplicate and ungroup', () => {
  const m = w.makeNode('model', 'm1', { x: 100, y: 120 })
  const img = w.makeNode('image', 'i1', { x: 480, y: 100 })
  let graph = w.connect({ ...empty(), nodes: [m, img] }, { nodeId: 'm1', portId: 'model' }, { nodeId: 'i1', portId: 'model' })

  // Create expanded group with default auto-name & color
  graph = w.groupNodes(graph, ['m1', 'i1'], undefined, { collapsed: false })
  const group = graph.nodes.find((n) => n.kind === 'group')
  assert.ok(group)
  assert.equal(group.name, '分组')
  assert.equal(group.collapsed, false)
  assert.ok(group.color)
  assert.ok(group.x < 100 && group.y < 100, 'expanded group frame wraps members with padding')

  // Expanded group appears BEFORE members in canvasGraph for proper z-order
  const visible = w.canvasGraph(graph)
  assert.equal(visible.nodes[0].id, group.id)

  // Rename & color survive reload
  graph = w.renameGroup(graph, group.id, '核心生图')
  graph = w.setGroupColor(graph, group.id, '#22c58b')
  const reloaded = w.loadWorkflow(JSON.parse(JSON.stringify(graph)), null)
  const reloadedGroup = reloaded.nodes.find((n) => n.kind === 'group')
  assert.equal(reloadedGroup.name, '核心生图')
  assert.equal(reloadedGroup.color, '#22c58b')
  assert.equal(reloadedGroup.collapsed, false)

  // Batch move of group shifts members
  const moved = w.moveNodes(reloaded, new Map([[group.id, { x: reloadedGroup.x + 50, y: reloadedGroup.y + 30 }]]))
  assert.equal(moved.nodes.find((n) => n.id === 'm1').x, 150)
  assert.equal(moved.nodes.find((n) => n.id === 'i1').y, 130)

  // Duplicate multiple nodes preserves internal edges
  const { graph: duped, newIds } = w.duplicateNodes(moved, ['m1', 'i1'])
  assert.equal(newIds.length, 2)
  assert.equal(duped.edges.length, 2, 'duplicated pair preserves internal edge')

  // Ungroup dissolves group and keeps members intact
  const ungrouped = w.ungroupNodes(moved, ['m1'])
  assert.equal(ungrouped.nodes.some((n) => n.kind === 'group'), false)
  assert.equal(ungrouped.nodes.length, 2)
  assert.equal(ungrouped.nodes[0].groupId, undefined)
  assert.equal(ungrouped.edges.length, 1)
})
