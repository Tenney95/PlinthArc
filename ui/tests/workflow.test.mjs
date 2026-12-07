import test from 'node:test'
import assert from 'node:assert/strict'
import * as w from '../src/workflow.ts'

const point = { x: 10, y: 20 }
const endpoint = (node, portId) => ({ nodeId: node.id, portId })
const empty = () => w.loadWorkflow({ version: 1, nodes: [], edges: [] }, null)
const families = ['z-image', 'h3']
const models = () => families.map((family) => ({
  family, components: Object.fromEntries(w.componentRoles(family).map((role, index) => [role, String(index + 1).repeat(64)])),
}))

test('the 12 GB preset streams image weights from disk and legacy CPU residency survives reload', () => {
  const graph = w.addBuiltinGraph(empty(), 'z-image-h3', point, models())
  const image = w.loadWorkflow(JSON.parse(JSON.stringify(graph)), null).nodes.find((n) => n.kind === 'image')
  const video = w.loadWorkflow(JSON.parse(JSON.stringify(graph)), null).nodes.find((n) => n.kind === 'video')
  assert.equal(video.draft.vramBudgetGib, 2)
  assert.equal(w.asVideoDraft().vramBudgetGib, undefined)
  assert.equal(image.draft.weight_storage, 'disk')
  assert.equal(image.draft.offload_to_cpu, false)
  assert.equal(w.asDraft({ offload_to_cpu: true }).offload_to_cpu, true)
  assert.equal(w.asDraft({ offload_to_cpu: true }).weight_storage, undefined)
})

test('legacy canvas preserves model binding, prompt, position, history and locks', () => {
  const graph = w.loadWorkflow(null, { prompt: '旧草稿' })
  const image = graph.nodes.find((node) => node.kind === 'image')
  Object.assign(image, { positionLocked: true, runId: 'receipt-1' })
  const restored = w.loadWorkflow(JSON.parse(JSON.stringify(graph)), null)
  assert.equal(restored.nodes[1].draft.prompt, '旧草稿')
  assert.equal(restored.nodes[1].positionLocked, true)
  assert.equal(restored.nodes[1].runId, 'receipt-1')
  assert.equal(restored.nodes[1].x, image.x)
  assert.equal(restored.edges[0].source.nodeId, 'model-1')
})

test('a legacy image result can feed first_frame without disturbing its model package', () => {
  const graph = w.loadWorkflow(null, null)
  const image = graph.nodes.find((n) => n.kind === 'image')
  const video = w.makeNode('video', 'legacy-video', point)
  const linked = w.connect({ ...graph, nodes: [...graph.nodes, video] }, endpoint(image, 'image'), endpoint(video, 'first_frame'))
  assert.equal(linked.edges.length, 2, 'Image output should bind first_frame without replacing the model wire')
  assert.equal(w.wiringFor(linked, video.id).firstFrame.id, image.id)
  const encoder = w.makeComponent('z-image', 'text_encoder', 'encoder', point)
  const explicit = w.connect({ ...linked, nodes: [...linked.nodes, encoder] }, endpoint(encoder, encoder.role), endpoint(image, encoder.role))
  const destination = explicit.nodes.find((n) => n.id === image.id)
  assert.equal(destination.wiringMode, 'explicit')
  assert.equal(w.sourceNode(explicit, image.id, 'model'), undefined)
  assert.equal(destination.inputs.some((p) => p.id === 'model'), false)
  assert.equal(w.wiringFor(explicit, video.id).firstFrame.id, image.id)
})

test('Z → H3 template binds every real role, preserves edits, and rejects mismatched types', () => {
  const graph = w.addBuiltinGraph(empty(), 'z-image-h3', point, models())
  const image = graph.nodes.find((n) => n.kind === 'image')
  const video = graph.nodes.find((n) => n.kind === 'video')
  assert.equal(video.draft.operation, 'video.image_to_video@1')
  assert.equal(w.wiringFor(graph, video.id).firstFrame.id, image.id)
  assert.equal(w.wiringError(graph, video), null)
  assert.deepEqual(w.wiringFor(graph, image.id).components, models()[0].components)
  assert.deepEqual(w.wiringFor(graph, video.id).components, models()[1].components)
  const encoder = w.sourceNode(graph, image.id, 'text_encoder')
  assert.match(w.connectError(graph, endpoint(encoder, 'text_encoder'), endpoint(video, 'text_encoder')), /类型/)
  assert.equal(w.connect(graph, endpoint(encoder, 'text_encoder'), endpoint(video, 'text_encoder')), graph)
  const sampler = w.sourceNode(graph, image.id, 'sampler')
  sampler.method = 'heun'
  sampler.steps = '6'
  assert.deepEqual(w.wiringFor(w.loadWorkflow(structuredClone(graph), null), image.id).sampler, sampler)
  assert.match(w.wiringError({ ...graph, edges: [] }, video), /连接/)
})

test('replacing a single input preserves sibling inputs and outputs and rejects cycles', () => {
  let graph = w.addBuiltinGraph(empty(), 'h3-12gb', point, models())
  const video = graph.nodes.find((n) => n.kind === 'video')
  const extra = w.makeComponent('h3', 'text_encoder', 'replacement', point, 'e'.repeat(64))
  graph = { ...graph, nodes: [...graph.nodes, extra] }
  const updated = w.connect(graph, endpoint(extra, 'text_encoder'), endpoint(video, 'text_encoder'))
  assert.equal(updated.edges.length, graph.edges.length)
  assert.equal(w.sourceNode(updated, video.id, 'text_encoder').id, extra.id)
  assert.equal(w.wiringError(updated, video), null)
  const feedback = { ...extra, inputs: [{ id: 'feedback', type: 'media:video' }] }
  const loop = { ...updated, nodes: updated.nodes.map((n) => n.id === extra.id ? feedback : n) }
  assert.match(w.connectError(loop, endpoint(video, 'video'), endpoint(feedback, 'feedback')), /环/)
})

test('collapsed group maps public ports to live members, survives reload and instantiates independent copies', () => {
  let graph = w.addBuiltinGraph(empty(), 'z-image-h3', point, models())
  const video = graph.nodes.find((n) => n.kind === 'video')
  const image = graph.nodes.find((n) => n.kind === 'image')
  const h3 = graph.nodes.filter((n) => n.family === 'h3' || n.kind === 'video')
  graph = w.groupNodes(graph, h3.map((n) => n.id), '片段工作流')
  const group = graph.nodes.find((n) => n.kind === 'group')
  let shown = w.canvasGraph(graph)
  const proxy = shown.nodes.find((n) => n.id === group.id)
  assert.ok(proxy.inputs.some((port) => port.type === 'media:image'))
  assert.equal(shown.edges.find((edge) => edge.source.nodeId === image.id).target.nodeId, group.id)
  graph = { ...graph, edges: graph.edges.filter((e) => e.source.nodeId !== image.id) }
  const firstFramePort = proxy.inputs.find((p) => p.type === 'media:image')
  graph = w.connect(graph, endpoint(image, 'image'), endpoint(proxy, firstFramePort.id))
  assert.equal(w.wiringFor(graph, video.id).firstFrame.id, image.id)
  graph = w.saveGroup(graph, group.id)
  graph = w.addSavedGroup(graph, graph.templates[0].id, { x: 600, y: 1000 })
  graph = w.loadWorkflow(JSON.parse(JSON.stringify(graph)), null)
  const groups = graph.nodes.filter((n) => n.kind === 'group')
  assert.equal(groups.length, 2)
  assert.equal(new Set(graph.nodes.map((n) => n.id)).size, graph.nodes.length)
  const [copied] = w.groupTargets(graph, groups[1].id)
  assert.notEqual(copied.id, video.id)
  assert.equal(w.wiringFor(graph, copied.id).firstFrame, undefined)
  assert.equal(w.wiringError(graph, copied), null)
  assert.ok(w.canvasGraph(w.toggleGroup(graph, groups[1].id)).nodes.some((n) => n.id === copied.id))
})

test('two separate outputs can run independently after duplicating a group', () => {
  let graph = w.addBuiltinGraph(empty(), 'h3-12gb', point, models())
  graph = w.addBuiltinGraph(graph, 'z-image', point, models())
  graph = w.groupNodes(graph, graph.nodes.map((n) => n.id), '并行输出')
  const source = graph.nodes.find((n) => n.kind === 'group')
  const receipt = w.groupTargets(graph, source.id)[0]
  receipt.runId = 'receipt'
  assert.deepEqual(w.groupTargets(graph, source.id).map((n) => n.kind).sort(), ['image', 'video'])
  graph = w.duplicateGroup(graph, source.id, { x: 1000, y: 300 })
  const clone = graph.nodes.find((n) => n.kind === 'group' && n !== source)
  const targets = w.groupTargets(graph, clone.id)
  assert.equal(targets.length, 2)
  for (const n of targets) {
    assert.equal(w.wiringError(graph, n), null)
    assert.equal(n.runId, undefined)
    assert.notEqual(n.id, receipt.id)
  }
  assert.ok(!graph.templates?.length)
  const moved = w.moveNode(graph, clone.id, { x: 1001, y: 320 })
  assert.equal(moved.nodes.find((n) => n.id === targets[0].id).y, targets[0].y + 20)
  const cleaned = w.removeNode(moved, clone.id)
  assert.deepEqual(cleaned.nodes, graph.nodes.filter((n) => n.id !== clone.id && n.groupId !== clone.id))
  assert.equal(cleaned.edges.length * 2, graph.edges.length)
})

test('sampler ranges and registration failures surface before submission', () => {
  for (const family of families) {
    const graph = w.addBuiltinGraph(empty(), family === 'h3' ? 'h3-12gb' : 'z-image', point, models())
    const node = graph.nodes.find((n) => n.kind === 'video' || n.kind === 'image')
    const sampler = w.wiringFor(graph, node.id).sampler
    for (const seed of ['-1', '4294967296', '', '1.2', '1e3']) {
      sampler.seed = seed
      assert.match(w.wiringError(graph, node), /种子/)
    }
    sampler.seed = '4294967295'
    for (const steps of ['0', family === 'h3' ? '21' : '51', '', '1.5']) {
      sampler.steps = steps
      assert.match(w.wiringError(graph, node), /步数/)
    }
    sampler.steps = family === 'h3' ? '20' : '50'
    assert.equal(w.wiringError(graph, node), null)
    w.sourceNode(graph, node.id, 'text_encoder').digest = ''
    assert.match(w.wiringError(graph, node), /编码器.*登记权重/)
  }
})
