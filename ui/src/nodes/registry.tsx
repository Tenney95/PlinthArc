import type { FormEvent, ReactNode } from 'react'
import { Status } from '../components/Feedback'
import type { Plugin } from '../PluginManager'
import type { CatalogModel, Run, Settings } from '../types'
import {
  groupTargets, modelId, sourceNode, wiringError, wiringFor,
  type ComponentNode, type Draft, type GroupNode, type H3Model, type ImageNode,
  type ModelChoice, type ModelNode, type SamplerNode, type VideoDraft, type VideoNode,
  type Workflow, type WorkflowNode,
} from '../workflow'
import { ComponentWidgetNode } from './ComponentWidgetNode'
import { GroupWidgetNode } from './GroupWidgetNode'
import { ImageWidgetNode } from './ImageWidgetNode'
import { ModelWidgetNode } from './ModelWidgetNode'
import { AudioPreviewWidgetNode, ImagePreviewWidgetNode, VideoPreviewWidgetNode } from './PreviewWidgetNodes'
import { SamplerWidgetNode } from './SamplerWidgetNode'
import { VideoWidgetNode } from './VideoWidgetNode'

export type NodeRenderContext = {
  graph: Workflow
  settings: Settings | null
  catalog: CatalogModel[] | null
  h3Models: H3Model[] | null
  h3ModelsError: string
  plugins: Plugin[] | null
  pluginsError: string
  runs: Run[]
  modelOptions: readonly { value: ModelChoice; label: string }[]
  modelReady: boolean
  generationReady: boolean
  submittingNode: string | null
  pendingTarget?: string
  submitError: { nodeId: string; message: string } | null
  connectedModel(node: Pick<ImageNode, 'id'>): ModelNode | undefined
  isModelReady(node: ModelNode): boolean
  selectedH3Model(node: VideoNode): CatalogModel | undefined
  nodeIssue(node: ImageNode | VideoNode): string
  allowed(node: ImageNode | VideoNode): boolean
  onSelectModel(nodeId: string, model: ModelChoice): void
  onOpenSettings(): void
  onPatchComponent(nodeId: string, patch: { digest?: string }): void
  onPatchSampler(nodeId: string, patch: { method?: SamplerNode['method']; steps?: string; seed?: string }): void
  onToggleGroup(groupId: string): void
  onRenameGroup(groupId: string, name: string): void
  onSetGroupColor(groupId: string, color: string): void
  onUngroup(groupId: string): void
  onUpdateImage(nodeId: string, draft: Draft): void
  onUpdateVideo(nodeId: string, draft: Partial<VideoDraft>): void
  onSubmit(event: FormEvent<HTMLFormElement>, node: ImageNode | VideoNode): void
  onRunNode(node: ImageNode | VideoNode): void
  onRefreshModels(): void
  onOpenResult(runId: string | null): void
}

export type NodeDefinition<T extends WorkflowNode> = {
  kind: T['kind']
  label: string
  render(node: T, ctx: NodeRenderContext): ReactNode
}

type NodeRegistryMap = {
  [K in WorkflowNode['kind']]: NodeDefinition<Extract<WorkflowNode, { kind: K }>>
}

export const nodeRegistry: NodeRegistryMap = {
  model: {
    kind: 'model',
    label: '模型节点',
    render(node, ctx) {
      return <ModelWidgetNode
        node={node}
        modelOptions={ctx.modelOptions}
        ready={ctx.isModelReady(node)}
        loadingPlugins={ctx.plugins === null && !ctx.pluginsError}
        onSelectModel={(model) => ctx.onSelectModel(node.id, model)}
        onOpenSettings={ctx.onOpenSettings}
      />
    },
  },
  component: {
    kind: 'component',
    label: '组件节点',
    render(node, ctx) {
      return <ComponentWidgetNode
        node={node}
        models={ctx.catalog ?? []}
        onChange={(patch) => ctx.onPatchComponent(node.id, patch)}
      />
    },
  },
  sampler: {
    kind: 'sampler',
    label: '采样器节点',
    render(node, ctx) {
      return <SamplerWidgetNode
        node={node}
        onChange={(patch) => ctx.onPatchSampler(node.id, patch)}
      />
    },
  },
  group: {
    kind: 'group',
    label: '组合节点',
    render(node, ctx) {
      const members = ctx.graph.nodes.filter((n) => n.groupId === node.id)
      const targets = groupTargets(ctx.graph, node.id)
      const target = targets.length === 1 ? targets[0] : undefined
      const issue = target && (ctx.submitError?.nodeId === target.id ? ctx.submitError.message
        : ctx.runs.find((run) => run.id === target.runId)?.error || ctx.nodeIssue(target))
      return <GroupWidgetNode
        name={node.name}
        count={members.length}
        collapsed={node.collapsed}
        color={node.color}
        memberKinds={members.map((m) => m.kind)}
        onExpand={() => ctx.onToggleGroup(node.id)}
        onRename={(nextName) => ctx.onRenameGroup(node.id, nextName)}
        onChangeColor={(nextColor) => ctx.onSetGroupColor(node.id, nextColor)}
        onUngroup={() => ctx.onUngroup(node.id)}
        onRun={target ? () => ctx.onRunNode(target) : undefined}
        busy={!!target && !ctx.allowed(target)}
        issue={node.collapsed ? issue || undefined : undefined}
        targets={targets.length > 1 ? targets.map((item) => ({
          id: item.id,
          disabled: !ctx.allowed(item),
          label: (item.kind === 'video' ? '生成视频' : '生成图片') + ' · ' + item.draft.prompt.slice(0, 16),
          onRun: () => ctx.onRunNode(item),
        })) : undefined}
        runLabel={target && ctx.submittingNode === target.id ? '运行中'
          : target && ctx.pendingTarget === target.id ? '确认上次提交' : '运行'}
      />
    },
  },
  image: {
    kind: 'image',
    label: '图像生成节点',
    render(node, ctx) {
      const resolved = wiringFor(ctx.graph, node.id)
      const run = ctx.runs.find((item) => item.id === node.runId)
      const model = ctx.connectedModel(node)
      const issue = ctx.submitError?.nodeId === node.id ? ctx.submitError.message
        : node.wiringMode === 'explicit' ? ctx.nodeIssue(node)
          : !model ? '将模型节点的输出连到此节点。'
            : model.model !== modelId && !ctx.isModelReady(model) && (ctx.plugins !== null || ctx.pluginsError)
              ? '所选插件不可用，请在模型节点重新选择。'
              : ctx.settings && (!ctx.generationReady || (model.model === modelId && !ctx.modelReady))
                ? '请检查模型、引擎和产物目录设置。' : ''
      const linkedRefLabel = resolved.refImage?.kind === 'image'
        ? `来自图像生成 · ${resolved.refImage.draft.prompt || '待填写提示词'}`
        : resolved.refImage?.kind === 'preview-image' ? '来自图片预览节点' : undefined
      return <ImageWidgetNode
        node={node}
        wiredSampler={resolved.sampler}
        linkedRefLabel={linkedRefLabel}
        run={run}
        canSubmit={ctx.allowed(node)}
        issue={issue}
        submitting={ctx.submittingNode === node.id}
        confirming={ctx.pendingTarget === node.id}
        onDraft={(draft) => ctx.onUpdateImage(node.id, draft)}
        onSubmit={(event) => ctx.onSubmit(event, node)}
        onResult={(result) => ctx.onOpenResult(result.id)}
      />
    },
  },
  video: {
    kind: 'video',
    label: 'H3 视频生成节点',
    render(node, ctx) {
      const resolved = wiringFor(ctx.graph, node.id)
      const run = ctx.runs.find((item) => item.id === node.runId)
      const model = ctx.selectedH3Model(node)
      let issue = ''
      if (ctx.submitError?.nodeId === node.id) issue = ctx.submitError.message
      else if (run?.error) issue = run.error
      else if (ctx.h3ModelsError) issue = ctx.h3ModelsError
      else if (wiringError(ctx.graph, node)) issue = wiringError(ctx.graph, node)!
      else if (!model?.ready) issue = ctx.h3Models === null ? '正在读取 H3 模型。' : '没有可用的 H3 配置，请检查模型清单和引擎配置。'
      else if (!model.operations.includes(node.draft.operation)) issue = '当前模型配置不支持此生成方式。'
      else if (!ctx.settings?.output_dir) issue = '请在设置中选择产物目录。'
      if (!issue) issue = ctx.nodeIssue(node)
      return <VideoWidgetNode
        node={node}
        linkedFrame={resolved.firstFrame}
        wiredSampler={resolved.sampler}
        models={ctx.h3Models}
        model={model}
        run={run}
        issue={issue}
        status={run && <Status value={run.status} />}
        result={run?.status === 'succeeded'}
        submitting={ctx.submittingNode === node.id}
        confirming={ctx.pendingTarget === node.id}
        working={ctx.submittingNode === node.id || run?.status === 'running'}
        canSubmit={ctx.allowed(node)}
        showModelRefresh={Boolean(ctx.h3ModelsError || !model?.ready)}
        onDraft={(draft) => ctx.onUpdateVideo(node.id, draft)}
        onRefreshModels={ctx.onRefreshModels}
        onSubmit={(event) => ctx.onSubmit(event, node)}
        onResult={() => ctx.onOpenResult(node.runId ?? null)}
      />
    },
  },
  'preview-image': {
    kind: 'preview-image',
    label: '图片预览节点',
    render(node, ctx) {
      const src = sourceNode(ctx.graph, node.id, 'image')
      const run = src?.kind === 'image' ? ctx.runs.find((item) => item.id === src.runId) : undefined
      return <ImagePreviewWidgetNode
        upstreamRun={run}
        linkedLabel={src?.kind === 'image' ? (src.draft.prompt || '已连接图像生成') : undefined}
        onOpenHistory={(runId) => ctx.onOpenResult(runId)}
      />
    },
  },
  'preview-video': {
    kind: 'preview-video',
    label: '视频预览节点',
    render(node, ctx) {
      const src = sourceNode(ctx.graph, node.id, 'video')
      const run = src?.kind === 'video' ? ctx.runs.find((item) => item.id === src.runId) : undefined
      return <VideoPreviewWidgetNode
        upstreamRun={run}
        linkedLabel={src?.kind === 'video' ? (src.draft.prompt || '已连接 H3 视频生成') : undefined}
      />
    },
  },
  'preview-audio': {
    kind: 'preview-audio',
    label: '音频预览节点',
    render(node, ctx) {
      const src = sourceNode(ctx.graph, node.id, 'video')
      const run = src?.kind === 'video' ? ctx.runs.find((item) => item.id === src.runId) : undefined
      return <AudioPreviewWidgetNode
        upstreamRun={run}
        linkedLabel={src?.kind === 'video' ? (src.draft.prompt || '已连接 H3 音视频') : undefined}
      />
    },
  },
}

export function renderWorkflowNode(node: WorkflowNode, ctx: NodeRenderContext): ReactNode {
  switch (node.kind) {
    case 'model': return nodeRegistry.model.render(node, ctx)
    case 'component': return nodeRegistry.component.render(node, ctx)
    case 'sampler': return nodeRegistry.sampler.render(node, ctx)
    case 'group': return nodeRegistry.group.render(node, ctx)
    case 'image': return nodeRegistry.image.render(node, ctx)
    case 'video': return nodeRegistry.video.render(node, ctx)
    case 'preview-image': return nodeRegistry['preview-image'].render(node, ctx)
    case 'preview-video': return nodeRegistry['preview-video'].render(node, ctx)
    case 'preview-audio': return nodeRegistry['preview-audio'].render(node, ctx)
  }
}

export type { GroupNode }
