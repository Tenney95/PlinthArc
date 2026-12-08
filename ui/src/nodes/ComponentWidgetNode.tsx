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

  /* 2. Text Encoder — Semantic Attention & Embedding Stream Background */
  if (node.role === 'text_encoder') {
    return <article className="workflow-node-content widget-card widget-c-s07" data-role-tone="sky" data-linked={linked || undefined}>
      <svg className="widget-c-wave-bg widget-bg-text" viewBox="0 0 264 152" preserveAspectRatio="none" aria-hidden="true">
        <defs>
          <linearGradient id={`${node.id}-tx`} x1="0" y1="0" x2="1" y2="0.8">
            <stop offset="0%" stopColor="#93c5fd" stopOpacity="0.16" />
            <stop offset="55%" stopColor="#818cf8" stopOpacity="0.32" />
            <stop offset="100%" stopColor="#c4b5fd" stopOpacity="0.46" />
          </linearGradient>
        </defs>
        {/* Subtle prompt text-line bars on left */}
        <g className="widget-bg-text__lines" fill="currentColor" opacity="0.09">
          <rect x="14" y="96" width="54" height="4" rx="2" />
          <rect x="14" y="108" width="76" height="4" rx="2" />
          <rect x="14" y="120" width="42" height="4" rx="2" />
        </g>
        {/* Flowing attention arcs converging into embedding vector column */}
        <path className="widget-bg-text__arc widget-bg-text__arc--1" d="M 76 98 C 128 98, 152 64, 214 54" fill="none" stroke={`url(#${node.id}-tx)`} strokeWidth="1.6" strokeLinecap="round" />
        <path className="widget-bg-text__arc widget-bg-text__arc--2" d="M 96 110 C 142 110, 166 86, 214 82" fill="none" stroke={`url(#${node.id}-tx)`} strokeWidth="1.6" strokeLinecap="round" />
        <path className="widget-bg-text__arc widget-bg-text__arc--3" d="M 64 122 C 122 122, 162 112, 214 110" fill="none" stroke={`url(#${node.id}-tx)`} strokeWidth="1.6" strokeLinecap="round" />
        {/* Embedding vector lattice on right */}
        <g className="widget-bg-text__nodes" fill="#93c5fd">
          <circle cx="218" cy="54" r="3" opacity="0.42" />
          <circle cx="234" cy="54" r="2.2" opacity="0.24" />
          <circle cx="218" cy="82" r="3.4" opacity="0.52" />
          <circle cx="234" cy="82" r="2.2" opacity="0.3" />
          <circle cx="218" cy="110" r="3" opacity="0.4" />
          <circle cx="234" cy="110" r="2.2" opacity="0.22" />
        </g>
      </svg>
      <div className="widget-c-s07__head" data-workflow-drag-handle>
        <div className="widget-c-s07__copy">
          <span className="widget-c-s07__eyebrow">{family} · SEMANTIC</span>
          <h2 id={node.id + '-component-title'} className="widget-c-s07__word">文本编码器</h2>
        </div>
        <span className="widget-c-s07__glyph" aria-hidden="true">Aa</span>
      </div>

      <div className="widget-c-s07__tokens" data-workflow-drag-handle aria-hidden="true">
        <span>[CLS]</span>
        <span className="is-lit">prompt</span>
        <span>→</span>
        <span className="is-lit">vec</span>
        <span>768d</span>
      </div>

      <div className="widget-c-s07__bar" data-workflow-interactive>
        <div className="widget-c-s07__picker">{select}</div>
        <span className="widget-c-s07__hash">{shortHash}</span>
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

  /* 4. Audio VAE — Dual Harmonic 32kHz Acoustic Wave Background */
  if (node.role === 'audio_vae') {
    return <article className="workflow-node-content widget-card widget-c-s02pink" data-role-tone="rose" data-linked={linked || undefined}>
      <svg className="widget-c-wave-bg widget-bg-audio" viewBox="0 0 264 152" preserveAspectRatio="none" aria-hidden="true">
        <defs>
          <linearGradient id={`${node.id}-aw1`} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#d8c8ff" stopOpacity="0.18" />
            <stop offset="100%" stopColor="#b19cf9" stopOpacity="0.34" />
          </linearGradient>
          <linearGradient id={`${node.id}-aw2`} x1="0" y1="0" x2="1" y2="0">
            <stop offset="0%" stopColor="#e9d5ff" stopOpacity="0.12" />
            <stop offset="50%" stopColor="#c4b5fd" stopOpacity="0.55" />
            <stop offset="100%" stopColor="#a78bfa" stopOpacity="0.14" />
          </linearGradient>
        </defs>
        {/* Soft harmonic envelope ribbon */}
        <path className="widget-bg-audio__ribbon" d="M 0 108 Q 33 78, 66 104 T 132 98 T 198 106 T 264 94 L 264 152 L 0 152 Z" fill={`url(#${node.id}-aw1)`} />
        {/* Crisp 32kHz dual sine acoustic curves */}
        <path className="widget-bg-audio__sine widget-bg-audio__sine--1" d="M 0 102 Q 22 72, 44 102 T 88 102 T 132 102 T 176 102 T 220 102 T 264 102" fill="none" stroke={`url(#${node.id}-aw2)`} strokeWidth="1.6" />
        <path className="widget-bg-audio__sine widget-bg-audio__sine--2" d="M 0 108 Q 33 130, 66 108 T 132 108 T 198 108 T 264 108" fill="none" stroke={`url(#${node.id}-aw2)`} strokeWidth="1.2" opacity="0.65" />
      </svg>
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

  /* 5. Video / Image VAE — Spatial-Temporal Latent Frame Stack Background */
  return <article className="workflow-node-content widget-card widget-c-s02mint"
    data-role-tone={roleTone[node.role]} data-linked={linked || undefined}>
    <svg className="widget-c-wave-bg widget-bg-vae" viewBox="0 0 264 152" preserveAspectRatio="none" aria-hidden="true">
      <defs>
        <linearGradient id={`${node.id}-vf`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#99f6e4" stopOpacity="0.22" />
          <stop offset="100%" stopColor="#5eead4" stopOpacity="0.06" />
        </linearGradient>
      </defs>
      {/* Layered spatial-temporal latent video frames */}
      <g className="widget-bg-vae__layer widget-bg-vae__layer--3">
        <rect x="136" y="42" width="110" height="64" rx="10" fill={`url(#${node.id}-vf)`} stroke="rgba(204,251,241,0.18)" strokeWidth="1" />
      </g>
      <g className="widget-bg-vae__layer widget-bg-vae__layer--2">
        <rect x="116" y="58" width="116" height="68" rx="10" fill={`url(#${node.id}-vf)`} stroke="rgba(204,251,241,0.22)" strokeWidth="1" />
      </g>
      <g className="widget-bg-vae__layer widget-bg-vae__layer--1">
        <rect x="96" y="74" width="122" height="70" rx="10" fill={`url(#${node.id}-vf)`} stroke="rgba(204,251,241,0.28)" strokeWidth="1.1" />
        {/* Latent grid crosshairs inside front frame */}
        <line x1="136" y1="74" x2="136" y2="144" stroke="rgba(204,251,241,0.12)" strokeWidth="1" />
        <line x1="178" y1="74" x2="178" y2="144" stroke="rgba(204,251,241,0.12)" strokeWidth="1" />
        <line x1="96" y1="109" x2="218" y2="109" stroke="rgba(204,251,241,0.12)" strokeWidth="1" />
      </g>
    </svg>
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
