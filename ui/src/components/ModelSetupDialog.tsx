import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
  CheckCircle2, CircleAlert, Copy, Download, ExternalLink, FolderOpen, FolderPlus,
  Globe, HardDriveDownload, Info, RefreshCw, Sparkles, Square, X, Zap,
} from 'lucide-react'
import { chooseLocalDirectory, errorText, request } from '../api'
import '../ModelSetupDialog.css'

export type MirrorPreset = {
  id: string
  label: string
  base_url: string
  description: string
  recommended_for_cn: boolean
}

export type ComponentStatus = {
  role: string
  label: string
  relative_path: string
  expected_bytes: number
  actual_bytes: number
  partial_bytes: number
  status: 'present' | 'partial' | 'size_mismatch' | 'missing'
  official_url: string
  cn_mirror_url: string
  repo: string
  revision: string
  remote_path: string
}

export type ModelPackStatus = {
  id: string
  name: string
  subtitle: string
  description: string
  total_bytes: number
  present_bytes: number
  registered: boolean
  manifest_exists: boolean
  all_files_present: boolean
  target_dir: string
  subdirs: string[]
  components: ComponentStatus[]
}

export type DownloadJobSnapshot = {
  id: string
  pack_id: string
  target_dir: string
  mirror_url: string
  state: 'downloading' | 'verifying' | 'completed' | 'failed' | 'cancelled'
  current_role?: string | null
  current_label?: string | null
  current_file?: string | null
  completed_files: number
  total_files: number
  downloaded_bytes: number
  total_bytes: number
  speed_bps: number
  message?: string | null
  error?: string | null
}

export type ModelSetupStatus = {
  default_target_dir: string
  target_dir: string
  target_dir_exists: boolean
  mirrors: MirrorPreset[]
  packs: ModelPackStatus[]
  active_job: DownloadJobSnapshot | null
}

type MirrorChoice = 'hf-mirror' | 'huggingface' | 'custom'
type InstallMethod = 'download' | 'manual'

const mirrorStorageKey = 'plintharc.model-mirror'

function detectChinaRegion(): boolean {
  try {
    const tz = Intl.DateTimeFormat().resolvedOptions().timeZone || ''
    if (tz.startsWith('Asia/Shanghai') || tz.startsWith('Asia/Chongqing') || tz.startsWith('Asia/Harbin') || tz.startsWith('Asia/Urumqi')) {
      return true
    }
    const langs = navigator.languages?.length ? navigator.languages : [navigator.language]
    return langs.some((lang) => /^zh(-CN|-Hans)?\b/i.test(lang))
  } catch {
    return true
  }
}

function initialMirrorChoice(): MirrorChoice {
  try {
    const saved = window.localStorage.getItem(mirrorStorageKey)
    if (saved === 'hf-mirror' || saved === 'huggingface' || saved === 'custom') return saved
  } catch {
    // ignore storage errors
  }
  return detectChinaRegion() ? 'hf-mirror' : 'huggingface'
}

function displayDirectoryPath(path: string) {
  const ordinary = /^\\\\\?\\([A-Za-z]:\\.*)$/.exec(path)?.[1]
  return ordinary && ordinary.length < 260 ? ordinary : path
}

function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B'
  const units = ['B', 'KiB', 'MiB', 'GiB', 'TiB']
  let value = bytes
  let idx = 0
  while (value >= 1024 && idx < units.length - 1) {
    value /= 1024
    idx += 1
  }
  return `${value >= 100 || idx === 0 ? value.toFixed(0) : value.toFixed(2)} ${units[idx]}`
}

function formatEta(remainingBytes: number, speedBps: number): string {
  if (speedBps <= 0 || remainingBytes <= 0) return ''
  const seconds = Math.ceil(remainingBytes / speedBps)
  if (seconds < 60) return `约 ${seconds} 秒`
  const minutes = Math.floor(seconds / 60)
  const remSec = seconds % 60
  if (minutes < 60) return `约 ${minutes} 分 ${remSec} 秒`
  const hours = Math.floor(minutes / 60)
  const remMin = minutes % 60
  return `约 ${hours} 小时 ${remMin} 分`
}

function componentUrlForMirror(component: ComponentStatus, mirror: MirrorChoice, customMirror: string): string {
  if (mirror === 'custom') {
    const base = customMirror.trim().replace(/\/+$/, '')
    if (base) return `${base}/${component.repo}/resolve/${component.revision}/${component.remote_path}`
  }
  return mirror === 'huggingface' ? component.official_url : component.cn_mirror_url
}

function componentStatusBadge(component: ComponentStatus) {
  if (component.status === 'present') {
    return { label: '已就绪', tone: 'ui-badge--success' }
  }
  if (component.status === 'partial') {
    const pct = component.expected_bytes > 0
      ? Math.min(99, Math.floor((component.partial_bytes / component.expected_bytes) * 100))
      : 0
    return { label: `可续传 ${pct}%`, tone: 'ui-badge--primary' }
  }
  if (component.status === 'size_mismatch') {
    return { label: '大小不匹配', tone: 'ui-badge--warning' }
  }
  return { label: '未安装', tone: '' }
}

export function ModelSetupDialog({
  initialTargetDir,
  onClose,
  onModelsChanged,
}: {
  initialTargetDir?: string
  onClose(): void
  onModelsChanged(): void
}) {
  const dialog = useRef<HTMLDialogElement>(null)
  const isChina = useMemo(() => detectChinaRegion(), [])
  const [status, setStatus] = useState<ModelSetupStatus | null>(null)
  const [loading, setLoading] = useState(true)
  const [targetDir, setTargetDir] = useState(initialTargetDir ?? '')
  const [selectedPackId, setSelectedPackId] = useState('z-image-turbo')
  const [installMethod, setInstallMethod] = useState<InstallMethod>('download')
  const [mirror, setMirror] = useState<MirrorChoice>(initialMirrorChoice)
  const [customMirror, setCustomMirror] = useState('')
  const [actionBusy, setActionBusy] = useState('')
  const [feedback, setFeedback] = useState<{ message: string; tone: 'info' | 'success' | 'danger' } | null>(null)
  const [copiedKey, setCopiedKey] = useState('')
  const lastCompletedJobId = useRef<string | null>(null)

  useEffect(() => {
    if (dialog.current && !dialog.current.open) dialog.current.showModal()
  }, [])

  const fetchStatus = useCallback(async (dirOverride?: string, silent = false) => {
    if (!silent) setLoading(true)
    try {
      const dir = dirOverride ?? targetDir
      const query = dir.trim() ? `?target_dir=${encodeURIComponent(dir.trim())}` : ''
      const next = await request<ModelSetupStatus>(`/model-setup/status${query}`)
      setStatus(next)
      if (!dir.trim() && next.target_dir) {
        setTargetDir(displayDirectoryPath(next.target_dir))
      }
      if (
        next.active_job
        && next.active_job.state === 'completed'
        && lastCompletedJobId.current !== next.active_job.id
      ) {
        lastCompletedJobId.current = next.active_job.id
        onModelsChanged()
      }
    } catch (error) {
      setFeedback({ message: errorText(error), tone: 'danger' })
    } finally {
      if (!silent) setLoading(false)
    }
  }, [onModelsChanged, targetDir])

  useEffect(() => {
    void fetchStatus(initialTargetDir ?? '')
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const job = status?.active_job ?? null
  const jobRunning = job?.state === 'downloading' || job?.state === 'verifying'

  useEffect(() => {
    if (!jobRunning) return
    const timer = window.setInterval(() => {
      void fetchStatus(undefined, true)
    }, 600)
    return () => window.clearInterval(timer)
  }, [fetchStatus, jobRunning])

  function selectMirror(next: MirrorChoice) {
    setMirror(next)
    try {
      window.localStorage.setItem(mirrorStorageKey, next)
    } catch {
      // ignore
    }
  }

  async function copyText(key: string, text: string) {
    try {
      await navigator.clipboard.writeText(text)
      setCopiedKey(key)
      window.setTimeout(() => setCopiedKey((cur) => (cur === key ? '' : cur)), 1800)
    } catch {
      setFeedback({ message: '无法写入剪贴板，请手动选中复制。', tone: 'danger' })
    }
  }

  async function chooseFolder() {
    setFeedback(null)
    setActionBusy('正在选择文件夹…')
    try {
      const selected = await chooseLocalDirectory(displayDirectoryPath(targetDir))
      if (selected !== null) {
        const clean = displayDirectoryPath(selected)
        setTargetDir(clean)
        await fetchStatus(clean)
      }
    } catch (error) {
      setFeedback({ message: errorText(error), tone: 'danger' })
    } finally {
      setActionBusy('')
    }
  }

  async function initDirectory() {
    if (!targetDir.trim()) {
      setFeedback({ message: '请先输入或选择模型安装目录。', tone: 'danger' })
      return
    }
    setFeedback(null)
    setActionBusy('正在创建模型子目录结构…')
    try {
      const res = await request<{ target_dir: string }>('/model-setup/init-dir', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ target_dir: targetDir.trim(), pack_id: 'all' }),
      })
      const clean = displayDirectoryPath(res.target_dir)
      setTargetDir(clean)
      await fetchStatus(clean)
      setFeedback({
        message: '已创建标准子目录（diffusion_models / text_encoders / clip_projections / vae / loras），现在可直接放入文件或开始下载。',
        tone: 'success',
      })
    } catch (error) {
      setFeedback({ message: errorText(error), tone: 'danger' })
    } finally {
      setActionBusy('')
    }
  }

  async function openFolder() {
    if (!targetDir.trim()) return
    setFeedback(null)
    setActionBusy('正在打开文件夹…')
    try {
      await request<{ opened: true }>('/settings/directories/open', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ path: targetDir.trim() }),
      })
    } catch (error) {
      setFeedback({ message: errorText(error), tone: 'danger' })
    } finally {
      setActionBusy('')
    }
  }

  async function startDownload(componentRoles?: string[]) {
    if (!targetDir.trim()) {
      setFeedback({ message: '请先选择模型安装目录。', tone: 'danger' })
      return
    }
    if (mirror === 'custom' && !customMirror.trim()) {
      setFeedback({ message: '请输入自定义镜像站地址（以 https:// 开头）。', tone: 'danger' })
      return
    }
    setFeedback(null)
    setActionBusy('正在启动下载任务…')
    try {
      await request<DownloadJobSnapshot>('/model-setup/download', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          pack_id: selectedPackId,
          target_dir: targetDir.trim(),
          mirror: mirror === 'custom' ? 'hf-mirror' : mirror,
          custom_mirror_url: mirror === 'custom' ? customMirror.trim() : null,
          component_roles: componentRoles ?? null,
          auto_register: true,
        }),
      })
      await fetchStatus(targetDir.trim(), true)
    } catch (error) {
      setFeedback({ message: errorText(error), tone: 'danger' })
    } finally {
      setActionBusy('')
    }
  }

  async function cancelDownload() {
    setActionBusy('正在取消下载…')
    try {
      await request<{ cancelled: boolean }>('/model-setup/download/cancel', { method: 'POST' })
      await fetchStatus(undefined, true)
    } catch (error) {
      setFeedback({ message: errorText(error), tone: 'danger' })
    } finally {
      setActionBusy('')
    }
  }

  async function registerPack() {
    if (!targetDir.trim()) {
      setFeedback({ message: '请先输入或选择模型目录。', tone: 'danger' })
      return
    }
    setFeedback(null)
    setActionBusy('正在校验文件摘要并登记模型（大文件需几十秒，请耐心等待）…')
    try {
      await request<{ pack_id: string; target_dir: string; model_digest: string }>('/model-setup/register', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ pack_id: selectedPackId, target_dir: targetDir.trim() }),
      })
      await fetchStatus(targetDir.trim(), true)
      onModelsChanged()
      setFeedback({ message: '模型校验并登记成功！现在可以直接在画布中使用该模型。', tone: 'success' })
    } catch (error) {
      setFeedback({ message: errorText(error), tone: 'danger' })
    } finally {
      setActionBusy('')
    }
  }

  const activePack = status?.packs.find((p) => p.id === selectedPackId) ?? status?.packs[0] ?? null
  const missingCount = activePack ? activePack.components.filter((c) => c.status !== 'present').length : 0
  const busy = Boolean(actionBusy)
  const progressPct = job && job.total_bytes > 0
    ? Math.min(100, (job.downloaded_bytes / job.total_bytes) * 100)
    : 0

  return <dialog
    ref={dialog}
    className="model-setup-dialog ui-dialog-surface"
    aria-labelledby="model-setup-title"
    onClose={onClose}
    onCancel={(event) => {
      if (busy) event.preventDefault()
    }}
  >
    <header className="model-setup__header ui-row ui-row--between ui-pad-sm">
      <div className="ui-row">
        <span className="model-setup__header-icon"><HardDriveDownload size={17} aria-hidden="true" /></span>
        <div>
          <h2 id="model-setup-title" className="ui-title">模型安装引导</h2>
          <p className="ui-hint">支持软件内高速下载（含国内加速镜像、断点续传）或手动放置已有权重文件</p>
        </div>
      </div>
      <div className="ui-row">
        <button
          type="button"
          className="ui-icon-btn ui-icon-btn--sm"
          aria-label="重新扫描目录"
          title="重新扫描目录"
          disabled={loading || busy}
          onClick={() => void fetchStatus()}
        >
          <RefreshCw size={15} aria-hidden="true" />
        </button>
        <button
          type="button"
          className="ui-close-btn"
          aria-label="关闭模型安装引导"
          disabled={busy}
          onClick={() => dialog.current?.close()}
        >
          <X size={17} aria-hidden="true" />
        </button>
      </div>
    </header>

    <div className="model-setup__body ui-stack ui-scroll ui-pad">
      {/* Step 1: Directory & Mirror */}
      <section className="model-setup__section ui-card ui-stack ui-pad-sm">
        <div className="ui-row ui-row--between">
          <div className="ui-row">
            <span className="model-setup__step-badge">1</span>
            <h3 className="ui-card__title">选择模型目录与下载加速源</h3>
          </div>
          {status && !status.target_dir_exists && (
            <span className="ui-badge ui-badge--warning">目录尚未创建</span>
          )}
        </div>

        <div className="ui-field">
          <label className="ui-label" htmlFor="model-setup-dir">模型根目录（可直接指向现有 ComfyUI 的 models 文件夹）</label>
          <div className="model-setup__path-row">
            <input
              id="model-setup-dir"
              className="ui-input ui-input--sm"
              value={targetDir}
              placeholder="输入绝对路径，例如 D:\AI\models"
              spellCheck={false}
              disabled={busy || jobRunning}
              onChange={(event) => setTargetDir(event.target.value)}
              onBlur={() => { if (targetDir.trim()) void fetchStatus(targetDir.trim(), true) }}
            />
            <button type="button" className="ui-btn ui-btn--secondary ui-btn--sm" disabled={busy || jobRunning} onClick={() => void chooseFolder()}>
              <FolderOpen size={14} aria-hidden="true" />选择文件夹
            </button>
            <button type="button" className="ui-btn ui-btn--secondary ui-btn--sm" disabled={busy || jobRunning || !targetDir.trim()} onClick={() => void initDirectory()}>
              <FolderPlus size={14} aria-hidden="true" />创建目录结构
            </button>
            <button type="button" className="ui-btn ui-btn--secondary ui-btn--sm" disabled={busy || !status?.target_dir_exists} onClick={() => void openFolder()}>
              <ExternalLink size={14} aria-hidden="true" />打开目录
            </button>
          </div>
        </div>

        <div className="ui-field">
          <span className="ui-label">下载源选择{isChina ? '（已为中国大陆网络默认推荐国内加速镜像）' : ''}</span>
          <div className="model-setup__mirrors" role="radiogroup" aria-label="下载加速源">
            <label className={`model-setup__mirror-card ui-card ui-card--interactive ui-pad-sm${mirror === 'hf-mirror' ? ' is-selected' : ''}`}>
              <input type="radio" name="model-mirror" value="hf-mirror" checked={mirror === 'hf-mirror'} disabled={jobRunning} onChange={() => selectMirror('hf-mirror')} />
              <div className="ui-row ui-row--between">
                <span className="ui-row"><Zap size={14} aria-hidden="true" /><strong>中国大陆加速 (HF-Mirror)</strong></span>
                <span className="ui-badge ui-badge--primary">国内推荐</span>
              </div>
              <span className="ui-hint">https://hf-mirror.com · 国内直连高速下载，无需代理</span>
            </label>
            <label className={`model-setup__mirror-card ui-card ui-card--interactive ui-pad-sm${mirror === 'huggingface' ? ' is-selected' : ''}`}>
              <input type="radio" name="model-mirror" value="huggingface" checked={mirror === 'huggingface'} disabled={jobRunning} onChange={() => selectMirror('huggingface')} />
              <div className="ui-row ui-row--between">
                <span className="ui-row"><Globe size={14} aria-hidden="true" /><strong>Hugging Face 官方源</strong></span>
                <span className="ui-badge">海外/代理</span>
              </div>
              <span className="ui-hint">https://huggingface.co · 官方原始仓库直连</span>
            </label>
            <label className={`model-setup__mirror-card ui-card ui-card--interactive ui-pad-sm${mirror === 'custom' ? ' is-selected' : ''}`}>
              <input type="radio" name="model-mirror" value="custom" checked={mirror === 'custom'} disabled={jobRunning} onChange={() => selectMirror('custom')} />
              <div className="ui-row">
                <Sparkles size={14} aria-hidden="true" /><strong>自定义镜像站</strong>
              </div>
              <span className="ui-hint">填写自建或第三方 Hugging Face 兼容镜像域名</span>
            </label>
          </div>
          {mirror === 'custom' && (
            <input
              className="ui-input ui-input--sm"
              value={customMirror}
              placeholder="例如 https://hf-mirror.com 或 https://your-mirror.example.cn"
              spellCheck={false}
              disabled={jobRunning}
              onChange={(event) => setCustomMirror(event.target.value)}
            />
          )}
        </div>
      </section>

      {/* Step 2: Select Pack */}
      <section className="model-setup__section ui-card ui-stack ui-pad-sm">
        <div className="ui-row">
          <span className="model-setup__step-badge">2</span>
          <h3 className="ui-card__title">选择要安装的模型包</h3>
        </div>
        <div className="model-setup__packs">
          {(status?.packs ?? []).map((pack) => {
            const missing = pack.components.filter((c) => c.status !== 'present').length
            const selected = pack.id === selectedPackId
            return <button
              key={pack.id}
              type="button"
              className={`model-setup__pack-card ui-card ui-card--interactive ui-pad-sm${selected ? ' is-selected' : ''}`}
              aria-pressed={selected}
              onClick={() => { setSelectedPackId(pack.id); setFeedback(null) }}
            >
              <div className="ui-row ui-row--between">
                <strong>{pack.name}</strong>
                {pack.registered ? (
                  <span className="ui-badge ui-badge--success">已就绪</span>
                ) : pack.all_files_present ? (
                  <span className="ui-badge ui-badge--primary">文件已齐 · 待登记</span>
                ) : (
                  <span className="ui-badge">缺 {missing} / {pack.components.length} 个文件</span>
                )}
              </div>
              <span className="ui-hint">{pack.subtitle} · 总大小 {formatBytes(pack.total_bytes)}</span>
              <p className="model-setup__pack-desc ui-hint">{pack.description}</p>
            </button>
          })}
        </div>
      </section>

      {/* Live download banner */}
      {job && (
        <section className={`model-setup__job ui-alert ui-pad-sm ${
          job.state === 'failed' ? 'ui-alert--danger'
            : job.state === 'completed' ? 'ui-alert--success'
              : job.state === 'cancelled' ? 'ui-alert--warning'
                : 'ui-alert--info'
        }`} role="status">
          <div className="model-setup__job-content ui-stack">
            <div className="ui-row ui-row--between">
              <div className="ui-row">
                {jobRunning && <span className="ui-spinner" aria-hidden="true" />}
                {job.state === 'completed' && <CheckCircle2 size={16} aria-hidden="true" />}
                {(job.state === 'failed' || job.state === 'cancelled') && <CircleAlert size={16} aria-hidden="true" />}
                <strong>
                  {job.state === 'downloading' ? `正在下载（${job.completed_files}/${job.total_files}）`
                    : job.state === 'verifying' ? '正在校验并登记模型'
                      : job.state === 'completed' ? '下载与登记已完成'
                        : job.state === 'cancelled' ? '下载已暂停/取消'
                          : '下载失败'}
                </strong>
                {job.current_label && jobRunning && <span className="ui-hint">· {job.current_label}</span>}
              </div>
              {jobRunning && (
                <button type="button" className="ui-btn ui-btn--danger ui-btn--sm" disabled={busy} onClick={() => void cancelDownload()}>
                  <Square size={12} aria-hidden="true" />取消下载
                </button>
              )}
            </div>
            {(jobRunning || job.state === 'completed') && (
              <>
                <div className="model-setup__progress-track" role="progressbar" aria-valuenow={Math.round(progressPct)} aria-valuemin={0} aria-valuemax={100}>
                  <div className="model-setup__progress-fill" style={{ width: `${progressPct.toFixed(1)}%` }} />
                </div>
                <div className="ui-row ui-row--between ui-hint">
                  <span>{formatBytes(job.downloaded_bytes)} / {formatBytes(job.total_bytes)}（{progressPct.toFixed(1)}%）</span>
                  <span>
                    {job.speed_bps > 0 ? `${formatBytes(job.speed_bps)}/s` : ''}
                    {job.speed_bps > 0 && job.total_bytes > job.downloaded_bytes
                      ? ` · 剩余 ${formatEta(job.total_bytes - job.downloaded_bytes, job.speed_bps)}`
                      : ''}
                  </span>
                </div>
              </>
            )}
            {job.message && <p className="ui-hint">{job.message}</p>}
            {job.error && <p className="model-setup__job-error">{job.error}</p>}
          </div>
        </section>
      )}

      {actionBusy && (
        <p className="ui-row ui-text-secondary" role="status">
          <span className="ui-spinner" aria-hidden="true" />{actionBusy}
        </p>
      )}

      {feedback && (
        <div className={`ui-alert ui-pad-sm ui-alert--${feedback.tone}`} role={feedback.tone === 'danger' ? 'alert' : 'status'}>
          {feedback.tone === 'danger' ? <CircleAlert className="ui-alert__icon" size={16} aria-hidden="true" /> : <Info className="ui-alert__icon" size={16} aria-hidden="true" />}
          <p className="ui-alert__body">{feedback.message}</p>
        </div>
      )}

      {/* Step 3: Install Method & Component List */}
      {activePack && (
        <section className="model-setup__section ui-card ui-stack ui-pad-sm">
          <div className="ui-row ui-row--between">
            <div className="ui-row">
              <span className="model-setup__step-badge">3</span>
              <h3 className="ui-card__title">获取与放置 {activePack.name} 模型文件</h3>
            </div>
            <div className="ui-tabs ui-tabs--sm" role="tablist" aria-label="安装方式">
              <div className="ui-tabs__content">
                <button
                  type="button"
                  role="tab"
                  className={`ui-tabs__item${installMethod === 'download' ? ' is-active' : ''}`}
                  aria-selected={installMethod === 'download'}
                  onClick={() => setInstallMethod('download')}
                >
                  <Download size={14} aria-hidden="true" />软件内直接下载
                </button>
                <button
                  type="button"
                  role="tab"
                  className={`ui-tabs__item${installMethod === 'manual' ? ' is-active' : ''}`}
                  aria-selected={installMethod === 'manual'}
                  onClick={() => setInstallMethod('manual')}
                >
                  <FolderOpen size={14} aria-hidden="true" />手动放置到目录
                </button>
              </div>
            </div>
          </div>

          {installMethod === 'manual' ? (
            <div className="model-setup__manual-steps ui-alert ui-alert--info ui-pad-sm">
              <Info className="ui-alert__icon" size={16} aria-hidden="true" />
              <div className="ui-alert__body ui-stack">
                <strong>手动放置步骤（适合已用浏览器 / IDM / 迅雷下好文件，或复用 ComfyUI 现有目录）：</strong>
                <ol className="model-setup__olist">
                  <li>点击上方「<strong>创建目录结构</strong>」生成标准子目录，再点「<strong>打开目录</strong>」。</li>
                  <li>将下方每个权重文件放入对应的相对路径位置（文件名须完全一致）；如需下载单个文件，可直接点击右侧「<strong>加速下载</strong>」或「<strong>复制链接</strong>」。</li>
                  <li>全部放好后，点击右下角「<strong>扫描并登记模型</strong>」，软件会自动校验文件并完成登记。</li>
                </ol>
              </div>
            </div>
          ) : (
            <div className="ui-alert ui-alert--info ui-pad-sm">
              <Zap className="ui-alert__icon" size={16} aria-hidden="true" />
              <p className="ui-alert__body">
                点击右下角「<strong>一键下载缺失文件</strong>」即可通过当前加速源自动下载并校验登记。大文件支持<strong>断点续传</strong>，中途取消后再次点击会接着上次进度继续。
              </p>
            </div>
          )}

          <div className="model-setup__table-wrap ui-scroll ui-scroll--both">
            <table className="model-setup__table ui-table ui-table--compact">
              <thead>
                <tr>
                  <th scope="col">组件</th>
                  <th scope="col">目录内相对路径</th>
                  <th scope="col">大小</th>
                  <th scope="col">状态</th>
                  <th scope="col">操作</th>
                </tr>
              </thead>
              <tbody>
                {activePack.components.map((component) => {
                  const badge = componentStatusBadge(component)
                  const activeUrl = componentUrlForMirror(component, mirror, customMirror)
                  const copyPathKey = `path:${component.role}`
                  const copyUrlKey = `url:${component.role}`
                  const isDownloadingThis = jobRunning && job?.pack_id === activePack.id && job?.current_role === component.role
                  return <tr key={component.role}>
                    <td>
                      <strong>{component.label}</strong>
                      <span className="ui-hint">{component.role}</span>
                    </td>
                    <td>
                      <div className="model-setup__path-cell">
                        <code className="model-setup__code" title={component.relative_path}>{component.relative_path}</code>
                        <button
                          type="button"
                          className="ui-icon-btn ui-icon-btn--sm ui-icon-btn--ghost"
                          title="复制相对路径"
                          aria-label={`复制 ${component.label} 路径`}
                          onClick={() => void copyText(copyPathKey, component.relative_path)}
                        >
                          {copiedKey === copyPathKey ? <CheckCircle2 size={13} aria-hidden="true" /> : <Copy size={13} aria-hidden="true" />}
                        </button>
                      </div>
                    </td>
                    <td className="model-setup__size">{formatBytes(component.expected_bytes)}</td>
                    <td>
                      <span className={`ui-badge ${badge.tone}`}>
                        {isDownloadingThis ? '下载中…' : badge.label}
                      </span>
                    </td>
                    <td>
                      <div className="model-setup__row-actions ui-row">
                        {component.status !== 'present' && (
                          <button
                            type="button"
                            className="ui-btn ui-btn--secondary ui-btn--sm"
                            disabled={busy || jobRunning || !targetDir.trim()}
                            onClick={() => void startDownload([component.role])}
                          >
                            <Download size={13} aria-hidden="true" />
                            {component.status === 'partial' ? '续传' : '软件下载'}
                          </button>
                        )}
                        <a
                          className="ui-btn ui-btn--ghost ui-btn--sm"
                          href={activeUrl}
                          target="_blank"
                          rel="noreferrer"
                          title={`使用当前镜像打开下载链接：${activeUrl}`}
                        >
                          <ExternalLink size={13} aria-hidden="true" />
                          {mirror === 'huggingface' ? '官方链接' : '加速链接'}
                        </a>
                        <button
                          type="button"
                          className="ui-icon-btn ui-icon-btn--sm ui-icon-btn--ghost"
                          title="复制当前加速下载链接"
                          aria-label={`复制 ${component.label} 下载链接`}
                          onClick={() => void copyText(copyUrlKey, activeUrl)}
                        >
                          {copiedKey === copyUrlKey ? <CheckCircle2 size={13} aria-hidden="true" /> : <Copy size={13} aria-hidden="true" />}
                        </button>
                      </div>
                    </td>
                  </tr>
                })}
              </tbody>
            </table>
          </div>
        </section>
      )}
    </div>

    <footer className="model-setup__footer ui-row ui-row--between ui-pad-sm">
      <span className="ui-hint">
        {activePack
          ? activePack.registered
            ? `${activePack.name} 已校验登记，可直接生成。`
            : activePack.all_files_present
              ? `${activePack.name} 全部文件已就位，点击右侧登记即可使用。`
              : `${activePack.name} 还缺少 ${missingCount} 个文件（约需 ${formatBytes(Math.max(0, activePack.total_bytes - activePack.present_bytes))}）。`
          : '正在检查本地模型状态…'}
      </span>
      <div className="ui-row">
        <button
          type="button"
          className="ui-btn ui-btn--secondary ui-btn--sm"
          disabled={busy || jobRunning || !targetDir.trim()}
          onClick={() => void registerPack()}
        >
          <CheckCircle2 size={14} aria-hidden="true" />扫描并登记模型
        </button>
        {activePack && missingCount > 0 && (
          <button
            type="button"
            className="ui-btn ui-btn--primary ui-btn--sm"
            disabled={busy || jobRunning || !targetDir.trim()}
            onClick={() => void startDownload()}
          >
            <Download size={14} aria-hidden="true" />
            一键下载缺失文件（{missingCount}）
          </button>
        )}
      </div>
    </footer>
  </dialog>
}
