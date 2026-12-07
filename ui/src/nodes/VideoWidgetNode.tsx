import { useRef, useState, type CSSProperties, type FormEvent, type ReactNode } from 'react'
import { ArrowRight, CircleAlert, Film, Link2, Sparkles, Upload } from 'lucide-react'
import { API, errorText, request } from '../api'
import { WorkspaceSelect } from '../WorkspaceSelect'
import type { H3Model, ImageNode, SamplerNode, VideoDraft, VideoNode, VideoOperation } from '../workflow'

type Props = {
  node: VideoNode
  linkedFrame?: ImageNode
  wiredSampler?: SamplerNode
  models: H3Model[] | null
  model?: H3Model
  status?: ReactNode
  issue: string
  result: boolean
  working: boolean
  confirming: boolean
  submitting: boolean
  canSubmit: boolean
  showModelRefresh: boolean
  onDraft(patch: Partial<VideoDraft>): void
  onRefreshModels(): void
  onSubmit(event: FormEvent<HTMLFormElement>): void
  onResult(): void
}

const sizeFields = [
  ['width', 'W', 256, 1280, 32],
  ['height', 'H', 256, 1280, 32],
  ['frames', 'FRAMES', 22, 107, 17],
] as const

const samplerFields = [
  ['steps', 'STEPS · 步数', 1, 20, 1],
  ['seed', 'SEED · 种子', 0, 4294967295, 1],
] as const

const modes: [VideoOperation, string][] = [
  ['video.text_to_video@1', '文生视频'],
  ['video.image_to_video@1', '首帧图生视频'],
]

const WAVEFORM_BARS = [34, 68, 48, 92, 62, 84, 42, 74, 96, 54, 70, 36]

function modelChoice(model: H3Model): string {
  return model.model_digest + '/' + model.profile_id
}

export function VideoWidgetNode({
  node, models, model, status, issue, result, working, confirming, submitting, canSubmit, showModelRefresh,
  onDraft, onRefreshModels, onSubmit, onResult, linkedFrame, wiredSampler,
}: Props) {
  const { draft, id } = node
  const [uploading, setUploading] = useState(false)
  const [uploadError, setUploadError] = useState('')
  const [unreadableFrame, setUnreadableFrame] = useState('')
  const uploadLock = useRef(false)
  const frameInput = useRef<HTMLInputElement>(null)
  const usingFrame = !!linkedFrame || draft.operation === 'video.image_to_video@1'
  const brokenFrame = usingFrame && Boolean(draft.firstFrame) && unreadableFrame === draft.firstFrame
  const frozen = confirming || submitting
  const framesNum = Math.max(1, Number.parseInt(draft.frames, 10) || 22)
  const durationSec = (framesNum / 24).toFixed(1)

  const modelOptions = (models ?? []).map((item) => ({
    value: modelChoice(item),
    label: `${models?.length === 1 ? item.model_id : item.model_id + ' · ' + item.profile_id}${item.ready ? '' : '（未就绪）'}`,
    disabled: !item.ready,
  }))
  if (!model) modelOptions.unshift({ value: '', label: models === null ? '正在读取模型' : '选择可用模型', disabled: true })

  async function upload(file: File) {
    if (uploadLock.current) return
    setUploadError('')
    if (!['image/png', 'image/jpeg'].includes(file.type) || file.size > 16 * 1024 * 1024) {
      setUploadError('请选择不超过 16 MiB 的 PNG 或 JPEG 图片。')
      return
    }
    uploadLock.current = true
    setUploading(true)
    try {
      const { asset_id } = await request<{ asset_id: string }>('/assets', {
        method: 'POST', headers: { 'Content-Type': file.type }, body: file,
      })
      setUnreadableFrame('')
      onDraft({ firstFrame: asset_id })
    } catch (error) {
      setUploadError(errorText(error))
    } finally {
      uploadLock.current = false
      setUploading(false)
    }
  }

  return <article className="workflow-node-content workflow-video-node widget-card widget-card--video" data-working={working || undefined}>
    <div className="widget-aurora" aria-hidden="true" />
    <div className="widget-bottom-glow widget-bottom-glow--video" aria-hidden="true" />

    <div className="widget-cinema-banner" data-workflow-drag-handle>
      <div className="widget-cinema-banner__copy">
        <div className="widget-cinema-banner__row">
          <h2 className="widget-cinema-banner__title">H3 影音生成</h2>
          {status}
        </div>
        <span className="widget-cinema-banner__meta">
          {draft.width || '512'}×{draft.height || '288'} · {framesNum}F ({durationSec}s) · 24FPS + AUDIO
        </span>
      </div>
      <div className={`widget-waveform widget-waveform--cinema${working ? ' is-live' : ''}`} aria-hidden="true" title="原生 24fps 视频 + 32kHz 音轨">
        {WAVEFORM_BARS.map((height, idx) => <span key={idx} style={{ '--bar-h': `${height}%`, '--bar-i': idx } as CSSProperties} />)}
      </div>
    </div>

    <div className="workflow-node__scroll" data-workflow-interactive>
      <form className="workflow-node__form ui-pad-sm" onSubmit={onSubmit}>
        <div className="widget-frosted-dock">
          <div className="field-grid">
            <div className="ui-field">
              <label className="ui-label" htmlFor={id + '-model'}>H3 模型</label>
              <WorkspaceSelect id={id + '-model'} label="H3 模型" value={model ? modelChoice(model) : ''}
                options={modelOptions} compact disabled={frozen || node.wiringMode === 'explicit' || !models?.some((item) => item.ready)}
                onChange={(value) => {
                  const chosen = models?.find((item) => modelChoice(item) === value)
                  if (chosen) onDraft({ modelDigest: chosen.model_digest, profileId: chosen.profile_id })
                }} />
            </div>
            <div className="ui-field">
              <label className="ui-label" htmlFor={id + '-mode'}>生成方式</label>
              <WorkspaceSelect id={id + '-mode'} label="生成方式" value={linkedFrame ? 'video.image_to_video@1' : draft.operation} compact disabled={frozen || !!linkedFrame}
                options={modes.map(([value, label]) => ({ value, label, disabled: !!model && !model.operations.includes(value) }))}
                onChange={(operation) => onDraft({ operation })} />
            </div>
          </div>
          {node.wiringMode === 'explicit' && <div className="ui-field widget-dock-sub">
            <label className="ui-label" htmlFor={id + '-budget'}>显存分段预算</label>
            <WorkspaceSelect id={id + '-budget'} label="显存分段预算" compact disabled={frozen}
              value={draft.vramBudgetGib === 2 ? '2' : '7'}
              options={[{ value: '2', label: '2 GiB' }, { value: '7', label: '7 GiB' }]}
              onChange={(value) => onDraft({ vramBudgetGib: value === '2' ? 2 : undefined })} />
          </div>}
        </div>

        {linkedFrame && <div className="ui-field widget-film-slot widget-film-slot--linked">
          <span className="ui-label"><Link2 size={11} aria-hidden="true" /> 首帧图片 · 链路注入</span>
          <span className="ui-hint">来自图像生成 · {linkedFrame.draft.prompt || '待填写提示词'}</span>
        </div>}

        {usingFrame && !linkedFrame && <div className="ui-field widget-film-slot">
          <label className="ui-label" htmlFor={id + '-choose-frame'}>首帧图片</label>
          <div className="ui-file-upload">
            <input ref={frameInput} id={id + '-frame'} type="file" accept="image/png,image/jpeg" hidden
              disabled={frozen || uploading}
              onChange={(event) => {
                const file = event.currentTarget.files?.[0]
                event.currentTarget.value = ''
                if (file) void upload(file)
              }} />
            <button id={id + '-choose-frame'} type="button" className="ui-btn ui-btn--sm ui-file-upload__button"
              aria-label="选择首帧图片" aria-describedby={id + '-frame-help'} disabled={frozen || uploading}
              onClick={() => frameInput.current?.click()}><Upload aria-hidden="true" />选择图片</button>
            <span className={`ui-file-upload__name${draft.firstFrame && !brokenFrame ? ' is-selected' : ''}`} role="status">
              {uploading ? '正在上传首帧…' : brokenFrame ? '首帧不可用' : draft.firstFrame ? '已添加首帧' : '未选择图片'}
            </span>
          </div>
          <div className="ui-hint" id={id + '-frame-help'}>PNG 或 JPEG，最大 16 MiB</div>
          {draft.firstFrame && <div className="workflow-video-node__frame">
            {!brokenFrame && <img src={API + '/assets/' + encodeURIComponent(draft.firstFrame)}
              alt="首帧预览" onError={() => setUnreadableFrame(draft.firstFrame)} />}
            <button type="button" className="ui-btn ui-btn--secondary ui-btn--sm" disabled={frozen || uploading}
              onClick={() => { onDraft({ firstFrame: '' }); setUploadError('') }}>移除首帧</button>
          </div>}
          {(uploadError || brokenFrame) && <div className="ui-alert ui-alert--danger" role="alert">
            <CircleAlert className="ui-alert__icon" size={15} aria-hidden="true" />
            <div className="ui-alert__body">{uploadError || '首帧无法读取，请重新选择。'}</div>
          </div>}
        </div>}

        <div className="widget-composer-well">
          <label className="widget-composer-well__label" htmlFor={id + '-prompt'}>
            <Film size={11} aria-hidden="true" /> SCENE & AUDIO
          </label>
          <textarea className="ui-textarea widget-prompt" id={id + '-prompt'} placeholder="描述镜头、动作和声音…"
            value={draft.prompt} disabled={frozen} required={!confirming}
            onChange={(event) => onDraft({ prompt: event.target.value })} />
        </div>

        <div className="widget-grid-3">
          {sizeFields.map(([key, tag, min, max, step]) => <div className="widget-metric-input" key={key}>
            <label htmlFor={id + '-' + key}><span>{tag}</span></label>
            <input className="ui-input ui-input--sm" id={id + '-' + key} type="number" min={min} max={max} step={step}
              disabled={frozen} required={!confirming} value={draft[key]}
              onChange={(event) => onDraft({ [key]: event.target.value })} />
          </div>)}
        </div>

        <div className="field-grid">
          {samplerFields.map(([key, label, min, max, step]) => <div className="widget-metric-input" key={key}>
            <label htmlFor={id + '-' + key}>
              <span>{label}</span>
              {wiredSampler && <span className="widget-wired-dot" title="由采样器节点控制" />}
            </label>
            <input className="ui-input ui-input--sm" id={id + '-' + key} type="number" min={min} max={max} step={step}
              disabled={frozen || !!wiredSampler} required={!confirming}
              value={wiredSampler ? wiredSampler[key] : draft[key]}
              onChange={(event) => onDraft({ [key]: event.target.value })} />
          </div>)}
        </div>

        <button className="ui-btn ui-btn--primary ui-btn--sm ui-btn--block widget-cta-btn widget-cta-btn--video" type="submit" formNoValidate={confirming} disabled={!canSubmit}>
          {working ? <span className="ui-spinner" aria-hidden="true" /> : <Sparkles size={15} />}
          {submitting ? '提交中' : confirming ? '确认上次提交' : working ? '生成中' : '生成视频'}
        </button>

        {issue && <div className="ui-alert ui-alert--warning" role="alert">
          <CircleAlert className="ui-alert__icon" size={15} aria-hidden="true" />
          <div className="ui-alert__body">{issue}</div>
        </div>}

        {showModelRefresh && <button type="button" className="ui-btn ui-btn--secondary ui-btn--sm" onClick={onRefreshModels}>刷新模型状态</button>}
      </form>

      {result && <button type="button" className="workflow-node__result widget-result-card ui-btn ui-btn--secondary ui-btn--sm" onClick={onResult}>
        <Film size={15} aria-hidden="true" /><span>查看生成的视频</span><ArrowRight size={14} aria-hidden="true" />
      </button>}
    </div>
  </article>
}
