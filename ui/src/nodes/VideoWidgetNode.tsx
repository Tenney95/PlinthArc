import { useRef, useState, type FormEvent, type ReactNode } from 'react'
import { ArrowRight, CircleAlert, Clapperboard, Film, Image as ImageIcon, Link2, Maximize2, Music, Sparkles, Upload, Video, Volume2, X } from 'lucide-react'
import { API, errorText, request } from '../api'
import { WorkspaceSelect } from '../WorkspaceSelect'
import type { Run } from '../types'
import type { H3Model, ImageNode, SamplerNode, VideoDraft, VideoNode, VideoOperation } from '../workflow'
import { useGenerationProgress } from './useGenerationProgress'

type Props = {
  node: VideoNode
  linkedFrame?: ImageNode
  wiredSampler?: SamplerNode
  models: H3Model[] | null
  model?: H3Model
  run?: Run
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
  ['video.first_last_frame@1', '首尾帧生视频'],
  ['video.ref_to_video@1', '多模态参考 (9图/3音/3视频)'],
]

const modeShortLabel: Record<VideoOperation, string> = {
  'video.text_to_video@1': '文生视频',
  'video.image_to_video@1': '首帧图生',
  'video.first_last_frame@1': '首尾帧',
  'video.ref_to_video@1': '多模态参考',
}

const RING_R = 40
const RING_C = 2 * Math.PI * RING_R

function modelChoice(model: H3Model): string {
  return model.model_digest + '/' + model.profile_id
}

export function VideoWidgetNode({
  node, models, model, run, status, issue, result, working, confirming, submitting, canSubmit, showModelRefresh,
  onDraft, onRefreshModels, onSubmit, onResult, linkedFrame, wiredSampler,
}: Props) {
  const { draft, id } = node
  const [uploading, setUploading] = useState(false)
  const [uploadError, setUploadError] = useState('')
  const [unreadableFrame, setUnreadableFrame] = useState('')
  const uploadLock = useRef(false)
  const frameInput = useRef<HTMLInputElement>(null)
  const lastFrameInput = useRef<HTMLInputElement>(null)
  const refImgInput = useRef<HTMLInputElement>(null)
  const refAudioInput = useRef<HTMLInputElement>(null)
  const refVideoInput = useRef<HTMLInputElement>(null)

  const effectiveOp: VideoOperation = linkedFrame && draft.operation === 'video.text_to_video@1'
    ? 'video.image_to_video@1' : draft.operation
  const needsFirstFrame = effectiveOp === 'video.image_to_video@1' || effectiveOp === 'video.first_last_frame@1'
  const needsLastFrame = effectiveOp === 'video.first_last_frame@1'
  const isRefMode = effectiveOp === 'video.ref_to_video@1'
  const brokenFrame = needsFirstFrame && Boolean(draft.firstFrame) && unreadableFrame === draft.firstFrame
  const frozen = confirming || submitting
  const framesNum = Math.max(1, Number.parseInt(draft.frames, 10) || 22)
  const stepsNum = Math.max(1, Number.parseInt(wiredSampler ? wiredSampler.steps : draft.steps, 10) || 12)
  const durationSec = (framesNum / 24).toFixed(1)
  const progress = useGenerationProgress(run, working, Math.max(18, stepsNum * 2.5 + framesNum * 0.45))
  const ringOffset = RING_C * (1 - progress.ratio)
  const modeLabel = modeShortLabel[effectiveOp]
  const refImages = draft.refImages ?? []
  const refAudios = draft.refAudios ?? []
  const refVideos = draft.refVideos ?? []

  const modelOptions = (models ?? []).map((item) => ({
    value: modelChoice(item),
    label: `${models?.length === 1 ? item.model_id : item.model_id + ' · ' + item.profile_id}${item.ready ? '' : '（未就绪）'}`,
    disabled: !item.ready,
  }))
  if (!model) modelOptions.unshift({ value: '', label: models === null ? '正在读取模型' : '选择可用模型', disabled: true })

  async function uploadAsset(
    file: File,
    acceptTypes: readonly string[],
    maxBytes: number,
    formatHint: string,
    onDone: (assetId: string) => void,
  ) {
    if (uploadLock.current) return
    setUploadError('')
    const mime = file.type || (file.name.toLowerCase().endsWith('.wav') ? 'audio/wav'
      : file.name.toLowerCase().endsWith('.mp4') ? 'video/mp4'
      : file.name.toLowerCase().endsWith('.webm') ? 'video/webm'
      : file.name.toLowerCase().endsWith('.avi') ? 'video/x-msvideo' : '')
    if (!acceptTypes.includes(mime) || file.size > maxBytes) {
      setUploadError(formatHint)
      return
    }
    uploadLock.current = true
    setUploading(true)
    try {
      const { asset_id } = await request<{ asset_id: string }>('/assets', {
        method: 'POST', headers: { 'Content-Type': mime }, body: file,
      })
      setUnreadableFrame('')
      onDone(asset_id)
    } catch (error) {
      setUploadError(errorText(error))
    } finally {
      uploadLock.current = false
      setUploading(false)
    }
  }

  return <article className="workflow-node-content workflow-video-node widget-card widget-s13 widget-s13--video" data-working={working || undefined}>
    <div className="widget-s13__aurora" aria-hidden="true" />
    <div className="widget-s13__stars" aria-hidden="true">
      <span className="widget-s13__star widget-s13__star--1" />
      <span className="widget-s13__star widget-s13__star--2" />
      <span className="widget-s13__star widget-s13__star--3" />
    </div>

    {/* S13 Good Evening Header */}
    <header className="widget-s13__header" data-workflow-drag-handle>
      <div className="widget-s13__greeting">
        <span className="widget-s13__eyebrow">H3 Cinema Studio,</span>
        <h2 className="widget-s13__title">H3 影音生成</h2>
      </div>
      <div className="widget-s13__header-right">
        {status}
        <div className="widget-s13__emblem" aria-hidden="true">
          <Film size={28} strokeWidth={1.75} />
        </div>
      </div>
    </header>

    {/* S13 Ring + 3 Stage Summary */}
    <section className="widget-s13__summary" data-workflow-drag-handle>
      <div className={`widget-s13__ring-box is-${progress.tone}`} role="progressbar"
        aria-label="H3 视频生成进度" aria-valuemin={0} aria-valuemax={100} aria-valuenow={progress.percent}>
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
          <span className="widget-s13__ring-sub">{durationSec}s · {framesNum}帧</span>
        </div>
      </div>

      <div className="widget-s13__stages">
        <div className="widget-s13__stage">
          <span className="widget-s13__stage-tile"><Maximize2 size={13} aria-hidden="true" /></span>
          <div className="widget-s13__stage-meta">
            <span>画幅尺寸</span>
            <strong>{draft.width || '512'} × {draft.height || '288'}</strong>
          </div>
        </div>
        <div className="widget-s13__stage">
          <span className="widget-s13__stage-tile"><Volume2 size={13} aria-hidden="true" /></span>
          <div className="widget-s13__stage-meta">
            <span>声画轨道</span>
            <strong>24FPS · 32kHz</strong>
          </div>
        </div>
        <div className="widget-s13__stage">
          <span className="widget-s13__stage-tile"><Clapperboard size={13} aria-hidden="true" /></span>
          <div className="widget-s13__stage-meta">
            <span>生成模式</span>
            <strong>{modeLabel}</strong>
          </div>
        </div>
      </div>
    </section>

    <div className="workflow-node__scroll widget-s13__body" data-workflow-interactive>
      <form className="workflow-node__form widget-s13__form" onSubmit={onSubmit}>
        <div className="widget-s13__banner">
          <div className="field-grid">
            <div className="ui-field">
              <label className="widget-s13__banner-label" htmlFor={id + '-model'}>H3 模型</label>
              <WorkspaceSelect id={id + '-model'} label="H3 模型" value={model ? modelChoice(model) : ''}
                options={modelOptions} compact disabled={frozen || !models?.some((item) => item.ready)}
                onChange={(value) => {
                  const chosen = models?.find((item) => modelChoice(item) === value)
                  if (chosen) onDraft({ modelDigest: chosen.model_digest, profileId: chosen.profile_id })
                }} />
            </div>
            <div className="ui-field">
              <label className="widget-s13__banner-label" htmlFor={id + '-mode'}>生成方式</label>
              <WorkspaceSelect id={id + '-mode'} label="生成方式" value={effectiveOp} compact disabled={frozen}
                options={modes.map(([value, label]) => ({ value, label, disabled: !!model && !model.operations.includes(value) }))}
                onChange={(operation) => onDraft({ operation })} />
            </div>
          </div>
          {node.wiringMode === 'explicit' && <div className="ui-field widget-s13__banner-sub">
            <label className="widget-s13__banner-label" htmlFor={id + '-budget'}>显存分段预算</label>
            <WorkspaceSelect id={id + '-budget'} label="显存分段预算" compact disabled={frozen}
              value={draft.vramBudgetGib === 2 ? '2' : '7'}
              options={[{ value: '2', label: '2 GiB' }, { value: '7', label: '7 GiB' }]}
              onChange={(value) => onDraft({ vramBudgetGib: value === '2' ? 2 : undefined })} />
          </div>}
        </div>

        {linkedFrame && needsFirstFrame && <div className="ui-field widget-s13__banner widget-s13__banner--linked">
          <span className="widget-s13__banner-label"><Link2 size={11} aria-hidden="true" /> 首帧图片 · 链路注入</span>
          <span className="widget-s13__hint">来自图像生成 · {linkedFrame.draft.prompt || '待填写提示词'}</span>
        </div>}

        {needsFirstFrame && !linkedFrame && <div className="ui-field widget-s13__banner">
          <label className="widget-s13__banner-label" htmlFor={id + '-choose-frame'}>首帧图片</label>
          <div className="ui-file-upload">
            <input ref={frameInput} id={id + '-frame'} type="file" accept="image/png,image/jpeg" hidden
              disabled={frozen || uploading}
              onChange={(event) => {
                const file = event.currentTarget.files?.[0]
                event.currentTarget.value = ''
                if (file) void uploadAsset(file, ['image/png', 'image/jpeg'], 16 * 1024 * 1024, '请选择不超过 16 MiB 的 PNG 或 JPEG 图片。', (assetId) => onDraft({ firstFrame: assetId }))
              }} />
            <button id={id + '-choose-frame'} type="button" className="ui-btn ui-btn--sm ui-file-upload__button"
              aria-label="选择首帧图片" aria-describedby={id + '-frame-help'} disabled={frozen || uploading}
              onClick={() => frameInput.current?.click()}><Upload aria-hidden="true" />选择图片</button>
            <span className={`ui-file-upload__name${draft.firstFrame && !brokenFrame ? ' is-selected' : ''}`} role="status">
              {uploading ? '正在上传…' : brokenFrame ? '首帧不可用' : draft.firstFrame ? '已添加首帧' : '未选择图片'}
            </span>
          </div>
          <div className="widget-s13__hint" id={id + '-frame-help'}>PNG 或 JPEG，最大 16 MiB</div>
          {draft.firstFrame && <div className="workflow-video-node__frame">
            {!brokenFrame && <img src={API + '/assets/' + encodeURIComponent(draft.firstFrame)}
              alt="首帧预览" onError={() => setUnreadableFrame(draft.firstFrame)} />}
            <button type="button" className="ui-btn ui-btn--secondary ui-btn--sm" disabled={frozen || uploading}
              onClick={() => { onDraft({ firstFrame: '' }); setUploadError('') }}>移除首帧</button>
          </div>}
        </div>}

        {needsLastFrame && <div className="ui-field widget-s13__banner">
          <label className="widget-s13__banner-label" htmlFor={id + '-choose-last'}>尾帧图片（FLF2V）</label>
          <div className="ui-file-upload">
            <input ref={lastFrameInput} id={id + '-last-frame'} type="file" accept="image/png,image/jpeg" hidden
              disabled={frozen || uploading}
              onChange={(event) => {
                const file = event.currentTarget.files?.[0]
                event.currentTarget.value = ''
                if (file) void uploadAsset(file, ['image/png', 'image/jpeg'], 16 * 1024 * 1024, '请选择不超过 16 MiB 的 PNG 或 JPEG 尾帧图片。', (assetId) => onDraft({ lastFrame: assetId }))
              }} />
            <button id={id + '-choose-last'} type="button" className="ui-btn ui-btn--sm ui-file-upload__button"
              aria-label="选择尾帧图片" disabled={frozen || uploading}
              onClick={() => lastFrameInput.current?.click()}><Upload aria-hidden="true" />选择尾帧</button>
            <span className={`ui-file-upload__name${draft.lastFrame ? ' is-selected' : ''}`} role="status">
              {uploading ? '正在上传…' : draft.lastFrame ? '已添加尾帧' : '未选择尾帧'}
            </span>
          </div>
          {draft.lastFrame && <div className="workflow-video-node__frame">
            <img src={API + '/assets/' + encodeURIComponent(draft.lastFrame)} alt="尾帧预览" />
            <button type="button" className="ui-btn ui-btn--secondary ui-btn--sm" disabled={frozen || uploading}
              onClick={() => { onDraft({ lastFrame: '' }); setUploadError('') }}>移除尾帧</button>
          </div>}
        </div>}

        {isRefMode && <div className="ui-field widget-s13__banner widget-h3-refs">
          <span className="widget-s13__banner-label">多模态参考素材 · Ref2VA</span>

          {/* Reference Images (up to 9) */}
          <div className="widget-h3-ref-row">
            <input ref={refImgInput} type="file" accept="image/png,image/jpeg" hidden disabled={frozen || uploading || refImages.length >= 9}
              onChange={(e) => {
                const file = e.currentTarget.files?.[0]
                e.currentTarget.value = ''
                if (file) void uploadAsset(file, ['image/png', 'image/jpeg'], 16 * 1024 * 1024, '参考图需为不超过 16 MiB 的 PNG/JPEG。', (id) => onDraft({ refImages: [...refImages, id].slice(0, 9) }))
              }} />
            <button type="button" className="widget-h3-ref-btn" disabled={frozen || uploading || refImages.length >= 9}
              onClick={() => refImgInput.current?.click()}>
              <ImageIcon size={12} aria-hidden="true" /> 参考图 ({refImages.length}/9)
            </button>

            {/* Reference Audios (up to 3, WAV) */}
            <input ref={refAudioInput} type="file" accept="audio/wav,.wav" hidden disabled={frozen || uploading || refAudios.length >= 3}
              onChange={(e) => {
                const file = e.currentTarget.files?.[0]
                e.currentTarget.value = ''
                if (file) void uploadAsset(file, ['audio/wav', 'audio/x-wav', 'audio/wave', 'audio/vnd.wave'], 64 * 1024 * 1024, '参考音频需为不超过 64 MiB 的 WAV 文件。', (id) => onDraft({ refAudios: [...refAudios, id].slice(0, 3) }))
              }} />
            <button type="button" className="widget-h3-ref-btn" disabled={frozen || uploading || refAudios.length >= 3}
              onClick={() => refAudioInput.current?.click()}>
              <Music size={12} aria-hidden="true" /> 音频 ({refAudios.length}/3)
            </button>

            {/* Reference Videos (up to 3, MP4/WebM/AVI) */}
            <input ref={refVideoInput} type="file" accept="video/mp4,video/webm,video/x-msvideo,.mp4,.webm,.avi" hidden disabled={frozen || uploading || refVideos.length >= 3}
              onChange={(e) => {
                const file = e.currentTarget.files?.[0]
                e.currentTarget.value = ''
                if (file) void uploadAsset(file, ['video/mp4', 'video/webm', 'video/x-msvideo', 'video/avi'], 64 * 1024 * 1024, '参考视频需为不超过 64 MiB 的 MP4/WebM/AVI。', (id) => onDraft({ refVideos: [...refVideos, id].slice(0, 3) }))
              }} />
            <button type="button" className="widget-h3-ref-btn" disabled={frozen || uploading || refVideos.length >= 3}
              onClick={() => refVideoInput.current?.click()}>
              <Video size={12} aria-hidden="true" /> 视频 ({refVideos.length}/3)
            </button>
          </div>

          {refImages.length > 0 && <div className="widget-h3-ref-thumbs">
            {refImages.map((assetId, idx) => (
              <div className="widget-h3-ref-thumb" key={`${assetId}-${idx}`}>
                <img src={API + '/assets/' + encodeURIComponent(assetId)} alt={`参考图 ${idx + 1}`} />
                <button type="button" className="widget-h3-ref-del" aria-label={`移除参考图 ${idx + 1}`} disabled={frozen}
                  onClick={() => onDraft({ refImages: refImages.filter((_, i) => i !== idx) })}><X size={10} /></button>
              </div>
            ))}
          </div>}

          {(refAudios.length > 0 || refVideos.length > 0) && <div className="widget-h3-ref-chips">
            {refAudios.map((assetId, idx) => (
              <span className="widget-h3-ref-chip" key={`a-${assetId}-${idx}`}>
                <Music size={10} aria-hidden="true" /> 音频 #{idx + 1} · {assetId.slice(0, 6)}
                <button type="button" aria-label={`移除参考音频 ${idx + 1}`} disabled={frozen}
                  onClick={() => onDraft({ refAudios: refAudios.filter((_, i) => i !== idx) })}><X size={10} /></button>
              </span>
            ))}
            {refVideos.map((assetId, idx) => (
              <span className="widget-h3-ref-chip" key={`v-${assetId}-${idx}`}>
                <Video size={10} aria-hidden="true" /> 视频 #{idx + 1} · {assetId.slice(0, 6)}
                <button type="button" aria-label={`移除参考视频 ${idx + 1}`} disabled={frozen}
                  onClick={() => onDraft({ refVideos: refVideos.filter((_, i) => i !== idx) })}><X size={10} /></button>
              </span>
            ))}
          </div>}

          <span className="widget-s13__hint">支持最多 9 张 PNG/JPEG、3 段 WAV 音频、3 段 MP4/WebM/AVI 视频</span>
        </div>}

        {(uploadError || brokenFrame) && <div className="ui-alert ui-alert--danger" role="alert">
          <CircleAlert className="ui-alert__icon" size={15} aria-hidden="true" />
          <div className="ui-alert__body">{uploadError || '首帧无法读取，请重新选择。'}</div>
        </div>}

        {/* S13 Frosted Glass Prompt Card */}
        <div className="widget-s13__glass-card widget-s13__prompt-card">
          <div className="widget-s13__card-head">
            <span className="widget-s13__pulse-badge" aria-hidden="true"><Film size={12} /></span>
            <label className="widget-s13__card-title" htmlFor={id + '-prompt'}>镜头与声景 · SCENE & AUDIO</label>
          </div>
          <textarea className="ui-textarea widget-prompt widget-s13__textarea" id={id + '-prompt'} placeholder="描述镜头、动作和声音…"
            value={draft.prompt} disabled={frozen} required={!confirming}
            onChange={(event) => onDraft({ prompt: event.target.value })} />
        </div>

        <div className="widget-grid-3 widget-s13__grid">
          {sizeFields.map(([key, tag, min, max, step]) => <div className="widget-s13__metric" key={key}>
            <label htmlFor={id + '-' + key}><span>{tag}</span></label>
            <input className="ui-input ui-input--sm" id={id + '-' + key} type="number" min={min} max={max} step={step}
              disabled={frozen} required={!confirming} value={draft[key]}
              onChange={(event) => onDraft({ [key]: event.target.value })} />
          </div>)}
        </div>

        <div className="field-grid widget-s13__grid">
          {samplerFields.map(([key, label, min, max, step]) => <div className="widget-s13__metric" key={key}>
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

        <button className="ui-btn ui-btn--primary ui-btn--sm ui-btn--block widget-s13__cta" type="submit" formNoValidate={confirming} disabled={!canSubmit}>
          {working ? <span className="ui-spinner" aria-hidden="true" /> : <Sparkles size={15} />}
          {submitting ? '提交中' : confirming ? '确认上次提交' : working ? '生成中' : '生成视频'}
        </button>

        {issue && <div className="ui-alert ui-alert--warning" role="alert">
          <CircleAlert className="ui-alert__icon" size={15} aria-hidden="true" />
          <div className="ui-alert__body">{issue}</div>
        </div>}

        {showModelRefresh && <button type="button" className="ui-btn ui-btn--secondary ui-btn--sm" onClick={onRefreshModels}>刷新模型状态</button>}
      </form>

      {result && <button type="button" className="workflow-node__result widget-s13__result" onClick={onResult} aria-label="查看生成的视频">
        <span className="widget-s13__result-icon" aria-hidden="true"><Film size={16} /></span>
        <span className="widget-s13__result-copy">
          <span className="widget-s13__result-title">查看生成的视频</span>
          <span className="widget-s13__result-meta">{draft.width} × {draft.height} · 点击播放成片</span>
        </span>
        <span className="widget-s13__result-go" aria-hidden="true"><ArrowRight size={14} /></span>
      </button>}
    </div>
  </article>
}
