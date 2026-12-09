import type { WorkflowCanvasEdge, WorkflowCanvasNode, WorkflowEndpoint, WorkflowPort } from './WorkflowCanvas'

export const modelId = 'Tongyi-MAI/Z-Image-Turbo'
export const modelName = 'Z-Image-Turbo'
export const workflowKey = 'plintharc.workflow.v1'
export const initialImageId = 'image-1'

export type Draft = {
  prompt: string
  width: string
  height: string
  steps: string
  seed: string
  offload_to_cpu: boolean
  weight_storage?: 'disk'
  refImages?: string[]
}
export type VideoOperation =
  | 'video.text_to_video@1'
  | 'video.image_to_video@1'
  | 'video.first_last_frame@1'
  | 'video.ref_to_video@1'
export type H3Model = {
  model_digest: string
  model_id: string
  profile_id: string
  operations: VideoOperation[]
  ready: boolean
}
export type H3Request = {
  model_digest: string
  profile_id: string
  operation: VideoOperation
  inputs: {
    first_frame?: string
    last_frame?: string
    ref_images?: string[]
    ref_audios?: string[]
    ref_videos?: string[]
  }
  params: {
    prompt: string; width: number; height: number; frames: number
    fps: { numerator: number; denominator: number }; seed: number; steps: number
  }
}
export type VideoDraft = {
  vramBudgetGib?: 2
  prompt: string
  width: string
  height: string
  frames: string
  steps: string
  seed: string
  operation: VideoOperation
  firstFrame: string
  lastFrame?: string
  refImages?: string[]
  refAudios?: string[]
  refVideos?: string[]
  modelDigest: string
  profileId: string
}
export type WorkflowKind = 'model' | 'image' | 'video' | 'preview-image' | 'preview-video' | 'preview-audio'
export type Position = { x: number; y: number }
export type ComponentFamily = 'z-image' | 'h3'
export type ComponentRole = 'diffusion_model' | 'text_encoder' | 'embeddings_connectors' | 'video_vae' | 'audio_vae' | 'vae'
export type SamplerMethod = 'euler' | 'heun'
export type BuiltinGraphId = 'z-image' | 'h3-12gb' | 'z-image-h3'
export type ComponentCatalog = { family: ComponentFamily; components: Readonly<Record<string, string>> }
export const roleLabels: Record<ComponentRole, string> = {
  diffusion_model: '扩散模型', text_encoder: '文本编码器', embeddings_connectors: '编码器投影（ClipProj）',
  video_vae: '视频 VAE', audio_vae: '音频 VAE', vae: '图像 VAE',
}
const roles: Record<ComponentFamily, readonly ComponentRole[]> = {
  'z-image': ['diffusion_model', 'text_encoder', 'vae'],
  h3: ['diffusion_model', 'text_encoder', 'embeddings_connectors', 'video_vae', 'audio_vae'],
}
export function componentRoles(family: ComponentFamily) { return roles[family] }
type BaseNode = WorkflowCanvasNode & { groupId?: string }
type GenerationNode = BaseNode & { runId?: string; wiringMode?: 'explicit' }
export type ModelChoice = typeof modelId | `plugin:${string}`
export type ModelNode = BaseNode & { kind: 'model'; model: ModelChoice }
export type ImageNode = GenerationNode & { kind: 'image'; draft: Draft }
export type VideoNode = GenerationNode & { kind: 'video'; draft: VideoDraft }
export type ComponentNode = BaseNode & { kind: 'component'; family: ComponentFamily; role: ComponentRole; digest: string }
export type SamplerNode = BaseNode & { kind: 'sampler'; family: ComponentFamily; method: SamplerMethod; steps: string; seed: string }
export const GROUP_COLORS = [
  '#a855f7',
  '#6366f1',
  '#3b9eff',
  '#22c58b',
  '#f59e0b',
  '#f43f5e',
] as const

export type GroupNode = BaseNode & { kind: 'group'; name: string; collapsed: boolean; color?: string }
export type PreviewImageNode = BaseNode & { kind: 'preview-image' }
export type PreviewVideoNode = BaseNode & { kind: 'preview-video' }
export type PreviewAudioNode = BaseNode & { kind: 'preview-audio' }
export type WorkflowNode = ModelNode | ImageNode | VideoNode | ComponentNode | SamplerNode | GroupNode
  | PreviewImageNode | PreviewVideoNode | PreviewAudioNode
export type GroupTemplate = { id: string; name: string; nodes: WorkflowNode[]; edges: WorkflowCanvasEdge[] }
export type Workflow = { version: 1 | 2; nodes: WorkflowNode[]; edges: WorkflowCanvasEdge[]; templates?: GroupTemplate[] }

const modelPort = { id: 'model', type: 'model-package', label: '模型' }
const imageOut = { id: 'image', type: 'media:image', label: '图像' }
const videoOut = { id: 'video', type: 'media:video', label: '视频' }
const audioIn = { id: 'video', type: 'media:video', label: '音视频' }
const firstFramePort = { ...imageOut, id: 'first_frame', label: '首帧' }
const lastFramePort = { ...imageOut, id: 'last_frame', label: '尾帧' }
const refImagePort = { ...imageOut, id: 'ref_image', label: '参考图' }
const refVideoPort = { ...videoOut, id: 'ref_video', label: '参考视频' }
function stagePort(family: ComponentFamily, role: ComponentRole | 'sampler'): WorkflowPort {
  return { id: role, type: `${family}:${role}`, label: role === 'sampler' ? '采样器' : roleLabels[role] }
}
function videoInputsFor(operation: VideoOperation): WorkflowPort[] {
  const mediaPorts = operation === 'video.first_last_frame@1'
    ? [firstFramePort, lastFramePort]
    : operation === 'video.ref_to_video@1'
      ? [refImagePort, refVideoPort]
      : [firstFramePort]
  return [...mediaPorts, ...roles.h3.map((role) => stagePort('h3', role)), stagePort('h3', 'sampler')]
}
function generationInputs(family: ComponentFamily): WorkflowPort[] {
  return [
    ...(family === 'h3' ? [firstFramePort] : [modelPort, refImagePort]),
    ...roles[family].map((role) => stagePort(family, role)), stagePort(family, 'sampler'),
  ]
}
function withComponentInputs<T extends ImageNode | VideoNode>(node: T): T {
  return { ...node, wiringMode: 'explicit', inputs: node.inputs?.filter((p) => p.id !== 'model') }
}
const defaultDraft: Draft = {
  prompt: '', width: '512', height: '512', steps: '8', seed: '42', offload_to_cpu: false,
}

function record(value: unknown): Record<string, unknown> | undefined {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
    ? value as Record<string, unknown> : undefined
}

export function asDraft(value?: unknown): Draft {
  const saved = record(value)
  const refImages = Array.isArray(saved?.refImages)
    ? (saved.refImages as unknown[]).filter((v): v is string => typeof v === 'string' && v.length > 0).slice(0, 9)
    : []
  return {
    prompt: typeof saved?.prompt === 'string' ? saved.prompt : defaultDraft.prompt,
    width: typeof saved?.width === 'string' ? saved.width : defaultDraft.width,
    height: typeof saved?.height === 'string' ? saved.height : defaultDraft.height,
    steps: typeof saved?.steps === 'string' ? saved.steps : defaultDraft.steps,
    seed: typeof saved?.seed === 'string' ? saved.seed : defaultDraft.seed,
    offload_to_cpu: saved?.offload_to_cpu === true,
    ...(saved?.weight_storage === 'disk' && { weight_storage: 'disk' as const, offload_to_cpu: false }),
    ...(refImages.length > 0 && { refImages }),
  }
}

export function asVideoDraft(value?: unknown): VideoDraft {
  const saved = record(value)
  const field = (name: string, fallback: string) => typeof saved?.[name] === 'string' ? saved[name] : fallback
  const strList = (name: string, max: number) => Array.isArray(saved?.[name])
    ? (saved[name] as unknown[]).filter((v): v is string => typeof v === 'string' && v.length > 0).slice(0, max)
    : []
  const op = saved?.operation
  const operation: VideoOperation = op === 'video.image_to_video@1' || op === 'video.first_last_frame@1' || op === 'video.ref_to_video@1'
    ? op : 'video.text_to_video@1'
  const lastFrame = field('lastFrame', '')
  const refImages = strList('refImages', 9)
  const refAudios = strList('refAudios', 3)
  const refVideos = strList('refVideos', 3)
  return {
    prompt: field('prompt', ''),
    ...(saved?.vramBudgetGib === 2 && { vramBudgetGib: 2 as const }),
    width: field('width', '512'),
    height: field('height', '288'),
    frames: field('frames', '22'),
    steps: field('steps', '1'),
    seed: field('seed', '42'),
    operation,
    firstFrame: field('firstFrame', ''),
    ...(lastFrame && { lastFrame }),
    ...(refImages.length > 0 && { refImages }),
    ...(refAudios.length > 0 && { refAudios }),
    ...(refVideos.length > 0 && { refVideos }),
    modelDigest: field('modelDigest', ''),
    profileId: field('profileId', ''),
  }
}

export function makeNode(kind: WorkflowKind, id: string, position: Position, draft?: Draft | VideoDraft): WorkflowNode {
  if (kind === 'model') return { id, ...position, kind, model: modelId, width: 274, height: 174, outputs: [modelPort] }
  if (kind === 'video') {
    const videoDraft = asVideoDraft(draft)
    return { id, ...position, kind, draft: videoDraft, width: 356, height: 610, inputs: videoInputsFor(videoDraft.operation), outputs: [videoOut] }
  }
  if (kind === 'preview-image') return { id, ...position, kind, width: 296, height: 278, inputs: [imageOut], outputs: [imageOut] }
  if (kind === 'preview-video') return { id, ...position, kind, width: 356, height: 424, inputs: [videoOut] }
  if (kind === 'preview-audio') return { id, ...position, kind, width: 298, height: 430, inputs: [audioIn] }
  return { id, ...position, kind, draft: asDraft(draft), width: 320, height: 520, inputs: generationInputs('z-image'), outputs: [imageOut] }
}

export function makeComponent(family: ComponentFamily, role: ComponentRole, id: string, position: Position, digest = ''): ComponentNode {
  if (!roles[family].includes(role)) throw new Error('模型系列不支持此组件')
  return { id, ...position, kind: 'component', family, role, digest, width: 264, height: 158, outputs: [stagePort(family, role)] }
}
export function makeSampler(family: ComponentFamily, id: string, position: Position): SamplerNode {
  return { id, ...position, kind: 'sampler', family, method: 'euler', steps: family === 'h3' ? '1' : '8', seed: '42',
    width: 264, height: 234, outputs: [stagePort(family, 'sampler')] }
}
function makeGroup(id: string, name: string, position: Position, options?: { collapsed?: boolean; color?: string }): GroupNode {
  return {
    id,
    ...position,
    kind: 'group',
    name,
    collapsed: options?.collapsed ?? true,
    ...(options?.color ? { color: options.color } : {}),
    width: 280,
    height: 186,
  }
}
export function copyNode(node: WorkflowNode, id: string, position: Position): WorkflowNode {
  const clone = { ...node, ...position, id, positionLocked: false }
  delete clone.groupId
  if (clone.kind === 'image' || clone.kind === 'video') {
    delete clone.runId
    clone.draft = { ...clone.draft }
  }
  return clone
}

export function pluginModel(id: unknown): ModelChoice | undefined {
  if (typeof id === 'string' && /^[a-f0-9]{64}$/.test(id)) return `plugin:${id}`
}

export function selectModel(graph: Workflow, id: string, model: ModelChoice): Workflow {
  return {
    ...graph,
    nodes: graph.nodes.map((node) => node.kind === 'model' && node.id === id ? { ...node, model } : node),
  }
}

function endpoint(value: unknown): WorkflowEndpoint | undefined {
  const point = record(value)
  if (typeof point?.nodeId === 'string' && typeof point.portId === 'string') {
    return { nodeId: point.nodeId, portId: point.portId }
  }
}

const sameEndpoint = (a: WorkflowEndpoint, b: WorkflowEndpoint) => a.nodeId === b.nodeId && a.portId === b.portId
export function connectError(graph: Workflow, from: WorkflowEndpoint, to: WorkflowEndpoint): string | null {
  const source = memberEndpoint(graph, from, 'outputs')
  const target = memberEndpoint(graph, to, 'inputs')
  const output = graph.nodes.find((n) => n.id === source?.nodeId)?.outputs?.find((p) => p.id === source?.portId)
  const input = graph.nodes.find((n) => n.id === target?.nodeId)?.inputs?.find((p) => p.id === target?.portId)
  if (!source || !target || !input || !output) return '端口不存在或方向错误'
  if (output.type !== input.type) {
    const label = (port: WorkflowPort) => {
      const family = port.type.startsWith('h3:') ? 'H3 ' : port.type.startsWith('z-image:') ? 'Z-Image ' : ''
      return family + (port.label ?? port.id)
    }
    return `「${label(output)}」与「${label(input)}」的端口类型不兼容。`
  }
  const pending = [target.nodeId]
  const visited = new Set<string>()
  while (pending.length) {
    const id = pending.pop()!
    if (id === source.nodeId) return '连接会形成循环'
    if (visited.has(id)) continue
    visited.add(id)
    for (const edge of graph.edges) if (edge.source.nodeId === id) pending.push(edge.target.nodeId)
  }
  return null
}
export function connect(graph: Workflow, from: WorkflowEndpoint, to: WorkflowEndpoint): Workflow {
  if (connectError(graph, from, to)) return graph
  const source = memberEndpoint(graph, from, 'outputs')!
  const target = memberEndpoint(graph, to, 'inputs')!
  if (graph.edges.some((e) => sameEndpoint(e.source, source) && sameEndpoint(e.target, target))) return graph
  const id = JSON.stringify([source.nodeId, source.portId, target.nodeId, target.portId])
  const explicit = !['first_frame', 'last_frame', 'ref_image', 'ref_video', 'model'].includes(target.portId)
  const removePackage = explicit && graph.nodes.some((node) => node.kind === 'image'
    && node.id === target.nodeId && node.wiringMode !== 'explicit')
  return {
    ...graph,
    nodes: graph.nodes.map((node) => {
      if (node.id !== target.nodeId) return node
      if (explicit && (node.kind === 'image' || node.kind === 'video')) return withComponentInputs(node)
      if (target.portId === 'first_frame' && node.kind === 'video' && node.draft.operation === 'video.text_to_video@1') {
        return { ...node, draft: { ...node.draft, operation: 'video.image_to_video@1' } }
      }
      return node
    }),
    edges: [...graph.edges.filter((edge) => !sameEndpoint(edge.target, target)
      && !(removePackage && edge.target.nodeId === target.nodeId && edge.target.portId === 'model')), { id, source, target }],
  }
}

export function removeNode(graph: Workflow, id: string): Workflow {
  const removed = new Set([id, ...graph.nodes.filter((n) => n.groupId === id).map((n) => n.id)])
  const parent = graph.nodes.find((n) => n.id === id)?.groupId
  if (parent && !graph.nodes.some((n) => n.id !== id && n.groupId === parent)) removed.add(parent)
  return {
    ...graph,
    nodes: graph.nodes.filter((node) => !removed.has(node.id)),
    edges: graph.edges.filter((edge) => !removed.has(edge.source.nodeId) && !removed.has(edge.target.nodeId)),
  }
}

export function updateImage(graph: Workflow, id: string, change: Partial<Pick<ImageNode, 'draft' | 'runId'>>): Workflow {
  return {
    ...graph,
    nodes: graph.nodes.map((node) => node.kind === 'image' && node.id === id ? { ...node, ...change } : node),
  }
}

export function updateVideo(graph: Workflow, id: string, change: { draft?: Partial<VideoDraft>; runId?: string }): Workflow {
  let validPortIds: Set<string> | null = null
  const nodes = graph.nodes.map((node) => {
    if (node.kind !== 'video' || node.id !== id) return node
    const draft = { ...node.draft, ...change.draft }
    const inputs = change.draft?.operation && change.draft.operation !== node.draft.operation
      ? videoInputsFor(draft.operation)
      : node.inputs
    if (inputs !== node.inputs) {
      validPortIds = new Set(inputs?.map((port) => port.id) ?? [])
    }
    return { ...node, ...change, draft, inputs }
  })
  const edges = validPortIds
    ? graph.edges.filter((edge) => edge.target.nodeId !== id || validPortIds!.has(edge.target.portId))
    : graph.edges
  return { ...graph, nodes, edges }
}

export function sourceNode(graph: Workflow, targetId: string, portId: string): WorkflowNode | undefined {
  const source = graph.edges.find((e) => e.target.nodeId === targetId && e.target.portId === portId)?.source
  return source && graph.nodes.find((n) => n.id === source.nodeId)
}
export function wiringFor(graph: Workflow, targetId: string) {
  const components: Partial<Record<ComponentRole, string>> = {}
  let sampler: SamplerNode | undefined
  let firstFrame: ImageNode | undefined
  let refImage: WorkflowNode | undefined
  for (const edge of graph.edges) {
    if (edge.target.nodeId !== targetId) continue
    const source = graph.nodes.find((node) => node.id === edge.source.nodeId)
    if (source?.kind === 'component') components[source.role] = source.digest
    if (source?.kind === 'sampler') sampler = source
    if (source?.kind === 'image' && edge.target.portId === 'first_frame') firstFrame = source
    if (source && edge.target.portId === 'ref_image') refImage = source
  }
  return { components, sampler, firstFrame, refImage }
}
export function wiringError(graph: Workflow, node: ImageNode | VideoNode): string | null {
  if (node.wiringMode !== 'explicit') return null
  const { components, sampler } = wiringFor(graph, node.id)
  for (const role of roles[node.kind === 'image' ? 'z-image' : 'h3']) {
    if (components[role] === undefined) return `请连接${roleLabels[role]}`
    if (!/^[a-f0-9]{64}$/.test(components[role]!)) return `请为${roleLabels[role]}选择已登记权重`
  }
  if (!sampler) return '请连接采样器'
  const maxSteps = node.kind === 'image' ? 50 : 20
  if (!/^\d+$/.test(sampler.steps) || Number(sampler.steps) < 1 || Number(sampler.steps) > maxSteps) return `采样步数须为 1 至 ${maxSteps} 的整数`
  if (!/^\d+$/.test(sampler.seed) || Number(sampler.seed) > 4294967295) return '采样种子须为 0 至 4294967295 的整数'
  if (sampler.method !== 'euler' && sampler.method !== 'heun') return '不支持此采样算法'
  return null
}

export function addBuiltinGraph(graph: Workflow, id: BuiltinGraphId, origin: Position, models: readonly ComponentCatalog[] = []): Workflow {
  let current = graph
  let image: WorkflowNode | undefined
  const families: ComponentFamily[] = id === 'z-image-h3' ? ['z-image', 'h3'] : [id === 'z-image' ? 'z-image' : 'h3']
  for (const [index, family] of families.entries()) {
    const x = origin.x + index * 1050
    const target = makeNode(family === 'h3' ? 'video' : 'image', crypto.randomUUID(), { x: x + 620, y: origin.y })
    if (target.kind !== 'image' && target.kind !== 'video') throw new Error('无效的生成节点')
    if (target.kind === 'image') {
      target.draft = { ...target.draft, width: '512', height: '288', weight_storage: 'disk', offload_to_cpu: false,
        prompt: 'A single red sailboat on a quiet mountain lake in soft morning light, wide cinematic view.' }
    } else {
      target.draft = { ...target.draft, vramBudgetGib: 2,
        prompt: 'A red sailboat drifts across a quiet mountain lake. The camera slowly pans with the boat; gentle waves and a light breeze.' }
    }
    const selected = models.find((model) => model.family === family)?.components
    const loaders = roles[family].map((role, i) => makeComponent(family, role, crypto.randomUUID(),
      { x: x + (i % 2) * 285, y: origin.y + Math.floor(i / 2) * 188 }, selected?.[role]))
    const i = loaders.length
    const sampler = makeSampler(family, crypto.randomUUID(), { x: x + (i % 2) * 285, y: origin.y + Math.floor(i / 2) * 188 })
    current = { ...current, nodes: [...current.nodes, ...loaders, sampler, target] }
    for (const source of [...loaders, sampler]) {
      const portId = source.kind === 'sampler' ? 'sampler' : source.role
      current = connect(current, { nodeId: source.id, portId }, { nodeId: target.id, portId })
    }
    if (family === 'z-image') image = target
    else if (image) current = connect(current, { nodeId: image.id, portId: 'image' }, { nodeId: target.id, portId: 'first_frame' })
  }
  return current
}

export function nextGroupName(graph: Workflow): string {
  const names = new Set(graph.nodes.filter((n): n is GroupNode => n.kind === 'group').map((n) => n.name))
  if (!names.has('分组')) return '分组'
  for (let i = 2; ; i++) {
    const candidate = `分组 ${i}`
    if (!names.has(candidate)) return candidate
  }
}

function nextGroupColor(graph: Workflow): string {
  const used = new Set(graph.nodes.filter((n): n is GroupNode => n.kind === 'group').map((n) => n.color))
  return GROUP_COLORS.find((c) => !used.has(c)) ?? GROUP_COLORS[0]
}

const EXPANDED_GROUP_PAD_X = 28
const EXPANDED_GROUP_HEADER_H = 56
const EXPANDED_GROUP_PAD_TOP = 18
const EXPANDED_GROUP_PAD_BOTTOM = 28

function fitExpandedGroupBox(members: readonly WorkflowNode[]): { x: number; y: number; width: number; height: number } | null {
  if (!members.length) return null
  const minX = Math.min(...members.map((m) => m.x))
  const minY = Math.min(...members.map((m) => m.y))
  const maxRight = Math.max(...members.map((m) => m.x + m.width))
  const maxBottom = Math.max(...members.map((m) => m.y + m.height))
  return {
    x: minX - EXPANDED_GROUP_PAD_X,
    y: minY - EXPANDED_GROUP_HEADER_H - EXPANDED_GROUP_PAD_TOP,
    width: Math.max(280, maxRight - minX + EXPANDED_GROUP_PAD_X * 2),
    height: Math.max(186, maxBottom - minY + EXPANDED_GROUP_HEADER_H + EXPANDED_GROUP_PAD_TOP + EXPANDED_GROUP_PAD_BOTTOM),
  }
}

function syncExpandedGroups(nodes: WorkflowNode[]): WorkflowNode[] {
  let changed = false
  const next = nodes.map((node) => {
    if (node.kind !== 'group' || node.collapsed) return node
    const members = nodes.filter((m) => m.groupId === node.id)
    const box = fitExpandedGroupBox(members)
    if (!box) return node
    if (node.x === box.x && node.y === box.y && node.width === box.width && node.height === box.height) return node
    changed = true
    return { ...node, ...box }
  })
  return changed ? next : nodes
}

export function groupNodes(
  graph: Workflow,
  memberIds: readonly string[],
  name?: string,
  options?: { collapsed?: boolean; color?: string },
): Workflow {
  const selected = new Set(memberIds)
  const members = graph.nodes.filter((n) => selected.has(n.id))
  const resolvedName = (name ?? '').trim() || (name === undefined ? nextGroupName(graph) : '')
  if (!members.length || members.some((n) => n.kind === 'group' || n.groupId) || !resolvedName) return graph
  const collapsed = options?.collapsed ?? true
  const color = options?.color ?? nextGroupColor(graph)
  const box = !collapsed ? fitExpandedGroupBox(members) : null
  const pos = box
    ? { x: box.x, y: box.y }
    : { x: Math.min(...members.map((n) => n.x)), y: Math.min(...members.map((n) => n.y)) - 172 }
  const group: GroupNode = {
    ...makeGroup(crypto.randomUUID(), resolvedName, pos, { collapsed, color }),
    ...(box ? { width: box.width, height: box.height } : {}),
  }
  return {
    ...graph,
    nodes: [...graph.nodes.map((n) => selected.has(n.id) ? { ...n, groupId: group.id } : n), group],
  }
}

export function ungroupNodes(graph: Workflow, ids: readonly string[]): Workflow {
  const idSet = new Set(ids)
  const affectedGroups = new Set<string>()
  for (const node of graph.nodes) {
    if (!idSet.has(node.id)) continue
    if (node.kind === 'group') affectedGroups.add(node.id)
    if (node.groupId) affectedGroups.add(node.groupId)
  }
  if (!affectedGroups.size) return graph
  return {
    ...graph,
    nodes: graph.nodes
      .filter((n) => !(n.kind === 'group' && affectedGroups.has(n.id)))
      .map((n) => {
        if (!n.groupId || !affectedGroups.has(n.groupId)) return n
        const rest = { ...n }
        delete rest.groupId
        return rest
      }),
  }
}

export function renameGroup(graph: Workflow, id: string, name: string): Workflow {
  const trimmed = name.trim()
  if (!trimmed) return graph
  return {
    ...graph,
    nodes: graph.nodes.map((n) => n.id === id && n.kind === 'group' ? { ...n, name: trimmed } : n),
  }
}

export function setGroupColor(graph: Workflow, id: string, color: string): Workflow {
  return {
    ...graph,
    nodes: graph.nodes.map((n) => n.id === id && n.kind === 'group' ? { ...n, color } : n),
  }
}

export function toggleGroup(graph: Workflow, id: string): Workflow {
  const toggled = graph.nodes.map((n) => {
    if (n.id !== id || n.kind !== 'group') return n
    const nextCollapsed = !n.collapsed
    if (nextCollapsed) {
      return { ...n, collapsed: true, width: 280, height: 186 }
    }
    const members = graph.nodes.filter((m) => m.groupId === id)
    const box = fitExpandedGroupBox(members)
    return { ...n, collapsed: false, ...(box ?? {}) }
  })
  return { ...graph, nodes: toggled }
}

export function moveNode(graph: Workflow, id: string, position: Position): Workflow {
  const node = graph.nodes.find((n) => n.id === id)
  if (!node || node.positionLocked) return graph
  const dx = position.x - node.x
  const dy = position.y - node.y
  const moved = graph.nodes.map((n) => {
    if (n.id === id) return { ...n, ...position }
    if (n.groupId === id) return { ...n, x: n.x + dx, y: n.y + dy }
    return n
  })
  return { ...graph, nodes: syncExpandedGroups(moved) }
}

export function moveNodes(graph: Workflow, positions: ReadonlyMap<string, Position>): Workflow {
  if (!positions.size) return graph
  const nodeMap = new Map(graph.nodes.map((n) => [n.id, n]))
  const groupDeltas = new Map<string, Position>()
  for (const [id, pos] of positions) {
    const node = nodeMap.get(id)
    if (node?.kind === 'group' && !node.positionLocked) {
      groupDeltas.set(id, { x: pos.x - node.x, y: pos.y - node.y })
    }
  }
  let changed = false
  const moved = graph.nodes.map((n) => {
    const direct = positions.get(n.id)
    if (direct && !n.positionLocked) {
      if (direct.x !== n.x || direct.y !== n.y) {
        changed = true
        return { ...n, x: direct.x, y: direct.y }
      }
      return n
    }
    if (n.groupId && groupDeltas.has(n.groupId)) {
      const delta = groupDeltas.get(n.groupId)!
      if (delta.x !== 0 || delta.y !== 0) {
        changed = true
        return { ...n, x: n.x + delta.x, y: n.y + delta.y }
      }
    }
    return n
  })
  if (!changed) return graph
  return { ...graph, nodes: syncExpandedGroups(moved) }
}

export function removeNodes(graph: Workflow, ids: readonly string[]): Workflow {
  let current = graph
  for (const id of ids) {
    if (current.nodes.some((n) => n.id === id)) {
      current = removeNode(current, id)
    }
  }
  return { ...current, nodes: syncExpandedGroups(current.nodes) }
}

export function duplicateNodes(graph: Workflow, ids: readonly string[]): { graph: Workflow; newIds: string[] } {
  const idSet = new Set(ids)
  const targets = graph.nodes.filter((n) => idSet.has(n.id))
  if (!targets.length) return { graph, newIds: [] }

  let current = graph
  const newIds: string[] = []
  const idMap = new Map<string, string>()

  // Duplicate standalone / non-group nodes (skip members of groups that are also selected)
  const selectedGroupIds = new Set(targets.filter((n) => n.kind === 'group').map((n) => n.id))
  const regularTargets = targets.filter((n) => n.kind !== 'group' && (!n.groupId || !selectedGroupIds.has(n.groupId)))

  if (regularTargets.length) {
    const cloned: WorkflowNode[] = []
    for (const node of regularTargets) {
      const newId = crypto.randomUUID()
      idMap.set(node.id, newId)
      newIds.push(newId)
      cloned.push(copyNode(node, newId, { x: node.x + 36, y: node.y + 36 }))
    }
    current = { ...current, nodes: [...current.nodes, ...cloned] }
    // Preserve internal edges among duplicated nodes
    for (const edge of graph.edges) {
      const from = idMap.get(edge.source.nodeId)
      const to = idMap.get(edge.target.nodeId)
      if (from && to) {
        current = connect(current, { ...edge.source, nodeId: from }, { ...edge.target, nodeId: to })
      }
    }
  }

  for (const group of targets.filter((n) => n.kind === 'group')) {
    const before = new Set(current.nodes.map((n) => n.id))
    current = duplicateGroup(current, group.id, { x: group.x + 40, y: group.y + 40 })
    const createdGroup = current.nodes.find((n) => n.kind === 'group' && !before.has(n.id))
    if (createdGroup) newIds.push(createdGroup.id)
  }

  return { graph: current, newIds }
}
export function groupTargets(graph: Workflow, id: string): (ImageNode | VideoNode)[] {
  const members = new Set(graph.nodes.filter((node) => node.groupId === id).map((node) => node.id))
  return graph.nodes.filter((node): node is ImageNode | VideoNode => members.has(node.id)
    && (node.kind === 'image' || node.kind === 'video')
    && !graph.edges.some((edge) => edge.source.nodeId === node.id && members.has(edge.target.nodeId)))
}

type Direction = 'inputs' | 'outputs'
const proxyPortId = (point: WorkflowEndpoint) => JSON.stringify([point.nodeId, point.portId])
function publicPorts(graph: Workflow, groupId: string, direction: Direction) {
  const members = graph.nodes.filter((n) => n.groupId === groupId)
  const memberIds = new Set(members.map((n) => n.id))
  return members.flatMap((node) => (node[direction] ?? []).flatMap((port) => {
    const point = { nodeId: node.id, portId: port.id }
    const internal = direction === 'inputs' && graph.edges.some((edge) => sameEndpoint(edge.target, point) && memberIds.has(edge.source.nodeId))
    if (internal) return []
    return [{ point, port: { ...port, id: proxyPortId(point) } }]
  }))
}
function memberEndpoint(graph: Workflow, point: WorkflowEndpoint, direction: Direction): WorkflowEndpoint | undefined {
  const node = graph.nodes.find((n) => n.id === point.nodeId)
  if (node?.kind !== 'group') return point
  return publicPorts(graph, node.id, direction).find((p) => p.port.id === point.portId)?.point
}
export function canvasGraph(graph: Workflow): Workflow {
  const closed = new Set(graph.nodes.filter((n) => n.kind === 'group' && n.collapsed).map((n) => n.id))
  const hasExpanded = graph.nodes.some((n) => n.kind === 'group' && !n.collapsed)
  if (!closed.size && !hasExpanded) return graph
  const owner = new Map(graph.nodes.filter((n) => n.groupId && closed.has(n.groupId)).map((n) => [n.id, n.groupId!]))
  const address = (p: WorkflowEndpoint) => owner.has(p.nodeId) ? { nodeId: owner.get(p.nodeId)!, portId: proxyPortId(p) } : p
  const visibleNodes = graph.nodes.filter((n) => !owner.has(n.id)).map((n) => {
    if (closed.has(n.id)) {
      const inputs = publicPorts(graph, n.id, 'inputs').map((entry) => entry.port)
      const outputs = publicPorts(graph, n.id, 'outputs').map((entry) => entry.port)
      return { ...n, inputs, outputs, height: Math.max(n.height, 198 + 24 * Math.max(inputs.length, outputs.length)) }
    }
    if (n.kind === 'group' && !n.collapsed) {
      const members = graph.nodes.filter((m) => m.groupId === n.id)
      const box = fitExpandedGroupBox(members)
      return box ? { ...n, ...box } : n
    }
    return n
  })
  // Render expanded group frames BEFORE member nodes so members sit on top and remain interactive
  const orderedNodes = hasExpanded
    ? [
        ...visibleNodes.filter((n) => n.kind === 'group' && !n.collapsed),
        ...visibleNodes.filter((n) => !(n.kind === 'group' && !n.collapsed)),
      ]
    : visibleNodes
  return {
    ...graph,
    nodes: orderedNodes,
    edges: closed.size
      ? graph.edges.flatMap((edge) => {
          const source = address(edge.source), target = address(edge.target)
          return source.nodeId === target.nodeId ? [] : [{ ...edge, source, target }]
        })
      : graph.edges,
  }
}
function snapshotGroup(graph: Workflow, id: string): GroupTemplate | undefined {
  const group = graph.nodes.find((n) => n.id === id && n.kind === 'group')
  if (!group || group.kind !== 'group') return
  const nodes = graph.nodes.filter((n) => n.groupId === id).map((n) => copyNode(n, n.id, { x: n.x - group.x, y: n.y - group.y }))
  const ids = new Set(nodes.map((n) => n.id))
  if (!nodes.length) return
  const edges = graph.edges.filter((e) => ids.has(e.source.nodeId) && ids.has(e.target.nodeId))
  return { id, name: group.name, nodes, edges }
}
export function saveGroup(graph: Workflow, id: string, name?: string): Workflow {
  const snapshot = snapshotGroup(graph, id)
  if (!snapshot) return graph
  const template = { ...snapshot, id: crypto.randomUUID(), name: name?.trim() || snapshot.name }
  return { ...graph, templates: [...graph.templates ?? [], template] }
}
export function addSavedGroup(graph: Workflow, templateId: string, position: Position): Workflow {
  const template = graph.templates?.find((t) => t.id === templateId)
  if (!template?.nodes.length) return graph
  return instantiateGroup(graph, template, position)
}
export function duplicateGroup(graph: Workflow, id: string, position: Position): Workflow {
  const snapshot = snapshotGroup(graph, id)
  if (!snapshot) return graph
  return instantiateGroup(graph, snapshot, position)
}
function instantiateGroup(graph: Workflow, template: GroupTemplate, position: Position): Workflow {
  const group = makeGroup(crypto.randomUUID(), template.name, position)
  const ids = new Map<string, string>()
  const members = template.nodes.map((n) => {
    const id = crypto.randomUUID()
    ids.set(n.id, id)
    return { ...copyNode(n, id, { x: position.x + n.x, y: position.y + n.y }), groupId: group.id }
  })
  let copy: Workflow = { ...graph, nodes: [...graph.nodes, group, ...members] }
  for (const e of template.edges) {
    const from = ids.get(e.source.nodeId), to = ids.get(e.target.nodeId)
    if (from && to) copy = connect(copy, { ...e.source, nodeId: from }, { ...e.target, nodeId: to })
  }
  return copy
}

function restoreNode(node: Record<string, unknown>, position: Position): WorkflowNode | undefined {
  const id = node.id as string
  if (node.kind === 'group' && typeof node.name === 'string') return {
    ...makeGroup(id, node.name, position, {
      collapsed: node.collapsed !== false,
      color: typeof node.color === 'string' ? node.color : undefined,
    }),
  }
  if (node.kind === 'component' || node.kind === 'sampler') {
    if (node.family !== 'h3' && node.family !== 'z-image') return
    if (node.kind === 'sampler') {
      const sampler = makeSampler(node.family, id, position)
      if (node.method === 'heun') sampler.method = node.method
      if (typeof node.steps === 'string') sampler.steps = node.steps
      if (typeof node.seed === 'string') sampler.seed = node.seed
      return sampler
    }
    const role = roles[node.family].find((role) => role === node.role)
    if (role) return makeComponent(node.family, role, id, position, typeof node.digest === 'string' ? node.digest : '')
    return
  }
  if (node.kind === 'preview-image' || node.kind === 'preview-video' || node.kind === 'preview-audio') {
    return makeNode(node.kind, id, position)
  }
  if (node.kind !== 'model' && node.kind !== 'image' && node.kind !== 'video') return
  const restored = makeNode(node.kind, id, position, node.kind === 'video' ? asVideoDraft(node.draft) : asDraft(node.draft))
  if (restored.kind === 'model' && typeof node.model === 'string' && node.model.startsWith('plugin:')) {
    restored.model = pluginModel(node.model.slice('plugin:'.length)) ?? modelId
  }
  if (restored.kind === 'image' || restored.kind === 'video') {
    if (typeof node.runId === 'string') restored.runId = node.runId
    if (node.wiringMode === 'explicit') return withComponentInputs(restored)
  }
  return restored
}

export function loadWorkflow(value: unknown, legacyDraft: unknown): Workflow {
  const saved = record(value)
  if ((saved?.version !== 1 && saved?.version !== 2) || !Array.isArray(saved.nodes) || !Array.isArray(saved.edges)) {
    const model = makeNode('model', 'model-1', { x: 126, y: 166 })
    const image = makeNode('image', initialImageId, { x: 468, y: 122 }, asDraft(legacyDraft))
    return connect(
      { version: 2, nodes: [model, image], edges: [] },
      { nodeId: model.id, portId: modelPort.id }, { nodeId: image.id, portId: modelPort.id },
    )
  }
  const graph: Workflow = { version: 2, nodes: [], edges: [] }
  const ids = new Set<string>()
  for (const entry of saved.nodes) {
    const node = record(entry)
    if (typeof node?.id !== 'string' || !node.id || ids.has(node.id)
      || typeof node.x !== 'number' || !Number.isFinite(node.x)
      || typeof node.y !== 'number' || !Number.isFinite(node.y)) continue
    const restored = restoreNode(node, { x: node.x, y: node.y })
    if (!restored) continue
    if (node.positionLocked === true) restored.positionLocked = true
    if (restored.kind !== 'group' && typeof node.groupId === 'string') restored.groupId = node.groupId
    ids.add(node.id)
    graph.nodes.push(restored)
  }
  const groupIds = new Set(graph.nodes.filter((n) => n.kind === 'group').map((n) => n.id))
  for (const node of graph.nodes) if (node.groupId && !groupIds.has(node.groupId)) delete node.groupId
  if (Array.isArray(saved.templates)) {
    graph.templates = []
    for (const entry of saved.templates) {
      const t = record(entry)
      if (!t || typeof t.id !== 'string' || typeof t.name !== 'string' || !Array.isArray(t.nodes) || !Array.isArray(t.edges)) continue
      const members = t.nodes.filter((n) => record(n)?.kind !== 'group')
      const restored = loadWorkflow({ version: 2, nodes: members, edges: t.edges }, null)
      if (restored.nodes.length && !graph.templates.some((template) => template.id === t.id)) {
        graph.templates.push({ id: t.id, name: t.name, nodes: restored.nodes, edges: restored.edges })
      }
    }
  }
  return saved.edges.reduce((current: Workflow, entry: unknown) => {
    const edge = record(entry)
    const source = endpoint(edge?.source)
    const target = endpoint(edge?.target)
    return source && target ? connect(current, source, target) : current
  }, graph)
}
