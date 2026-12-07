import { AudioLines, Box, Cpu, Film, Sparkles, Type } from 'lucide-react'
import { WorkspaceSelect } from '../WorkspaceSelect'
import { familyLabels } from '../WorkflowLibrary'
import { roleLabels, type ComponentNode, type ComponentRole } from '../workflow'

export type ResourceModel = {
  model_id: string
  components?: Readonly<Record<string, string>>
  component_names?: Readonly<Record<string, string>>
  operations: readonly string[]
  ready: boolean
}

const roleMeta: Record<ComponentRole, { tag: string; tone: string; icon: typeof Box }> = {
  diffusion_model: { tag: 'DIT / UNET', tone: 'indigo', icon: Cpu },
  text_encoder: { tag: 'TEXT ENC', tone: 'sky', icon: Type },
  embeddings_connectors: { tag: 'CLIP PROJ', tone: 'amber', icon: Sparkles },
  video_vae: { tag: 'VIDEO VAE', tone: 'emerald', icon: Film },
  audio_vae: { tag: 'AUDIO VAE', tone: 'rose', icon: AudioLines },
  vae: { tag: 'IMAGE VAE', tone: 'emerald', icon: Box },
}

function resourceOptions(node: ComponentNode, models: readonly ResourceModel[]) {
  const byDigest = new Map<string, { value: string; label: string; disabled: boolean }>()
  const operation = node.family === 'h3' ? 'video.image_to_video@1' : 'image.text_to_image@1'
  for (const model of models) {
    const digest = model.components?.[node.role]
    if (!digest || !model.operations.includes(operation)) continue
    const existing = byDigest.get(digest)
    if (!existing || (existing.disabled && model.ready)) {
      const name = model.component_names?.[node.role] || model.model_id
      byDigest.set(digest, { value: digest, label: `${name} · ${digest.slice(-10)}${model.ready ? '' : '（未就绪）'}`, disabled: !model.ready })
    }
  }
  if (node.digest && !byDigest.has(node.digest)) {
    byDigest.set(node.digest, { value: node.digest, label: `资源不可用 · ${node.digest.slice(-10)}`, disabled: true })
  }
  return [{ value: '', label: byDigest.size ? '选择资源' : '暂无已登记的兼容资源', disabled: true }, ...byDigest.values()]
}

export function ComponentWidgetNode({
  node, models, onChange,
}: {
  node: ComponentNode
  models: readonly ResourceModel[]
  onChange(patch: { digest?: string }): void
}) {
  const meta = roleMeta[node.role]
  const Icon = meta.icon
  const title = `${familyLabels[node.family]} · ${roleLabels[node.role]}`
  const choices = resourceOptions(node, models)
  const linked = Boolean(node.digest && choices.some((option) => option.value === node.digest && !option.disabled))

  return <article className={`workflow-node-content widget-card widget-card--component widget-tone--${meta.tone}`} data-linked={linked || undefined}>
    <div className="widget-aurora" aria-hidden="true" />
    <div className="workflow-node__heading widget-header" data-workflow-drag-handle>
      <span className={`widget-icon-pill widget-icon-pill--${meta.tone}`}><Icon size={14} aria-hidden="true" /></span>
      <div className="widget-title-group">
        <span className="widget-eyebrow">{familyLabels[node.family].toUpperCase()} · {meta.tag}</span>
        <h2 id={node.id + '-component-title'} className="ui-card__title widget-title">{title}</h2>
      </div>
      <div className="widget-signal-bars" aria-hidden="true" title={linked ? '权重已登记' : '未绑定权重'}>
        <i className={linked ? 'is-on' : ''} />
        <i className={linked ? 'is-on' : ''} />
        <i className={linked ? 'is-on' : ''} />
        <i className={linked ? 'is-on' : ''} />
      </div>
    </div>
    <div className="workflow-component__body widget-body ui-scroll" data-workflow-interactive>
      <div className="ui-field widget-tile" title={node.digest ? choices.find((option) => option.value === node.digest)?.label : undefined}>
        <label className="ui-label" htmlFor={node.id + '-resource'}>已登记资源</label>
        <WorkspaceSelect id={node.id + '-resource'} label={title + '资源'} compact value={node.digest}
          options={choices} disabled={!choices.some((option) => !option.disabled)} onChange={(digest) => onChange({ digest })} />
      </div>
      <div className="widget-digest-row">
        <span className={`widget-dot-indicator${linked ? ' is-ready' : ''}`} aria-hidden="true" />
        <code className="workflow-component__digest widget-hash-pill" title={node.digest || '未选择权重摘要'}>
          {node.digest ? `sha256 · ${node.digest.slice(0, 8)}…${node.digest.slice(-6)}` : '待选择已校验权重'}
        </code>
      </div>
    </div>
  </article>
}
