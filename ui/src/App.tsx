import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react'
import { errorText, request, RequestError } from './api'
import { Notice } from './components/Feedback'
import { HistoryPanel } from './components/HistoryPanel'
import { SettingsDialog } from './components/SettingsDialog'
import { useWorkspaceRuntime } from './hooks/useWorkspaceRuntime'
import { renderWorkflowNode } from './nodes/registry'
import { PluginManager } from './PluginManager'
import {
  defaultSettings, initialSubmission, readLocal, submissionKey, writeLocal,
  type CatalogModel, type Run, type Submission,
} from './types'
import {
  addBuiltinGraph, addSavedGroup, asDraft, asVideoDraft, canvasGraph, connect, connectError,
  copyNode, duplicateGroup, duplicateNodes, groupNodes, loadWorkflow, makeComponent, makeNode, makeSampler,
  modelId, moveNode, moveNodes, pluginModel, removeNode, removeNodes, renameGroup, saveGroup, selectModel,
  setGroupColor, sourceNode, toggleGroup, ungroupNodes,
  updateImage, updateVideo, wiringError, wiringFor, workflowKey,
  type Draft, type ImageNode, type ModelNode, type VideoDraft, type VideoNode,
  type WorkflowKind, type WorkflowNode,
} from './workflow'
import { WorkflowCanvas, type WorkflowEndpoint } from './WorkflowCanvas'
import { executeSubmission, sameImageRequest } from './workflowExecution'
import { WorkflowToolbar, type WorkflowView } from './WorkflowToolbar'
import './styles.css'
import './WorkflowApp.css'
import './SettingsDialog.css'
import './nodes/widget-nodes.css'

export default function App() {
  const runtime = useWorkspaceRuntime()
  const [view, setView] = useState<WorkflowView>('create')
  const [graph, setGraph] = useState(() => loadWorkflow(readLocal(workflowKey), readLocal('plintharc-draft')))
  const [settingsOpen, setSettingsOpen] = useState(false)
  const [pluginsOpen, setPluginsOpen] = useState(false)
  const pluginTrigger = useRef<HTMLButtonElement>(null)
  const [selectedNodeId, setSelectedNodeId] = useState<string | null>(null)
  const [submittingNode, setSubmittingNode] = useState<string | null>(null)
  const submissionLock = useRef(false)
  const [submitError, setSubmitError] = useState<{ nodeId: string; message: string } | null>(null)
  const [pending, setPending] = useState(initialSubmission)
  const pendingTarget = pending?.next?.nodeId ?? pending?.nodeId
  const [graphMessage, setGraphMessage] = useState('')
  const viewportCenter = useRef({ x: 445, y: 290 })

  useEffect(() => { writeLocal(workflowKey, graph) }, [graph])

  function connectedModel(node: Pick<ImageNode, 'id'>) {
    const source = sourceNode(graph, node.id, 'model')
    return source?.kind === 'model' ? source : undefined
  }

  function isModelReady(model: ModelNode) {
    return model.model === modelId ? runtime.modelReady : runtime.modelOptions.some((option) => option.value === model.model)
  }

  function selectedH3Model(node: VideoNode) {
    const { draft } = node
    if (node.wiringMode === 'explicit') {
      const { components } = wiringFor(graph, node.id)
      return runtime.h3Models?.find((model) => model.ready && Object.entries(components)
        .every(([role, digest]) => model.components?.[role] === digest))
    }
    if (draft.modelDigest) {
      return runtime.h3Models?.find((item) => item.model_digest === draft.modelDigest && item.profile_id === draft.profileId)
    }
    return runtime.h3Models?.find((item) => item.ready && item.operations.includes(draft.operation)) ?? runtime.h3Models?.[0]
  }

  function nodeIssue(node: ImageNode | VideoNode): string {
    const wiring = wiringError(graph, node)
    if (wiring) return wiring
    if (!node.draft.prompt.trim()) return '请填写提示词。'
    if (node.kind === 'video') {
      const input = wiringFor(graph, node.id).firstFrame
      const model = selectedH3Model(node)
      if (!model?.ready || runtime.h3ModelsError) return 'H3 模型或引擎未就绪。'
      const effectiveOp = input && node.draft.operation === 'video.text_to_video@1'
        ? 'video.image_to_video@1' : node.draft.operation
      if (!model.operations.includes(effectiveOp)) return '当前模型未登记此生成方式。'
      if (!runtime.settings?.output_dir) return '请设置产物目录。'
      if (input && (effectiveOp === 'video.image_to_video@1' || effectiveOp === 'video.first_last_frame@1')) {
        const issue = nodeIssue(input)
        if (issue) return '首帧 · 图像生成：' + issue
      } else if (effectiveOp === 'video.image_to_video@1' && !node.draft.firstFrame) {
        return '请连接或选择首帧图片。'
      } else if (effectiveOp === 'video.first_last_frame@1' && !node.draft.firstFrame) {
        return '请连接或选择首帧图片。'
      }
      if (effectiveOp === 'video.first_last_frame@1' && !node.draft.lastFrame) {
        return '请选择尾帧图片。'
      }
      if (effectiveOp === 'video.ref_to_video@1') {
        const refCount = (node.draft.refImages?.length ?? 0)
          + (node.draft.refAudios?.length ?? 0)
          + (node.draft.refVideos?.length ?? 0)
        if (refCount === 0) return '请至少添加 1 项参考图片、音频或视频。'
      }
    } else {
      const model = connectedModel(node)
      if (node.wiringMode !== 'explicit' && (!model || !isModelReady(model))) return '请连接可用的模型。'
      if (!runtime.generationReady || (node.wiringMode === 'explicit' && !runtime.modelReady)) return '请检查模型、引擎和产物目录设置。'
    }
    return ''
  }

  function allowed(node: ImageNode | VideoNode) {
    if (runtime.settingsError || !runtime.historyReady || runtime.refreshing || submittingNode) return false
    if (pending) return pendingTarget === node.id
    return !runtime.runningIds && !nodeIssue(node)
  }

  function generationRequest(node: ImageNode | VideoNode) {
    const resolved = wiringFor(graph, node.id)
    const sampler = node.wiringMode === 'explicit' ? resolved.sampler : undefined
    const wiring = sampler ? { components: resolved.components, sampler: sampler.method } : undefined
    const steps = Number(sampler?.steps ?? node.draft.steps)
    const seed = Number(sampler?.seed ?? node.draft.seed)
    if (node.kind === 'video') {
      const { draft } = node
      const model = selectedH3Model(node)
      const operation = resolved.firstFrame && draft.operation === 'video.text_to_video@1'
        ? 'video.image_to_video@1' : draft.operation
      const inputs = operation === 'video.image_to_video@1'
        ? { first_frame: resolved.firstFrame ? '' : draft.firstFrame }
        : operation === 'video.first_last_frame@1'
          ? { first_frame: resolved.firstFrame ? '' : draft.firstFrame, last_frame: draft.lastFrame || '' }
          : operation === 'video.ref_to_video@1'
            ? {
                ...(draft.refImages?.length ? { ref_images: draft.refImages } : {}),
                ...(draft.refAudios?.length ? { ref_audios: draft.refAudios } : {}),
                ...(draft.refVideos?.length ? { ref_videos: draft.refVideos } : {}),
              }
            : {}
      return model ? {
        model_digest: model.model_digest, profile_id: model.profile_id, operation,
        inputs,
        params: {
          prompt: draft.prompt, width: Number(draft.width), height: Number(draft.height), frames: Number(draft.frames),
          steps, seed, fps: { numerator: 24, denominator: 1 },
        },
        ...(wiring && { wiring: { ...wiring, ...(draft.vramBudgetGib && { vram_budget_gib: draft.vramBudgetGib }) } }),
      } : undefined
    }
    const { draft } = node
    const chosen = connectedModel(node)?.model
    return {
      prompt: draft.prompt, width: Number(draft.width), height: Number(draft.height), steps, seed,
      offload_to_cpu: draft.offload_to_cpu,
      ...(draft.refImages?.length ? { ref_images: draft.refImages } : {}),
      ...(wiring && { wiring: { ...wiring, ...(draft.weight_storage && { weight_storage: draft.weight_storage }) } }),
      ...(chosen && chosen !== modelId && !wiring ? { plugin_id: chosen.slice('plugin:'.length) } : {}),
    }
  }

  function planSubmission(node: ImageNode | VideoNode): Submission | undefined {
    const generation = generationRequest(node)
    if (!generation) return
    const destination = { body: JSON.stringify(generation), key: crypto.randomUUID(), nodeId: node.id }
    const input = node.kind === 'video' && wiringFor(graph, node.id).firstFrame
    if (!input) return destination
    const imageRequest = generationRequest(input)
    const previous = runtime.runs.find((run) => run.id === input.runId && run.status === 'succeeded'
      && run.report?.output_sha256 && sameImageRequest(run.request, imageRequest))
    return {
      nodeId: input.id, key: crypto.randomUUID(), body: JSON.stringify(imageRequest),
      next: destination, sourceRunId: previous?.id,
    }
  }

  function checkpoint(submission: Submission | null) {
    writeLocal(submissionKey, submission)
    setPending(submission)
  }

  function observeRun(nodeId: string, run: Run) {
    runtime.setRuns((current) => {
      const known = current.find((item) => item.id === run.id)
      const latest = known && known.status !== 'running' && run.status === 'running' ? known : run
      return [latest, ...current.filter((item) => item.id !== run.id)]
    })
    setGraph((current) => {
      const node = current.nodes.find((item) => item.id === nodeId)
      return node?.kind === 'video' ? updateVideo(current, nodeId, { runId: run.id })
        : node?.kind === 'image' ? updateImage(current, nodeId, { runId: run.id }) : current
    })
    runtime.setSelectedRunId(run.id)
  }

  async function runNode(node: ImageNode | VideoNode) {
    if (!allowed(node) || submissionLock.current) return
    const submission = pending ?? planSubmission(node)
    if (!submission) return
    submissionLock.current = true
    checkpoint(submission)
    setSubmittingNode(node.id)
    setSubmitError(null)
    try {
      await executeSubmission<Run>(submission, checkpoint, observeRun)
      checkpoint(null)
    } catch (error) {
      if (error instanceof RequestError && error.status >= 400 && error.status < 500 && error.status !== 408) {
        checkpoint(null)
        setSubmitError({ nodeId: node.id, message: errorText(error) })
        if (error.status === 409) { void runtime.loadCatalog(); void runtime.loadPlugins() }
      } else {
        setSubmitError({ nodeId: node.id, message: errorText(error) + '。可确认上次提交，继续同一任务。' })
      }
      await runtime.loadRuns()
    } finally {
      submissionLock.current = false
      setSubmittingNode(null)
    }
  }

  function submit(event: FormEvent<HTMLFormElement>, node: ImageNode | VideoNode) {
    event.preventDefault()
    void runNode(node)
  }

  function addNode(kind: WorkflowKind, draft?: Draft | VideoDraft, position?: { x: number; y: number }) {
    const { x, y } = viewportCenter.current
    const offset = ((graph.nodes.length % 4) - 1) * 26
    const node = makeNode(kind, crypto.randomUUID(), position ?? { x: x - 130 + offset, y: y - 90 + offset }, draft)
    setGraph((current) => ({ ...current, nodes: [...current.nodes, node] }))
    setSelectedNodeId(node.id)
    setView('create')
  }

  function reuse(run: Run) {
    const req = run.request
    if (req?.wiring) {
      const { wiring } = req
      const video = 'operation' in req
      const params = video ? req.params : req
      const position = { x: viewportCenter.current.x - 430, y: viewportCenter.current.y - 170 }
      const branch = addBuiltinGraph({ version: 2, nodes: [], edges: [] }, video ? 'h3-12gb' : 'z-image', position,
        [{ family: video ? 'h3' : 'z-image', components: wiring.components }])
      const target = branch.nodes.find((n) => n.kind === 'video' || n.kind === 'image')!
      for (const node of branch.nodes) {
        if (node.kind === 'sampler') {
          node.method = wiring.sampler === 'heun' ? 'heun' : 'euler'
          node.steps = String(params.steps)
          node.seed = String(params.seed)
        } else if (node.kind === 'image' || node.kind === 'video') {
          Object.assign(node.draft, {
            prompt: params.prompt, width: String(params.width), height: String(params.height),
            steps: String(params.steps), seed: String(params.seed),
          })
          if (node.kind === 'video' && video) Object.assign(node.draft, {
            frames: String(req.params.frames), operation: req.operation, firstFrame: req.inputs.first_frame ?? '',
            modelDigest: req.model_digest, profileId: req.profile_id, vramBudgetGib: wiring.vram_budget_gib,
          })
          if (node.kind === 'image' && !video) {
            node.draft.offload_to_cpu = req.offload_to_cpu
            node.draft.weight_storage = wiring.weight_storage
          }
        }
      }
      setGraph((g) => ({ ...g, nodes: [...g.nodes, ...branch.nodes], edges: [...g.edges, ...branch.edges] }))
      setSelectedNodeId(target.id)
      setSubmitError(null)
      setView('create')
      return
    }
    if (req && 'operation' in req) {
      const { prompt, width, height, frames, steps, seed } = req.params
      const draft = asVideoDraft({
        prompt, width: String(width), height: String(height), frames: String(frames), steps: String(steps),
        seed: String(seed), operation: req.operation, firstFrame: req.inputs.first_frame ?? '',
        modelDigest: req.model_digest, profileId: req.profile_id,
      })
      const available = graph.nodes.filter((item) => item.kind === 'video' && !item.groupId && item.wiringMode !== 'explicit' && !wiringFor(graph, item.id).firstFrame)
      const node = available.find((item) => item.id === selectedNodeId) ?? available[0]
      if (node) {
        setGraph((current) => updateVideo(current, node.id, { draft }))
        setSelectedNodeId(node.id)
        setView('create')
      } else addNode('video', draft)
      setSubmitError(null)
      return
    }
    const generation = run.report?.generation ?? req
    if (!generation) return
    const draft = asDraft({
      ...generation, width: String(generation.width), height: String(generation.height),
      steps: String(generation.steps), seed: String(generation.seed),
      offload_to_cpu: run.report?.offload_to_cpu ?? req?.offload_to_cpu,
    })
    const available = graph.nodes.filter((node) => node.kind === 'image' && !node.groupId && node.wiringMode !== 'explicit')
    const image = available.find((node) => node.id === selectedNodeId) ?? available[0]
    const savedModel = pluginModel(req?.plugin_id) ?? modelId
    const { x, y } = viewportCenter.current
    const target = image ?? makeNode('image', crypto.randomUUID(), { x: x - 90, y: y - 90 }, draft)
    const attached = connectedModel(target)
    const matching = attached?.model === savedModel ? attached
      : graph.nodes.find((node) => node.kind === 'model' && node.model === savedModel)
    const source = matching ?? makeNode('model', crypto.randomUUID(), { x: target.x - 320, y: target.y + 24 })
    setGraph((current) => {
      const next = image ? updateImage(current, target.id, { draft }) : { ...current, nodes: [...current.nodes, target] }
      if (attached?.id === source.id) return next
      const withSource = matching ? next : selectModel({ ...next, nodes: [...next.nodes, source] }, source.id, savedModel)
      return connect(withSource, { nodeId: source.id, portId: 'model' }, { nodeId: target.id, portId: 'model' })
    })
    setSelectedNodeId(target.id)
    setView('create')
    setSubmitError(null)
  }

  const onViewportChange = useCallback((center: { x: number; y: number }) => {
    viewportCenter.current = center
  }, [])

  function onConnect(source: WorkflowEndpoint, target: WorkflowEndpoint) {
    const issue = connectError(graph, source, target)
    setGraphMessage(issue ?? '')
    if (!issue) setGraph((current) => connect(current, source, target))
  }

  function duplicateNode(node: WorkflowNode) {
    if (node.kind === 'group') {
      setGraph((current) => duplicateGroup(current, node.id, { x: node.x + 40, y: node.y + 40 }))
      return
    }
    const id = crypto.randomUUID()
    setGraph((current) => {
      const source = current.nodes.find((item) => item.id === node.id)
      if (!source) return current
      const occupied = new Set(current.nodes.map(({ x, y }) => `${x},${y}`))
      let x = source.x + 32
      let y = source.y + 32
      for (let step = 0; step < current.nodes.length && occupied.has(`${x},${y}`); step++) {
        x += 32
        y += 32
      }
      return { ...current, nodes: [...current.nodes, copyNode(source, id, { x, y })] }
    })
    setSelectedNodeId(id)
  }

  function canDeleteNode(node: WorkflowNode) {
    if (node.kind === 'group') return graph.nodes.filter((member) => member.groupId === node.id).every(canDeleteNode)
    return pendingTarget !== node.id && pending?.nodeId !== node.id && submittingNode !== node.id
      && !((node.kind === 'image' || node.kind === 'video') && runtime.runs.some((run) => run.id === node.runId && run.status === 'running'))
  }

  function deleteNode(node: WorkflowNode) {
    if (!canDeleteNode(node)) return
    setGraph((current) => removeNode(current, node.id))
    setSelectedNodeId((current) => current === node.id ? null : current)
    setSubmitError((current) => current?.nodeId === node.id ? null : current)
  }

  function modelResources(models: CatalogModel[] | null = runtime.catalog) {
    return (models ?? []).filter((model) => model.ready && model.components).map((model) => ({
      family: model.model_id === modelId ? 'z-image' as const : 'h3' as const, components: model.components!,
    }))
  }

  async function insertPreset(point: { x: number; y: number }) {
    let models = runtime.catalog
    if (modelResources(models).length < 2) {
      try {
        models = await request<CatalogModel[]>('/models')
        runtime.setCatalog(models)
        runtime.setH3ModelsError('')
      } catch (error) {
        setGraphMessage(errorText(error))
      }
    }
    setGraph((g) => addBuiltinGraph(g, 'z-image-h3', point, modelResources(models)))
  }

  const visible = canvasGraph(graph)
  const anyModelReady = runtime.modelReady
    || Boolean(runtime.h3Models?.some((model) => model.ready))
    || Boolean(runtime.plugins?.some((plugin) => plugin.enabled && plugin.available))
  const needsModelSetup = runtime.settings !== null && !runtime.settingsError && !anyModelReady

  return <main className="workflow-app" aria-label="PlinthArc">
    <WorkflowCanvas
      nodes={visible.nodes} edges={visible.edges}
      library={{
        templates: graph.templates ?? [],
        onAddPreset: (point) => void insertPreset(point),
        onAddComponent: (family, role, point) => {
          const digest = modelResources().find((entry) => entry.family === family)?.components[role]
          const node = makeComponent(family, role, crypto.randomUUID(), point, digest)
          setGraph((g) => ({ ...g, nodes: [...g.nodes, node] }))
        },
        onAddSampler: (family, point) => {
          const node = makeSampler(family, crypto.randomUUID(), point)
          setGraph((g) => ({ ...g, nodes: [...g.nodes, node] }))
        },
        onInsertTemplate: (id, point) => setGraph((g) => addSavedGroup(g, id, point)),
        canGroup: (ids) => ids.every((id) => graph.nodes.some((n) => n.id === id && !n.groupId && (n.kind !== 'group' || ids.length === 1))),
        onSaveSelection: (ids, name) => setGraph((g) => {
          if (ids.length === 1 && g.nodes.some((n) => n.id === ids[0] && n.kind === 'group')) return saveGroup(g, ids[0], name)
          const grouped = groupNodes(g, ids, name)
          const group = grouped.nodes.find((n) => n.kind === 'group' && !g.nodes.some((old) => old.id === n.id))
          return group ? saveGroup(grouped, group.id) : g
        }),
      }}
      selectedId={selectedNodeId}
      renderNode={(node) => renderWorkflowNode(node, {
        graph,
        settings: runtime.settings,
        catalog: runtime.catalog,
        h3Models: runtime.h3Models,
        h3ModelsError: runtime.h3ModelsError,
        plugins: runtime.plugins,
        pluginsError: runtime.pluginsError,
        runs: runtime.runs,
        modelOptions: runtime.modelOptions,
        modelReady: runtime.modelReady,
        generationReady: runtime.generationReady,
        submittingNode,
        pendingTarget,
        submitError,
        connectedModel,
        isModelReady,
        selectedH3Model,
        nodeIssue,
        allowed,
        onSelectModel: (nodeId, model) => {
          setGraph((current) => selectModel(current, nodeId, model))
          if (graph.edges.some((edge) => edge.source.nodeId === nodeId && edge.target.nodeId === submitError?.nodeId)) {
            setSubmitError(null)
          }
        },
        onOpenSettings: () => setSettingsOpen(true),
        onPatchComponent: (nodeId, patch) => setGraph((current) => ({
          ...current,
          nodes: current.nodes.map((existing) => existing.id === nodeId && existing.kind === 'component'
            ? { ...existing, ...patch } : existing),
        })),
        onPatchSampler: (nodeId, patch) => setGraph((current) => ({
          ...current,
          nodes: current.nodes.map((existing) => existing.id === nodeId && existing.kind === 'sampler'
            ? { ...existing, ...patch } : existing),
        })),
        onToggleGroup: (groupId) => setGraph((current) => toggleGroup(current, groupId)),
        onRenameGroup: (groupId, name) => setGraph((current) => renameGroup(current, groupId, name)),
        onSetGroupColor: (groupId, color) => setGraph((current) => setGroupColor(current, groupId, color)),
        onUngroup: (groupId) => setGraph((current) => ungroupNodes(current, [groupId])),
        onUpdateImage: (nodeId, draft) => setGraph((current) => updateImage(current, nodeId, { draft })),
        onUpdateVideo: (nodeId, draft) => {
          setGraph((current) => {
            const next = updateVideo(current, nodeId, { draft })
            if (!draft.modelDigest || !draft.profileId) return next
            const target = next.nodes.find((n): n is VideoNode => n.id === nodeId && n.kind === 'video')
            if (target?.wiringMode !== 'explicit') return next
            const chosen = runtime.h3Models?.find((m) => m.model_digest === draft.modelDigest && m.profile_id === draft.profileId)
            if (!chosen?.components) return next
            const wiredSourceIds = new Set(next.edges.filter((e) => e.target.nodeId === nodeId).map((e) => e.source.nodeId))
            return {
              ...next,
              nodes: next.nodes.map((n) => {
                if (n.kind !== 'component' || !wiredSourceIds.has(n.id)) return n
                const digest = chosen.components?.[n.role]
                return digest ? { ...n, digest } : n
              }),
            }
          })
          setSubmitError((current) => current?.nodeId === nodeId ? null : current)
        },
        onSubmit: submit,
        onRunNode: (target) => { void runNode(target) },
        onRefreshModels: () => { void runtime.loadCatalog() },
        onOpenResult: (runId) => { runtime.setSelectedRunId(runId); setView('history') },
      })}
      onSelect={setSelectedNodeId} onViewportChange={onViewportChange}
      onAddNode={(kind, position) => addNode(kind, undefined, position)}
      onCopyNode={duplicateNode} onDeleteNode={deleteNode} canDeleteNode={canDeleteNode}
      onTogglePositionLock={(id) => setGraph((current) => ({
        ...current,
        nodes: current.nodes.map((node) => node.id === id ? { ...node, positionLocked: !node.positionLocked } : node),
      }))}
      onMove={(id, point) => setGraph((current) => moveNode(current, id, point))}
      onMoveNodes={(positions) => setGraph((current) => moveNodes(current, positions))}
      onGroupSelected={(ids) => {
        setGraph((current) => {
          const next = groupNodes(current, ids, undefined, { collapsed: false })
          return next
        })
      }}
      onUngroupSelected={(ids) => {
        setGraph((current) => ungroupNodes(current, ids))
        setSelectedNodeId(null)
      }}
      onCopyNodes={(ids) => {
        let lastCreated: string | null = null
        setGraph((current) => {
          const { graph: next, newIds } = duplicateNodes(current, ids)
          lastCreated = newIds.at(-1) ?? null
          return next
        })
        if (lastCreated) setSelectedNodeId(lastCreated)
      }}
      onDeleteNodes={(ids) => {
        setGraph((current) => removeNodes(current, ids))
        setSelectedNodeId((current) => (current && ids.includes(current) ? null : current))
        setSubmitError((current) => (current && ids.includes(current.nodeId) ? null : current))
      }}
      onConnect={onConnect}
      onRemoveEdge={(id) => setGraph((current) => ({ ...current, edges: current.edges.filter((edge) => edge.id !== id) }))}
      empty={<div className="ui-empty"><p className="ui-empty__desc">右键画布或点击左侧加号添加节点。</p></div>}
    />
    <WorkflowToolbar view={view} onChangeView={setView}
      onOpenSettings={() => setSettingsOpen(true)}
      onOpenPlugins={(trigger) => { pluginTrigger.current = trigger; setPluginsOpen(true); void runtime.loadPlugins() }}
      onAddNode={(kind) => addNode(kind)} />
    {view === 'history' && <HistoryPanel
      runs={runtime.runs} selectedId={runtime.selectedRunId} refreshing={runtime.refreshing}
      onSelect={runtime.setSelectedRunId} onRefresh={() => void runtime.loadRuns()}
      onReuse={reuse} onClose={() => setView('create')} />}
    {graphMessage && <div className="workflow-connection-notice"><Notice>{graphMessage}
      <button type="button" className="ui-btn ui-btn--link" onClick={() => setGraphMessage('')}>关闭</button></Notice></div>}
    {runtime.connectionMessage && <div className="workflow-connection-notice"><Notice>{runtime.connectionMessage}
      <button type="button" className="link-button ui-btn ui-btn--link" disabled={runtime.refreshing}
        onClick={() => { void runtime.loadSettings(); void runtime.loadRuns() }}>重试连接</button>
    </Notice></div>}
    {settingsOpen && <SettingsDialog
      initial={runtime.settings ?? defaultSettings}
      needsModelSetup={needsModelSetup}
      theme={runtime.theme}
      onThemeChange={runtime.changeTheme}
      onModelsChanged={() => {
        setSubmitError(null)
        void runtime.loadSettings()
        void runtime.loadCatalog()
        void runtime.loadPlugins()
      }}
      onClose={() => setSettingsOpen(false)}
      onSaved={(saved) => { runtime.setSettings(saved); runtime.setSettingsError(''); setSubmitError(null); void runtime.loadCatalog() }} />}
    {pluginsOpen && <PluginManager plugins={runtime.plugins} loading={runtime.pluginsLoading} loadError={runtime.pluginsError}
      onRefresh={() => void runtime.loadPlugins()}
      onUpsert={(saved) => {
        runtime.setPlugins((current) => [...(current ?? []).filter((plugin) => plugin.id !== saved.id), saved])
        void runtime.loadPlugins()
      }}
      onRemove={(id) => {
        runtime.setPlugins((current) => current?.filter((plugin) => plugin.id !== id) ?? null)
        void runtime.loadPlugins()
      }}
      onClose={() => { setPluginsOpen(false); pluginTrigger.current?.focus({ preventScroll: true }) }} />}
  </main>
}
