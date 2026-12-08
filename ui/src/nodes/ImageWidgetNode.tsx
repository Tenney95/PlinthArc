import { useRef, useState, type FormEvent } from 'react'
import { ArrowRight, Cpu, Dice5, Image as ImageIcon, Link2, Maximize2, Sliders, Sparkles, X } from 'lucide-react'
import { API, errorText, request } from '../api'
import { Notice, Status } from '../components/Feedback'
import { WorkspaceSelect } from '../WorkspaceSelect'
import { runImage, type Run } from '../types'
import type { Draft, ImageNode } from '../workflow'
import { useGenerationProgress } from './useGenerationProgress'

const numberFields = [
  ['width', 'WIDTH', '宽度', 64, 4096, 32],
  ['height', 'HEIGHT', '高度', 64, 4096, 32],
  ['steps', 'STEPS', '步数', 1, 50, 1],
  ['seed', 'SEED', '种子', 0, 4294967295, 1],
] as const

const RING_R = 40
const RING_C = 2 * Math.PI * RING_R

function gcd(a: number, b: number): number {
  let x = Math.abs(Math.round(a))
  let y = Math.abs(Math.round(b))
  while (y) { const t = x % y; x = y; y = t }
  return x || 1
}

function aspectSummary(widthRaw: string, heightRaw: string) {
  const w = Math.max(64, Number.parseInt(widthRaw, 10) || 512)
  const h = Math.max(64, Number.parseInt(heightRaw, 10) || 512)
  const factor = gcd(w, h)
  const rw = Math.round(w / factor)
  const rh = Math.round(h / factor)
  const ratio = rw <= 32 && rh <= 32 ? `${rw}:${rh}` : `${(w / h).toFixed(2)}:1`
  return { label: `${w} × ${h}`, ratio }
}

export function ImageWidgetNode({
  node, run, canSubmit, confirming, submitting, issue, onDraft, onSubmit, onResult, wiredSampler, linkedRefLabel,
}: {
  node: ImageNode
  wiredSampler?: { steps: string; seed: string; method?: string }
  linkedRefLabel?: string
  run?: Run
  canSubmit: boolean
  confirming: boolean
  submitting: boolean
  issue: string
  onDraft(draft: Draft): void
  onSubmit(event: FormEvent<HTMLFormElement>): void
  onResult(run: Run): void
}) {
  const { draft } = node
  const [uploading, setUploading] = useState(false)
  const [uploadError, setUploadError] = useState('')
  const uploadLock = useRef(false)
  const refImgInput = useRef<HTMLInputElement>(null)
  const refImages = draft.refImages ?? []
  const working = submitting || run?.status === 'running'
  const frozen = confirming || submitting
  const aspect = aspectSummary(draft.width, draft.height)
  const effectiveSteps = Math.max(1, Number.parseInt(wiredSampler ? wiredSampler.steps : draft.steps, 10) || 8)
  const effectiveMethod = (wiredSampler?.method ?? 'euler').toUpperCase()
  const progress = useGenerationProgress(run, working, Math.max(8, effectiveSteps * 1.4))
  const ringOffset = RING_C * (1 - progress.ratio)
  const residencyLabel = draft.weight_storage === 'disk' ? '磁盘流式' : draft.offload_to_cpu ? 'CPU 驻留' : '自动匹配'

  async function uploadRefImage(file: File) {
    if (uploadLock.current) return
    setUploadError('')
    if (!['image/png', 'image/jpeg'].includes(file.type) || file.size > 16 * 1024 * 1024) {
      setUploadError('参考图需为不超过 16 MiB 的 PNG 或 JPEG 图片。')
      return
    }
    uploadLock.current = true
    setUploading(true)
    try {
      const { asset_id } = await request<{ asset_id: string }>('/assets', {
        method: 'POST', headers: { 'Content-Type': file.type }, body: file,
      })
      onDraft({ ...draft, refImages: [...refImages, asset_id].slice(0, 9) })
    } catch (error) {
      setUploadError(errorText(error))
    } finally {
      uploadLock.current = false
      setUploading(false)
    }
  }

  return <article className="workflow-node-content workflow-image-node widget-card widget-s13 widget-s13--image" data-working={working || undefined}>
    <div className="widget-s13__aurora" aria-hidden="true" />
    <div className="widget-s13__stars" aria-hidden="true">
      <span className="widget-s13__star widget-s13__star--1" />
      <span className="widget-s13__star widget-s13__star--2" />
      <span className="widget-s13__star widget-s13__star--3" />
    </div>

    {/* S13 Good Evening Header */}
    <header className="widget-s13__header" data-workflow-drag-handle>
      <div className="widget-s13__greeting">
        <span className="widget-s13__eyebrow">Image Studio,</span>
        <h2 className="widget-s13__title">图像生成</h2>
      </div>
      <div className="widget-s13__header-right">
        {run && <Status value={run.status} />}
        <div className="widget-s13__emblem" aria-hidden="true">
          <Sparkles size={28} strokeWidth={1.75} />
        </div>
      </div>
    </header>

    {/* S13 Ring + 3 Stage Summary */}
    <section className="widget-s13__summary" data-workflow-drag-handle>
      <div className={`widget-s13__ring-box is-${progress.tone}`} role="progressbar"
        aria-label="图像生成进度" aria-valuemin={0} aria-valuemax={100} aria-valuenow={progress.percent}>
        <svg className="widget-s13__ring-svg" viewBox="0 0 96 96" width="96" height="96" aria-hidden="true">
          <circle cx="48" cy="48" r="42" className="widget-s13__ring-disc" />
          <circle cx="48" cy="48" r={RING_R} fill="none" className="widget-s13__ring-track" strokeWidth="6.5" />
          <circle
            className="widget-s13__ring-arc"
            cx="48"
            cy="48"
            r={RING_R}
            fill="none"
            strokeWidth="6.5"
            strokeLinecap="round"
            strokeDasharray={RING_C}
            strokeDashoffset={ringOffset}
            transform="rotate(-90 48 48)"
          />
        </svg>
        <div className="widget-s13__ring-copy">
          <span className="widget-s13__ring-label">{progress.label}</span>
          <strong className="widget-s13__ring-val">{progress.percent}%</strong>
          <span className="widget-s13__ring-sub">{aspect.ratio} · {effectiveSteps}步</span>
        </div>
      </div>

      <div className="widget-s13__stages">
        <div className="widget-s13__stage">
          <span className="widget-s13__stage-tile"><Maximize2 size={13} aria-hidden="true" /></span>
          <div className="widget-s13__stage-meta">
            <span>分辨率</span>
            <strong>{aspect.label}</strong>
          </div>
        </div>
        <div className="widget-s13__stage">
          <span className="widget-s13__stage-tile"><Sliders size={13} aria-hidden="true" /></span>
          <div className="widget-s13__stage-meta">
            <span>采样算法</span>
            <strong>{effectiveMethod} · {effectiveSteps}步</strong>
          </div>
        </div>
        <div className="widget-s13__stage">
          <span className="widget-s13__stage-tile"><Cpu size={13} aria-hidden="true" /></span>
          <div className="widget-s13__stage-meta">
            <span>权重策略</span>
            <strong>{residencyLabel}</strong>
          </div>
        </div>
      </div>
    </section>

    <div className="workflow-node__scroll widget-s13__body" data-workflow-interactive>
      <form className="workflow-node__form widget-s13__form" onSubmit={onSubmit}>
        {/* S13 Frosted Glass Prompt Card */}
        <div className="widget-s13__glass-card widget-s13__prompt-card">
          <div className="widget-s13__card-head">
            <span className="widget-s13__pulse-badge" aria-hidden="true"><Sparkles size={12} /></span>
            <label className="widget-s13__card-title" htmlFor={`${node.id}-prompt`}>提示词 · PROMPT</label>
          </div>
          <textarea className="ui-textarea widget-prompt widget-s13__textarea" id={`${node.id}-prompt`} placeholder="描述你想生成的画面…"
            aria-label="提示词" value={draft.prompt} required={!confirming}
            onChange={(event) => onDraft({ ...draft, prompt: event.target.value })} />
        </div>

        {/* S13 Reference Images (optional, up to 9) */}
        <div className="ui-field widget-s13__banner widget-h3-refs">
          <div className="widget-h3-ref-row">
            <span className="widget-s13__banner-label">
              {linkedRefLabel ? <><Link2 size={11} aria-hidden="true" /> 参考图 · 已连线</> : '参考图（可选）'}
            </span>
            <input ref={refImgInput} type="file" accept="image/png,image/jpeg" hidden
              disabled={frozen || uploading || refImages.length >= 9}
              onChange={(e) => {
                const file = e.currentTarget.files?.[0]
                e.currentTarget.value = ''
                if (file) void uploadRefImage(file)
              }} />
            <button type="button" className="widget-h3-ref-btn" style={{ marginLeft: 'auto' }}
              disabled={frozen || uploading || refImages.length >= 9}
              onClick={() => refImgInput.current?.click()}>
              <ImageIcon size={12} aria-hidden="true" /> {uploading ? '上传中…' : `添加参考图 (${refImages.length}/9)`}
            </button>
          </div>
          {linkedRefLabel && <span className="widget-s13__hint">{linkedRefLabel}</span>}
          {refImages.length > 0 && <div className="widget-h3-ref-thumbs">
            {refImages.map((assetId, idx) => (
              <div className="widget-h3-ref-thumb" key={`${assetId}-${idx}`}>
                <img src={API + '/assets/' + encodeURIComponent(assetId)} alt={`参考图 ${idx + 1}`} />
                <button type="button" className="widget-h3-ref-del" aria-label={`移除参考图 ${idx + 1}`} disabled={frozen}
                  onClick={() => onDraft({ ...draft, refImages: refImages.filter((_, i) => i !== idx) })}><X size={10} /></button>
              </div>
            ))}
          </div>}
          {uploadError && <Notice tone="danger">{uploadError}</Notice>}
        </div>

        {/* S13 Frosted Parameter Grid */}
        <div className="field-grid widget-s13__grid">
          {numberFields.map(([key, tag, label, min, max, step]) =>
            <div className="widget-s13__metric" key={key}>
              <label htmlFor={`${node.id}-${key}`}>
                <span>{tag} · {label}</span>
                {wiredSampler && (key === 'steps' || key === 'seed') && <span className="widget-wired-dot" title="由采样器节点控制" />}
              </label>
              <div className={key === 'seed' ? 'number-field ui-input-group' : 'number-field'}>
                <input className="ui-input ui-input--sm" id={`${node.id}-${key}`} type="number" required={!confirming}
                  min={min} max={max} step={step} value={wiredSampler && (key === 'steps' || key === 'seed') ? wiredSampler[key] : draft[key]}
                  disabled={!!wiredSampler && (key === 'steps' || key === 'seed')} onChange={(event) => onDraft({ ...draft, [key]: event.target.value })} />
                {key === 'seed' && <button type="button" className="ui-icon-btn ui-icon-btn--sm ui-icon-btn--ghost widget-dice-btn"
                  title="随机种子" aria-label="随机种子" disabled={!!wiredSampler}
                  onClick={() => onDraft({ ...draft, seed: String(crypto.getRandomValues(new Uint32Array(1))[0]) })}><Dice5 size={14} /></button>}
              </div>
            </div>)}
        </div>

        {/* S13 Glass Banner for Weight Storage */}
        {node.wiringMode === 'explicit' ? <div className="ui-field widget-s13__banner">
          <label className="widget-s13__banner-label" htmlFor={node.id + '-residency'}>权重加载方式</label>
          <WorkspaceSelect id={node.id + '-residency'} label="权重加载方式" compact
            value={draft.weight_storage === 'disk' ? 'disk' : draft.offload_to_cpu ? 'cpu' : 'default'}
            options={[{ value: 'default', label: '自动匹配本机硬件（推荐）' }, { value: 'cpu', label: '驻留 CPU 内存' }, { value: 'disk', label: '按需从磁盘读取' }]}
            onChange={(value) => onDraft({ ...draft, weight_storage: value === 'disk' ? 'disk' : undefined, offload_to_cpu: value === 'cpu' })} />
          <span className="widget-s13__hint">
            {draft.weight_storage === 'disk' ? '显存分段预算 2 GiB（低内存兜底，速度较慢）'
              : draft.offload_to_cpu ? '权重常驻系统内存，按层送入 GPU'
              : '自动检测本机可用显存并匹配最优策略'}
          </span>
        </div> : <div className="toggle-label widget-s13__banner widget-s13__banner--row">
          <span id={`${node.id}-offload-label`} className="widget-s13__banner-label">权重卸载到 CPU</span>
          <button type="button" className="ui-switch" role="switch" aria-labelledby={`${node.id}-offload-label`}
            aria-checked={draft.offload_to_cpu} onClick={() => onDraft({ ...draft, offload_to_cpu: !draft.offload_to_cpu })} />
        </div>}

        <button className="ui-btn ui-btn--primary ui-btn--sm ui-btn--block widget-s13__cta" type="submit" formNoValidate={confirming} disabled={!canSubmit}>
          {working ? <span className="ui-spinner" aria-hidden="true" /> : <Sparkles size={15} />}
          {submitting ? '提交中' : confirming ? '确认上次提交' : working ? '生成中' : '生成图片'}
        </button>
        {issue && <Notice tone="warning">{issue}</Notice>}
      </form>

      {run?.status === 'succeeded' && <button type="button" className="workflow-node__result widget-s13__result"
        onClick={() => onResult(run)} aria-label="查看生成结果">
        <span className="widget-s13__result-thumb">
          <img src={runImage(run)} alt="" loading="lazy" decoding="async" draggable={false} />
        </span>
        <span className="widget-s13__result-copy">
          <span className="widget-s13__result-title">查看生成结果</span>
          <span className="widget-s13__result-meta">{draft.width} × {draft.height} · 点击预览大图</span>
        </span>
        <span className="widget-s13__result-go" aria-hidden="true"><ArrowRight size={14} /></span>
      </button>}
      {run?.error && <div className="workflow-node__error"><Notice>{run.error}</Notice></div>}
    </div>
  </article>
}
