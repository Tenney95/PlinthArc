import { useCallback, useEffect, useLayoutEffect, useRef, useState, type FormEvent, type ReactNode } from 'react'
import {
  ArrowDownToLine, ArrowRight, CircleAlert, Clock3, Cpu, Dice5, ExternalLink, FolderOpen,
  Image as ImageIcon, Layers3, Monitor, Moon, Palette, Plus, RefreshCw, Sparkles, Sun, X,
} from 'lucide-react'
import { chooseDirectory, isDesktop } from './desktop'
import { WorkflowCanvas, type WorkflowEndpoint } from './WorkflowCanvas'
import { WorkflowToolbar, type WorkflowView } from './WorkflowToolbar'
import { WorkspaceSelect } from './WorkspaceSelect'
import {
  asDraft, connect, copyNode, initialImageId, loadWorkflow, makeNode, modelId, modelName, removeNode,
  updateImage, workflowKey, type Draft, type ImageNode, type WorkflowKind, type WorkflowNode,
} from './workflow'
import './styles.css'
import './WorkflowApp.css'
import './SettingsDialog.css'

type SettingsInput = { model_dir: string; output_dir: string; backend: string }
type Settings = SettingsInput & { engine: string; model_ready?: boolean; engine_ready?: boolean }
type DirectoryKey = 'model_dir' | 'output_dir'
type DirectoryAction = 'choose' | 'open'
type ThemePreference = 'system' | 'light' | 'dark'
type Generation = { prompt: string; width: number; height: number; steps: number; seed: number; offload_to_cpu: boolean }
type Run = {
  id: string
  status: 'running' | 'succeeded' | 'failed' | 'interrupted'
  error?: string | null
  request?: Generation
  report?: { generation?: Omit<Generation, 'offload_to_cpu'>; offload_to_cpu?: boolean; engine_ms?: number } | null
}
type Submission = { body: string; key: string; nodeId: string }

const API = '/api/v1'
const submissionKey = 'plintharc-submission'
const themePreferenceKey = 'plintharc.theme'
const defaultSettings: Settings = { model_dir: '', output_dir: '', engine: '', backend: 'cpu' }
const directoryFields = [
  { key: 'model_dir', label: '模型目录', hint: '选择包含 model.json 的文件夹。' },
  { key: 'output_dir', label: '产物目录', hint: '新生成的图片会保存到这里。' },
] as const
const themeOptions = [
  { value: 'dark', label: '深色', icon: Moon },
  { value: 'light', label: '浅色', icon: Sun },
  { value: 'system', label: '跟随系统', icon: Monitor },
] as const
const modelOptions = [{ value: modelId, label: modelName }]
const statuses: Record<Run['status'], string> = {
  running: '生成中', succeeded: '已完成', failed: '失败', interrupted: '已中断',
}
const statusTones: Record<Run['status'], string> = {
  running: 'primary', succeeded: 'success', failed: 'danger', interrupted: 'warning',
}

function readLocal<T>(key: string): T | null {
  try {
    return JSON.parse(window.localStorage.getItem(key) ?? 'null') as T | null
  } catch {
    return null
  }
}

function writeLocal(key: string, value: unknown) {
  try {
    if (value === null) window.localStorage.removeItem(key)
    else window.localStorage.setItem(key, JSON.stringify(value))
  } catch {
    // 禁用本地存储时，当前页面里的草稿仍可使用。
  }
}

function initialSubmission(): Submission | null {
  const saved = readLocal<Partial<Submission>>(submissionKey)
  return typeof saved?.body === 'string' && typeof saved.key === 'string'
    ? { body: saved.body, key: saved.key, nodeId: saved.nodeId ?? initialImageId } : null
}

class RequestError extends Error {
  constructor(readonly status: number, message: string) { super(message) }
}

async function request<T>(route: string, init?: RequestInit): Promise<T> {
  const response = await fetch(`${API}${route}`, { cache: 'no-store', ...init })
  const data: unknown = await response.json().catch(() => null)
  if (!response.ok) {
    const error = data && typeof data === 'object' && 'error' in data ? data.error : undefined
    throw new RequestError(response.status, typeof error === 'string' && error ? error : `请求失败（HTTP ${response.status}）`)
  }
  if (data === null) throw new Error('服务返回了无效的数据')
  return data as T
}

function errorText(error: unknown): string {
  if (error instanceof TypeError) return '无法连接本地服务，请确认服务正在运行。'
  if (typeof error === 'string' && error) return error
  return error instanceof Error ? error.message : '发生未知错误'
}

function runRoute(id: string): string {
  return `/runs/${encodeURIComponent(id)}`
}

function runTitle(run: Run): string {
  return (run.request ?? run.report?.generation)?.prompt || '图像生成'
}

function runSize(run: Run): string {
  const generation = run.report?.generation ?? run.request
  return generation ? `${generation.width} × ${generation.height}` : ''
}

function runImage(run: Run): string {
  return `${API}${runRoute(run.id)}/image`
}

function Notice({ children, tone = 'danger' }: { children: ReactNode; tone?: 'danger' | 'warning' }) {
  return <div className={`notice ui-alert ui-alert--${tone}`} role="alert">
    <CircleAlert className="ui-alert__icon" size={15} /><div className="ui-alert__body">{children}</div>
  </div>
}

function Status({ value }: { value: Run['status'] }) {
  return <span className={`run-status ui-badge ui-badge--${statusTones[value]}`} data-status={value}>
    <i className="ui-badge__dot" />{statuses[value]}
  </span>
}

function SettingsDialog({ initial, theme, onThemeChange, onClose, onSaved }: {
  initial: Settings
  theme: ThemePreference
  onThemeChange(value: ThemePreference): void
  onClose(): void
  onSaved(value: Settings): void
}) {
  const dialog = useRef<HTMLDialogElement>(null)
  const [draft, setDraft] = useState<SettingsInput>({ model_dir: initial.model_dir, output_dir: initial.output_dir, backend: initial.backend })
  const [section, setSection] = useState<'storage' | 'appearance' | 'runtime'>('storage')
  const [saving, setSaving] = useState(false)
  const [pathAction, setPathAction] = useState<{ key: DirectoryKey; action: DirectoryAction } | null>(null)
  const [error, setError] = useState('')
  const desktop = isDesktop()
  const busy = saving || pathAction !== null

  useEffect(() => {
    if (dialog.current && !dialog.current.open) dialog.current.showModal()
  }, [])

  async function actOnDirectory(key: DirectoryKey, action: DirectoryAction) {
    setError('')
    setPathAction({ key, action })
    const currentPath = draft[key]
    try {
      if (action === 'choose') {
        const path = desktop ? await chooseDirectory(currentPath) : (await request<{ path: string | null }>('/settings/directories/choose', {
          method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ start: currentPath }),
        })).path
        if (path !== null) setDraft((current) => ({ ...current, [key]: path }))
      } else {
        await request<{ opened: true }>('/settings/directories/open', {
          method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ path: currentPath }),
        })
      }
    } catch (error) {
      setError(errorText(error))
    } finally {
      setPathAction(null)
    }
  }

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (busy || section === 'appearance') return
    const missing = directoryFields.find(({ key }) => !draft[key])
    if (missing || !draft.backend.trim()) {
      setSection(missing ? 'storage' : 'runtime')
      setError(missing ? `请选择或输入${missing.label}。` : '请输入计算设备名称。')
      return
    }
    setSaving(true)
    setError('')
    try {
      const saved = await request<Settings>('/settings', {
        method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(draft),
      })
      onSaved(saved)
      onClose()
    } catch (error) {
      setError(errorText(error))
    } finally {
      setSaving(false)
    }
  }

  return <dialog className="settings-dialog ui-dialog-surface" ref={dialog} aria-labelledby="settings-title" onCancel={(event) => {
    event.preventDefault()
    if (!busy) onClose()
  }}>
    <header className="settings-header">
      <h2 id="settings-title">设置</h2>
      <button className="settings-close ui-icon-btn ui-icon-btn--ghost" type="button" onClick={onClose}
        disabled={busy} aria-label="关闭设置"><X size={18} aria-hidden="true" /></button>
    </header>
    <form className="settings-form" onSubmit={save} noValidate>
      <nav className="settings-nav" aria-label="设置分类">
        <button type="button" className="settings-nav-item" aria-pressed={section === 'storage'}
          aria-controls="settings-storage" onClick={() => setSection('storage')}>
          <FolderOpen size={18} aria-hidden="true" />文件与目录
        </button>
        <button type="button" className="settings-nav-item" aria-pressed={section === 'appearance'}
          aria-controls="settings-appearance" onClick={() => setSection('appearance')}>
          <Palette size={18} aria-hidden="true" />外观
        </button>
        <button type="button" className="settings-nav-item" aria-pressed={section === 'runtime'}
          aria-controls="settings-runtime" onClick={() => setSection('runtime')}>
          <Cpu size={18} aria-hidden="true" />推理
        </button>
      </nav>
      <div className="settings-body">
        <div className="settings-content">
          <section id="settings-storage" aria-labelledby="settings-storage-title" hidden={section !== 'storage'}>
            <h3 id="settings-storage-title" className="settings-section-title">文件与目录</h3>
            <div className="settings-card">
              {directoryFields.map(({ key, label, hint }) => <div className="ui-field" key={key}>
                <label className="ui-label" htmlFor={key}>{label}</label>
                <div className="settings-path-field">
                  <input className="ui-input" id={key} placeholder="输入绝对路径" value={draft[key]} required
                    spellCheck={false} disabled={saving} aria-describedby={`${key}-hint`}
                    onChange={(event) => setDraft({ ...draft, [key]: event.target.value })} />
                  <button type="button" className="settings-path-action settings-action ui-btn" disabled={busy}
                    aria-label={`选择${label}`} onClick={() => void actOnDirectory(key, 'choose')}>
                    {pathAction?.key === key && pathAction.action === 'choose' && <span className="ui-spinner" aria-hidden="true" />}
                    {draft[key] ? '更换' : '选择文件夹'}
                  </button>
                  <button type="button" className="settings-path-action settings-action ui-btn" disabled={busy || !draft[key]}
                    aria-label={`打开${label}`} onClick={() => void actOnDirectory(key, 'open')}>
                    {pathAction?.key === key && pathAction.action === 'open'
                      ? <span className="ui-spinner" aria-hidden="true" />
                      : <ExternalLink size={14} aria-hidden="true" />}打开文件夹
                  </button>
                </div>
                <p id={`${key}-hint`} className="ui-hint">{hint}</p>
              </div>)}
            </div>
          </section>
          <section id="settings-appearance" aria-labelledby="settings-appearance-title" hidden={section !== 'appearance'}>
            <div className="settings-card settings-theme-card">
              <div className="settings-theme-heading">
                <span className="settings-theme-icon"><Moon size={16} aria-hidden="true" /></span>
                <div>
                  <h3 id="settings-appearance-title">主题模式</h3>
                  <p className="ui-hint">切换后立即生效</p>
                </div>
              </div>
              <div className="settings-theme-options" role="radiogroup" aria-labelledby="settings-appearance-title">
                {themeOptions.map(({ value, label, icon: Icon }) => <label className="settings-theme-option" key={value}>
                  <input type="radio" name="theme" value={value} checked={theme === value}
                    onChange={() => onThemeChange(value)} />
                  <Icon size={16} aria-hidden="true" />
                  {label}
                </label>)}
              </div>
            </div>
          </section>
          <section id="settings-runtime" aria-labelledby="settings-runtime-title" hidden={section !== 'runtime'}>
            <h3 id="settings-runtime-title" className="settings-section-title">推理</h3>
            <div className="settings-card">
              <div className="ui-field">
                <label className="ui-label" htmlFor="engine">推理引擎</label>
                <input className="ui-input" id="engine" readOnly value={initial.engine} placeholder="未配置 sd-cli"
                  spellCheck={false} aria-describedby="engine-hint" />
                <p className="ui-hint" id="engine-hint">{desktop ? '通过启动环境的 PLINTHARC_ENGINE 设置。' : '通过服务启动参数 --engine 设置。'}</p>
              </div>
              <div className="ui-field">
                <label className="ui-label" htmlFor="backend">计算设备</label>
                <input className="ui-input" id="backend" value={draft.backend} required spellCheck={false}
                  disabled={saving} placeholder="如 cpu、MTL0 或 CUDA0" aria-describedby="backend-hint"
                  onChange={(event) => setDraft({ ...draft, backend: event.target.value })} />
                <p className="ui-hint" id="backend-hint">设备名称以 sd-cli --list-devices 输出为准。</p>
              </div>
            </div>
          </section>
        </div>
        {(section !== 'appearance' || error) && <footer className="settings-footer">
          {error && <Notice>{error}</Notice>}
          {section !== 'appearance' && <div className="settings-actions">
            <button type="button" className="settings-action settings-action--quiet ui-btn" onClick={onClose} disabled={busy}>取消</button>
            <button type="submit" className="settings-action ui-btn" disabled={busy}>
              {saving && <span className="ui-spinner" aria-hidden="true" />}保存设置
            </button>
          </div>}
        </footer>}
      </div>
    </form>
  </dialog>
}

function RunList({ runs, selectedId, onSelect, refreshing, onRefresh }: {
  runs: Run[]; selectedId: string | null; onSelect(id: string): void; refreshing: boolean; onRefresh(): void
}) {
  return <>
    <div className="panel-heading ui-card__header"><Clock3 size={17} /><h2 className="ui-card__title">运行历史</h2>
      <button type="button" className="icon-button ui-icon-btn" onClick={onRefresh} disabled={refreshing} aria-label="刷新历史" title="刷新历史">{refreshing ? <span className="ui-spinner" aria-hidden="true" /> : <RefreshCw size={15} />}</button></div>
    {runs.length ? <ul className="run-list">
      {runs.map((run) => <li key={run.id}>
        <button type="button" className={`run-row ui-card ui-card--interactive${run.id === selectedId ? ' is-selected' : ''}`} aria-pressed={run.id === selectedId} onClick={() => onSelect(run.id)}>
          <div className="run-thumb">{run.status === 'succeeded' ? <img src={runImage(run)} alt="" loading="lazy" /> : <ImageIcon size={17} />}</div>
          <div className="run-row-body"><strong title={runTitle(run)}>{runTitle(run)}</strong><span>{runSize(run) || '单张图片'}</span></div>
          <Status value={run.status} />
        </button>
      </li>)}
    </ul> : <div className="panel-empty ui-empty"><p className="ui-empty__desc">暂无运行记录</p></div>}
  </>
}

function SelectedRun({ run, onReuse }: { run: Run; onReuse(): void }) {
  const generation = run.report?.generation ?? run.request
  return <section className="run-inspector" aria-labelledby="run-inspector-title">
    <div className="run-inspector-heading"><h3 id="run-inspector-title" className="ui-card__title">运行详情</h3><Status value={run.status} /></div>
    {generation && <dl className="run-data">
      <div><dt>尺寸</dt><dd>{runSize(run)}</dd></div>
      <div><dt>种子</dt><dd>{generation.seed}</dd></div>
      {typeof run.report?.engine_ms === 'number' && <div><dt>推理耗时</dt><dd>{(run.report.engine_ms / 1000).toFixed(1)} 秒</dd></div>}
    </dl>}
    {run.error && <Notice>{run.error}</Notice>}
    {generation && <div className="run-inspector-actions">
      <button type="button" className="quiet-button ui-btn ui-btn--secondary" onClick={onReuse}><ArrowRight size={14} />用这些设置</button>
      {run.status === 'succeeded' && <a className="quiet-button ui-btn ui-btn--secondary" href={runImage(run)} download="PlinthArc.png"><ArrowDownToLine size={14} />下载图片</a>}
    </div>}
  </section>
}

const numberFields = [
  ['width', '宽度', 64, 2048, 32], ['height', '高度', 64, 2048, 32],
  ['steps', '步数', 1, 50, 1], ['seed', '种子', 0, 4294967295, 1],
] as const

function ImageNodePanel({
  node, run, canSubmit, confirming, submitting, issue, onDraft, onSubmit, onResult,
}: {
  node: ImageNode; run?: Run; canSubmit: boolean; confirming: boolean; submitting: boolean; issue: string
  onDraft(draft: Draft): void; onSubmit(event: FormEvent<HTMLFormElement>): void; onResult(run: Run): void
}) {
  const { draft } = node
  const working = submitting || run?.status === 'running'
  return <article className="workflow-node-content workflow-image-node">
    <div className="workflow-node__heading ui-card__header" data-workflow-drag-handle>
      <ImageIcon size={17} aria-hidden="true" />
      <h2 className="ui-card__title">图像生成</h2>
      {run && <Status value={run.status} />}
    </div>
    <div className="workflow-node__scroll" data-workflow-interactive>
      <form className="workflow-node__form" onSubmit={onSubmit}>
        <div className="ui-field">
          <label className="ui-label" htmlFor={`${node.id}-prompt`}>提示词</label>
          <textarea className="ui-textarea" id={`${node.id}-prompt`} placeholder="描述你想生成的画面"
            aria-label="提示词" value={draft.prompt} required={!confirming}
            onChange={(event) => onDraft({ ...draft, prompt: event.target.value })} />
        </div>
        <div className="field-grid">
          {numberFields.map(([key, label, min, max, step]) =>
            <div className="ui-field" key={key}>
              <label className="ui-label" htmlFor={`${node.id}-${key}`}>{label}</label>
              <div className={key === 'seed' ? 'number-field ui-input-group' : 'number-field'}>
                <input className="ui-input" id={`${node.id}-${key}`} type="number" required={!confirming}
                  min={min} max={max} step={step} value={draft[key]}
                  onChange={(event) => onDraft({ ...draft, [key]: event.target.value })} />
                {key === 'seed' && <button type="button" className="ui-icon-btn ui-icon-btn--sm ui-icon-btn--ghost"
                  title="随机种子" aria-label="随机种子"
                  onClick={() => onDraft({ ...draft, seed: String(crypto.getRandomValues(new Uint32Array(1))[0]) })}><Dice5 size={15} /></button>}
              </div>
            </div>)}
        </div>
        <div className="toggle-label ui-label">
          <span id={`${node.id}-offload-label`}>权重卸载到 CPU</span>
          <button type="button" className="ui-switch" role="switch" aria-labelledby={`${node.id}-offload-label`}
            aria-checked={draft.offload_to_cpu} onClick={() => onDraft({ ...draft, offload_to_cpu: !draft.offload_to_cpu })} />
        </div>
        <button className="ui-btn ui-btn--primary ui-btn--block" type="submit" formNoValidate={confirming} disabled={!canSubmit}>
          {working ? <span className="ui-spinner" aria-hidden="true" /> : <Sparkles size={15} />}
          {submitting ? '提交中' : confirming ? '确认上次提交' : working ? '生成中' : '生成图片'}
        </button>
        {issue && <Notice tone="warning">{issue}</Notice>}
      </form>
      {run?.status === 'succeeded' && <button type="button" className="workflow-node__result ui-btn ui-btn--secondary"
        onClick={() => onResult(run)} aria-label="查看生成结果">
        <img src={runImage(run)} alt="" loading="lazy" decoding="async" draggable={false} />
        <span>查看生成结果</span><ArrowRight size={14} aria-hidden="true" />
      </button>}
      {run?.error && <div className="workflow-node__error"><Notice>{run.error}</Notice></div>}
    </div>
  </article>
}

export default function App() {
  const [view, setView] = useState<WorkflowView>('create')
  const [theme, setTheme] = useState<ThemePreference>(() => {
    const saved = readLocal<ThemePreference>(themePreferenceKey)
    return saved === 'light' || saved === 'dark' ? saved : 'system'
  })
  const [graph, setGraph] = useState(() => loadWorkflow(readLocal(workflowKey), readLocal('plintharc-draft')))
  const [settings, setSettings] = useState<Settings | null>(null)
  const [settingsOpen, setSettingsOpen] = useState(false)
  const [settingsError, setSettingsError] = useState('')
  const [runs, setRuns] = useState<Run[]>([])
  const [historyReady, setHistoryReady] = useState(false)
  const [refreshing, setRefreshing] = useState(false)
  const [historyError, setHistoryError] = useState('')
  const [pollError, setPollError] = useState('')
  const [selectedNodeId, setSelectedNodeId] = useState<string | null>(null)
  const [selectedRunId, setSelectedRunId] = useState<string | null>(null)
  const [submittingNode, setSubmittingNode] = useState<string | null>(null)
  const submissionLock = useRef(false)
  const [submitError, setSubmitError] = useState<{ nodeId: string; message: string } | null>(null)
  const [pending, setPending] = useState(initialSubmission)
  const viewportCenter = useRef({ x: 445, y: 290 })

  useLayoutEffect(() => {
    const system = window.matchMedia('(prefers-color-scheme: dark)')
    const sync = () => {
      document.documentElement.dataset.theme = theme === 'system' ? (system.matches ? 'dark' : 'light') : theme
    }
    sync()
    if (theme !== 'system') return
    system.addEventListener('change', sync)
    return () => system.removeEventListener('change', sync)
  }, [theme])

  const loadSettings = useCallback(async (signal?: AbortSignal) => {
    try {
      const next = await request<Settings>('/settings', { signal })
      if (!signal?.aborted) {
        setSettings(next)
        setSettingsError('')
      }
    } catch (error) {
      if (!signal?.aborted) setSettingsError(errorText(error))
    }
  }, [])

  const loadRuns = useCallback(async (signal?: AbortSignal) => {
    setRefreshing(true)
    try {
      const next = await request<Run[]>('/runs', { signal })
      if (!signal?.aborted) {
        setRuns((current) => next.map((run) => {
          const existing = current.find((item) => item.id === run.id)
          return run.status === 'running' && existing && existing.status !== 'running' ? existing : run
        }))
        setHistoryError('')
        setHistoryReady(true)
        setSelectedRunId((current) => current && next.some((run) => run.id === current) ? current : next[0]?.id ?? null)
      }
    } catch (error) {
      if (!signal?.aborted) {
        setHistoryReady(false)
        setHistoryError(errorText(error))
      }
    } finally {
      if (!signal?.aborted) setRefreshing(false)
    }
  }, [])

  useEffect(() => {
    const controller = new AbortController()
    void loadSettings(controller.signal)
    void loadRuns(controller.signal)
    return () => controller.abort()
  }, [loadSettings, loadRuns])

  useEffect(() => { writeLocal(workflowKey, graph) }, [graph])

  const runningIds = runs.filter((run) => run.status === 'running').map((run) => run.id).join(',')
  useEffect(() => {
    if (!runningIds) return
    const controller = new AbortController()
    const ids = runningIds.split(',')
    let timer: ReturnType<typeof setTimeout>
    async function poll() {
      const results = await Promise.allSettled(ids.map((id) => request<Run>(runRoute(id), { signal: controller.signal })))
      if (controller.signal.aborted) return
      const updated = results.flatMap((result) => result.status === 'fulfilled' ? [result.value] : [])
      setRuns((current) => current.map((run) => run.status === 'running'
        ? updated.find((next) => next.id === run.id) ?? run
        : run))
      setPollError(updated.length === ids.length ? '' : '运行状态读取中断，正在重试。')
      timer = setTimeout(() => void poll(), 1200)
    }
    timer = setTimeout(() => void poll(), 1200)
    return () => { controller.abort(); clearTimeout(timer) }
  }, [runningIds])

  const modelReady = Boolean(settings?.model_dir) && settings?.model_ready !== false
  const engineReady = Boolean(settings?.engine) && settings?.engine_ready !== false
  const configured = modelReady && engineReady && Boolean(settings?.output_dir && settings.backend)
  const savedRun = runs.find((run) => run.id === selectedRunId)
  const connectionMessage = settingsError || historyError || (runningIds && pollError)

  function hasModel(node: ImageNode) {
    return graph.edges.some((edge) => edge.target.nodeId === node.id)
  }

  function allowed(node: ImageNode) {
    if (settingsError || !historyReady || refreshing || submittingNode || !configured || !hasModel(node)) return false
    if (pending) return pending.nodeId === node.id
    return !runningIds && Boolean(node.draft.prompt.trim())
  }

  async function submit(event: FormEvent<HTMLFormElement>, node: ImageNode) {
    event.preventDefault()
    if (!allowed(node) || submissionLock.current) return
    const draft = node.draft
    const generation: Generation = {
      prompt: draft.prompt, width: Number(draft.width), height: Number(draft.height),
      steps: Number(draft.steps), seed: Number(draft.seed), offload_to_cpu: draft.offload_to_cpu,
    }
    const submission = pending ?? { body: JSON.stringify(generation), key: crypto.randomUUID(), nodeId: node.id }
    submissionLock.current = true
    setPending(submission)
    writeLocal(submissionKey, submission)
    setSubmittingNode(node.id)
    setSubmitError(null)
    try {
      const run = await request<Run>('/runs', {
        method: 'POST', headers: { 'Content-Type': 'application/json', 'Idempotency-Key': submission.key }, body: submission.body,
      })
      setPending(null)
      writeLocal(submissionKey, null)
      setRuns((current) => {
        const known = current.find((item) => item.id === run.id)
        const latest = known && known.status !== 'running' && run.status === 'running' ? known : run
        return [latest, ...current.filter((item) => item.id !== run.id)]
      })
      setGraph((current) => updateImage(current, node.id, { runId: run.id }))
      setSelectedRunId(run.id)
    } catch (error) {
      if (error instanceof RequestError && error.status >= 400 && error.status < 500 && error.status !== 408) {
        setPending(null)
        writeLocal(submissionKey, null)
        setSubmitError({ nodeId: node.id, message: errorText(error) })
      } else {
        setSubmitError({ nodeId: node.id, message: '未收到提交回执。再次确认会沿用同一次提交。' })
      }
      await loadRuns()
    } finally {
      submissionLock.current = false
      setSubmittingNode(null)
    }
  }

  function addNode(kind: WorkflowKind, draft?: Draft, position?: { x: number; y: number }) {
    const { x, y } = viewportCenter.current
    const offset = ((graph.nodes.length % 4) - 1) * 26
    const node = makeNode(kind, crypto.randomUUID(), position ?? { x: x - 130 + offset, y: y - 90 + offset }, draft)
    setGraph((current) => ({ ...current, nodes: [...current.nodes, node] }))
    setSelectedNodeId(node.id)
    setView('create')
  }

  function reuse(run: Run) {
    const generation = run.report?.generation ?? run.request
    if (!generation) return
    const draft = asDraft({
      ...generation, width: String(generation.width), height: String(generation.height),
      steps: String(generation.steps), seed: String(generation.seed),
      offload_to_cpu: run.report?.offload_to_cpu ?? run.request?.offload_to_cpu,
    })
    const image = graph.nodes.find((node) => node.kind === 'image' && node.id === selectedNodeId)
      ?? graph.nodes.find((node) => node.kind === 'image')
    if (image) {
      setGraph((current) => updateImage(current, image.id, { draft }))
      setSelectedNodeId(image.id)
      setView('create')
    } else addNode('image', draft)
    setSubmitError(null)
  }

  const onViewportChange = useCallback((center: { x: number; y: number }) => {
    viewportCenter.current = center
  }, [])

  function onConnect(source: WorkflowEndpoint, target: WorkflowEndpoint) {
    setGraph((current) => connect(current, source, target))
  }

  function duplicateNode(node: WorkflowNode) {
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
    return pending?.nodeId !== node.id && submittingNode !== node.id
      && (node.kind === 'model' || !runs.some((run) => run.id === node.runId && run.status === 'running'))
  }

  function deleteNode(node: WorkflowNode) {
    if (!canDeleteNode(node)) return
    setGraph((current) => removeNode(current, node.id))
    setSelectedNodeId((current) => current === node.id ? null : current)
    setSubmitError((current) => current?.nodeId === node.id ? null : current)
  }

  function renderNode(node: WorkflowNode) {
    if (node.kind === 'model') return <article className="workflow-node-content workflow-model-node">
      <div className="workflow-node__heading ui-card__header" data-workflow-drag-handle>
        <Layers3 size={17} aria-hidden="true" /><h2 className="ui-card__title">模型</h2>
      </div>
      <div className="workflow-model-node__body">
        <div className="ui-field">
          <label className="ui-label" htmlFor={`model-${node.id}`}>选择模型</label>
          <WorkspaceSelect id={`model-${node.id}`} label="选择模型" value={node.model} options={modelOptions} />
        </div>
        {modelReady
          ? <span className="ui-badge ui-badge--success"><i className="ui-badge__dot" />模型已就绪</span>
          : <button type="button" className="ui-btn ui-btn--link" onClick={() => setSettingsOpen(true)}>设置模型目录</button>}
      </div>
    </article>
    const run = runs.find((item) => item.id === node.runId)
    const issue = !hasModel(node) ? '将模型节点的输出连到此节点。'
      : settings && !configured ? '请检查模型、引擎和产物目录设置。'
        : submitError?.nodeId === node.id ? submitError.message : ''
    return <ImageNodePanel node={node} run={run} canSubmit={allowed(node)} issue={issue}
      submitting={submittingNode === node.id} confirming={pending?.nodeId === node.id}
      onDraft={(draft) => setGraph((current) => updateImage(current, node.id, { draft }))}
      onSubmit={(event) => void submit(event, node)}
      onResult={(result) => { setSelectedRunId(result.id); setView('history') }} />
  }

  return <main className="workflow-app" aria-label="PlinthArc">
    <WorkflowCanvas
      nodes={graph.nodes} edges={graph.edges} selectedId={selectedNodeId} renderNode={renderNode}
      onSelect={setSelectedNodeId} onViewportChange={onViewportChange}
      onAddNode={(kind, position) => addNode(kind, undefined, position)}
      onCopyNode={duplicateNode} onDeleteNode={deleteNode} canDeleteNode={canDeleteNode}
      onTogglePositionLock={(id) => setGraph((current) => ({ ...current, nodes: current.nodes.map((node) =>
        node.id === id ? { ...node, positionLocked: !node.positionLocked } : node) }))}
      onMove={(id, point) => setGraph((current) => ({ ...current, nodes: current.nodes.map((node) =>
        node.id === id && !node.positionLocked ? { ...node, ...point } : node) }))}
      onConnect={onConnect}
      onRemoveEdge={(id) => setGraph((current) => ({ ...current, edges: current.edges.filter((edge) => edge.id !== id) }))}
      empty={<div className="ui-empty"><p className="ui-empty__desc">右键画布或点击左侧加号添加节点。</p></div>}
    />
    <WorkflowToolbar view={view} onChangeView={setView} onOpenSettings={() => setSettingsOpen(true)}
      onAddNode={(kind) => addNode(kind)} />
    {view === 'history' && <aside className="workflow-history side-panel ui-card" data-view="history" aria-label="运行历史">
      <button className="workflow-history__close ui-icon-btn ui-icon-btn--sm" type="button"
        onClick={() => setView('create')} aria-label="关闭历史"><X size={16} /></button>
      <RunList runs={runs} selectedId={selectedRunId} onSelect={setSelectedRunId} refreshing={refreshing}
        onRefresh={() => void loadRuns()} />
      {savedRun?.status === 'succeeded' && <img className="workflow-history__preview" src={runImage(savedRun)} alt="生成结果" loading="lazy" />}
      {savedRun && <SelectedRun run={savedRun} onReuse={() => reuse(savedRun)} />}
    </aside>}
    {connectionMessage && <div className="workflow-connection-notice"><Notice>{connectionMessage}
      <button type="button" className="link-button ui-btn ui-btn--link" disabled={refreshing}
        onClick={() => { void loadSettings(); void loadRuns() }}>重试连接</button>
    </Notice></div>}
    {settingsOpen && <SettingsDialog initial={settings ?? defaultSettings} theme={theme}
      onThemeChange={(value) => { setTheme(value); writeLocal(themePreferenceKey, value) }}
      onClose={() => setSettingsOpen(false)}
      onSaved={(saved) => { setSettings(saved); setSettingsError(''); setSubmitError(null) }} />}
  </main>
}
