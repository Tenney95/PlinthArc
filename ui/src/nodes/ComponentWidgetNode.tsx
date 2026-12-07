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

const roleTone: Record<ComponentRole, string> = {
  diffusion_model: 'indigo',
  text_encoder: 'sky',
  embeddings_connectors: 'amber',
  video_vae: 'emerald',
  audio_vae: 'rose',
  vae: 'emerald',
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
  return [{ value: '', label: byDigest.size ? '选择资源' : '暂无兼容资源', disabled: true }, ...byDigest.values()]
}

export function ComponentWidgetNode({
  node, models, onChange,
}: {
  node: ComponentNode
  models: readonly ResourceModel[]
  onChange(patch: { digest?: string }): void
}) {
  const family = familyLabels[node.family]
  const accessibleTitle = `${family} · ${roleLabels[node.role]}`
  const choices = resourceOptions(node, models)
  const linked = Boolean(node.digest && choices.some((option) => option.value === node.digest && !option.disabled))
  const select = <WorkspaceSelect id={node.id + '-resource'} label={accessibleTitle + '资源'} compact value={node.digest}
    options={choices} disabled={!choices.some((option) => !option.disabled)} onChange={(digest) => onChange({ digest })} />
  const shortHash = node.digest ? `#${node.digest.slice(-6)}` : '待绑定'

  /* 1. Diffusion Model — s14 Dark Glass Bottom-Glow + Rising Curve */
  if (node.role === 'diffusion_model') {
    return <article className="workflow-node-content widget-card widget-c-s14" data-role-tone="indigo" data-linked={linked || undefined}>
      <svg className="widget-c-s14__curve" viewBox="0 0 264 110" preserveAspectRatio="none" aria-hidden="true">
        <defs>
          <linearGradient id={`${node.id}-c14`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#4f8cff" stopOpacity="0.48" />
            <stop offset="100%" stopColor="#4f8cff" stopOpacity="0" />
          </linearGradient>
        </defs>
        <path d="M 0 96 C 54 90, 92 78, 134 62 C 176 46, 212 24, 264 14 L 264 110 L 0 110 Z" fill={`url(#${node.id}-c14)`} />
        <path d="M 0 96 C 54 90, 92 78, 134 62 C 176 46, 212 24, 264 14" fill="none" stroke="#6aa2ff" strokeWidth="1.8" />
      </svg>
      <div className="widget-c-s14__head" data-workflow-drag-handle>
        <span className="widget-c-s14__badge">{family} · DiT</span>
        <h2 id={node.id + '-component-title'} className="widget-c-s14__title">扩散模型</h2>
      </div>
      <div className="widget-c-s14__dock" data-workflow-interactive>
        <div className="widget-c-s14__pill">{select}</div>
        <span className="widget-c-s14__hash">{shortHash}</span>
      </div>
    </article>
  }

  /* 2. Text Encoder — s07 Crisp Porcelain White Editorial Card */
  if (node.role === 'text_encoder') {
    return <article className="workflow-node-content widget-card widget-c-s07" data-role-tone="sky" data-linked={linked || undefined}>
      <div className="widget-c-s07__top" data-workflow-drag-handle>
        <div className="widget-c-s07__meta">
          <span>TEXT ENCODER</span>
          <span>{family}</span>
        </div>
        <h2 id={node.id + '-component-title'} className="widget-c-s07__word">文本编码器</h2>
        <p className="widget-c-s07__phonetic">/semantic · prompt → tokens/</p>
      </div>
      <div className="widget-c-s07__bar" data-workflow-interactive>
        <div className="widget-c-s07__picker">{select}</div>
        <span className="widget-c-s07__dot" title={shortHash} />
      </div>
    </article>
  }

  /* 3. ClipProj — s06 Vivid Solar Orange + s11 Jet-Black Split Dock */
  if (node.role === 'embeddings_connectors') {
    return <article className="workflow-node-content widget-card widget-c-s11split" data-role-tone="amber" data-linked={linked || undefined}>
      <div className="widget-c-s11split__top" data-workflow-drag-handle>
        <div className="widget-c-s11split__copy">
          <span className="widget-c-s11split__eyebrow">{family} · PROJECTION</span>
          <h2 id={node.id + '-component-title'} className="widget-c-s11split__title">ClipProj 投影</h2>
        </div>
        <svg className="widget-c-s11split__dots" viewBox="0 0 46 38" width="46" height="38" aria-hidden="true">
          <circle cx="10" cy="10" r="4.5" fill="#fff" />
          <circle cx="24" cy="8" r="3.2" fill="rgba(255,255,255,0.65)" />
          <circle cx="18" cy="22" r="5" fill="#fff" />
          <circle cx="34" cy="18" r="4" fill="none" stroke="#fff" strokeWidth="1.6" />
          <circle cx="30" cy="30" r="3.5" fill="#fff" />
        </svg>
      </div>
      <div className="widget-c-s11split__dock" data-workflow-interactive>
        <div className="widget-c-s11split__picker">{select}</div>
        <span className="widget-c-s11split__hash">{shortHash}</span>
      </div>
    </article>
  }

  /* 4. Audio VAE — s02 Vivid Rose-Pink to Ice Aurora Frosted Glass */
  if (node.role === 'audio_vae') {
    return <article className="workflow-node-content widget-card widget-c-s02pink" data-role-tone="rose" data-linked={linked || undefined}>
      <div className="widget-c-s02__head" data-workflow-drag-handle>
        <div>
          <span className="widget-c-s02__eyebrow">{family} · 32kHz</span>
          <h2 id={node.id + '-component-title'} className="widget-c-s02__title">音频 VAE</h2>
        </div>
        <div className="widget-c-s02pink__orb" aria-hidden="true">
          <i /><i /><i /><i /><i />
        </div>
      </div>
      <div className="widget-c-s02__bar" data-workflow-interactive>
        <div className="widget-c-s02__picker">{select}</div>
        <span className="widget-c-s02__hash">{shortHash}</span>
      </div>
    </article>
  }

  /* 5. Video / Image VAE — s02 Luminous Mint-to-Ice Aurora Frosted Glass */
  return <article className="workflow-node-content widget-card widget-c-s02mint"
    data-role-tone={roleTone[node.role]} data-linked={linked || undefined}>
    <div className="widget-c-s02__head" data-workflow-drag-handle>
      <div>
        <span className="widget-c-s02__eyebrow">{family} · LATENT</span>
        <h2 id={node.id + '-component-title'} className="widget-c-s02__title">{node.role === 'video_vae' ? '视频 VAE' : '图像 VAE'}</h2>
      </div>
      <div className="widget-c-s02mint__grid" aria-hidden="true">
        <i /><i className="is-lit" /><i /><i />
        <i className="is-lit" /><i /><i className="is-lit" /><i />
      </div>
    </div>
    <div className="widget-c-s02__bar" data-workflow-interactive>
      <div className="widget-c-s02__picker">{select}</div>
      <span className="widget-c-s02__hash">{shortHash}</span>
    </div>
  </article>
}
