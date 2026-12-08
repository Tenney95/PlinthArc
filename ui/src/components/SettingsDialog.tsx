import { useEffect, useRef, useState, type FormEvent } from 'react'
import { ArrowUpRight, Cpu, ExternalLink, FolderOpen, HardDriveDownload, Info, LayoutTemplate, Monitor, Moon, Palette, Sun, X } from 'lucide-react'
import { chooseLocalDirectory, errorText, request } from '../api'
import { isDesktop } from '../desktop'
import { displayDirectoryPath } from '../path'
import type { DirectoryAction, DirectoryKey, Settings, SettingsInput, ThemePreference } from '../types'
import { Notice } from './Feedback'
import { ModelSetupPanel } from './ModelSetupPanel'

export type SettingsSection = 'storage' | 'models' | 'appearance' | 'runtime' | 'about'

const directoryFields = [
  { key: 'model_dir', label: '模型目录', hint: '内置模型需要此目录包含 model.json。使用已装插件时可留空。', required: false },
  { key: 'output_dir', label: '产物目录', hint: '新生成的图片会保存到这里。', required: true },
] as const

const themeOptions = [
  { value: 'dark', label: '深色', icon: Moon },
  { value: 'light', label: '浅色', icon: Sun },
  { value: 'system', label: '跟随系统', icon: Monitor },
] as const

export function SettingsDialog({
  initial,
  initialSection = 'storage',
  needsModelSetup = false,
  theme,
  onThemeChange,
  onModelsChanged,
  onClose,
  onSaved,
}: {
  initial: Settings
  initialSection?: SettingsSection
  needsModelSetup?: boolean
  theme: ThemePreference
  onThemeChange(value: ThemePreference): void
  onModelsChanged?: () => void
  onClose(): void
  onSaved(value: Settings): void
}) {
  const dialog = useRef<HTMLDialogElement>(null)
  const [draft, setDraft] = useState<SettingsInput>({ model_dir: initial.model_dir, output_dir: initial.output_dir, backend: initial.backend })
  const [section, setSection] = useState<SettingsSection>(initialSection)
  const [saving, setSaving] = useState(false)
  const [modelSetupBusy, setModelSetupBusy] = useState(false)
  const [pathAction, setPathAction] = useState<{ key: DirectoryKey; action: DirectoryAction } | null>(null)
  const [error, setError] = useState('')
  const prevInitialModelDir = useRef(initial.model_dir)
  const desktop = isDesktop()
  const busy = saving || pathAction !== null || modelSetupBusy

  useEffect(() => {
    if (dialog.current && !dialog.current.open) dialog.current.showModal()
  }, [])

  useEffect(() => {
    if (initial.model_dir !== prevInitialModelDir.current) {
      setDraft((current) => (
        current.model_dir === prevInitialModelDir.current
          ? { ...current, model_dir: initial.model_dir }
          : current
      ))
      prevInitialModelDir.current = initial.model_dir
    }
  }, [initial.model_dir])

  async function actOnDirectory(key: DirectoryKey, action: DirectoryAction) {
    setError('')
    setPathAction({ key, action })
    const currentPath = draft[key]
    try {
      if (action === 'choose') {
        const path = await chooseLocalDirectory(displayDirectoryPath(currentPath))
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
    if (busy || section === 'models' || section === 'appearance' || section === 'about') return
    const missing = directoryFields.find(({ key, required }) => required && !draft[key])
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
    <header className="settings-header ui-row ui-row--between ui-pad-sm">
      <h2 id="settings-title" className="ui-title">设置</h2>
      <button className="ui-close-btn" type="button" onClick={onClose}
        disabled={busy} aria-label="关闭设置"><X size={18} aria-hidden="true" /></button>
    </header>
    <form className="settings-form" onSubmit={save} noValidate>
      <nav className="settings-nav ui-stack ui-pad-sm" aria-label="设置分类">
        <button type="button" className={`settings-nav-item ui-menu__item ui-pad-sm${section === 'storage' ? ' is-active' : ''}`} aria-pressed={section === 'storage'}
          aria-controls="settings-storage" onClick={() => setSection('storage')}>
          <FolderOpen size={18} aria-hidden="true" />文件与目录
        </button>
        <button type="button" className={`settings-nav-item ui-menu__item ui-pad-sm${section === 'models' ? ' is-active' : ''}`} aria-pressed={section === 'models'}
          aria-controls="settings-models" onClick={() => setSection('models')}>
          <HardDriveDownload size={18} aria-hidden="true" />
          <span>模型安装</span>
          {needsModelSetup && <span className="settings-nav-dot" aria-hidden="true" />}
        </button>
        <button type="button" className={`settings-nav-item ui-menu__item ui-pad-sm${section === 'appearance' ? ' is-active' : ''}`} aria-pressed={section === 'appearance'}
          aria-controls="settings-appearance" onClick={() => setSection('appearance')}>
          <Palette size={18} aria-hidden="true" />外观
        </button>
        <button type="button" className={`settings-nav-item ui-menu__item ui-pad-sm${section === 'runtime' ? ' is-active' : ''}`} aria-pressed={section === 'runtime'}
          aria-controls="settings-runtime" onClick={() => setSection('runtime')}>
          <Cpu size={18} aria-hidden="true" />推理
        </button>
        <button type="button" className={`settings-nav-item ui-menu__item ui-pad-sm${section === 'about' ? ' is-active' : ''}`} aria-pressed={section === 'about'}
          aria-controls="settings-about" onClick={() => setSection('about')}>
          <Info size={18} aria-hidden="true" />关于
        </button>
      </nav>
      <div className="settings-body">
        {section === 'models' ? (
          <section id="settings-models" className="settings-models-panel" aria-labelledby="settings-models-title">
            <ModelSetupPanel
              initialTargetDir={displayDirectoryPath(draft.model_dir)}
              onModelsChanged={() => onModelsChanged?.()}
              onBusyChange={setModelSetupBusy}
            />
          </section>
        ) : (
        <div className="settings-content ui-scroll ui-pad-sm">
          <section id="settings-storage" aria-labelledby="settings-storage-title" hidden={section !== 'storage'}>
            <h3 id="settings-storage-title" className="settings-section-title ui-card__title">文件与目录</h3>
            <div className="settings-card ui-card ui-pad-sm">
              {directoryFields.map(({ key, label, hint, required }) => <div className="ui-field" key={key}>
                <label className="ui-label" htmlFor={key}>{label}</label>
                <div className="settings-path-field">
                  <input className="ui-input ui-input--sm" id={key} placeholder="输入绝对路径"
                    value={draft[key] === initial[key] ? displayDirectoryPath(draft[key]) : draft[key]} required={required}
                    spellCheck={false} disabled={saving} aria-describedby={`${key}-hint`}
                    onChange={(event) => setDraft({ ...draft, [key]: event.target.value })} />
                  <button type="button" className="ui-btn ui-btn--secondary ui-btn--sm" disabled={busy}
                    aria-label={`选择${label}`} onClick={() => void actOnDirectory(key, 'choose')}>
                    {pathAction?.key === key && pathAction.action === 'choose' && <span className="ui-spinner" aria-hidden="true" />}
                    {draft[key] ? '更换' : '选择文件夹'}
                  </button>
                  <button type="button" className="ui-btn ui-btn--secondary ui-btn--sm" disabled={busy || !draft[key]}
                    aria-label={`打开${label}`} onClick={() => void actOnDirectory(key, 'open')}>
                    {pathAction?.key === key && pathAction.action === 'open'
                      ? <span className="ui-spinner" aria-hidden="true" />
                      : <ExternalLink size={14} aria-hidden="true" />}打开文件夹
                  </button>
                </div>
                <p id={`${key}-hint`} className="ui-hint">{hint}</p>
              </div>)}
              <div className="ui-field">
                <div className="settings-about-row">
                  <div className="settings-about-meta">
                    <span className="ui-label">模型安装引导</span>
                    <p className="ui-hint">支持手动放置模型文件并自动校验登记，或在软件内使用国内加速源（HF-Mirror）直接下载。</p>
                  </div>
                  <button
                    type="button"
                    className="ui-btn ui-btn--secondary ui-btn--sm"
                    disabled={busy}
                    onClick={() => setSection('models')}
                  >
                    <HardDriveDownload size={14} aria-hidden="true" />
                    前往模型安装
                  </button>
                </div>
              </div>
            </div>
          </section>
          <section id="settings-appearance" aria-labelledby="settings-appearance-title" hidden={section !== 'appearance'}>
            <div className="settings-theme-card ui-card ui-pad-sm">
              <div className="settings-theme-heading ui-row">
                <span className="settings-theme-icon"><Moon size={16} aria-hidden="true" /></span>
                <div>
                  <h3 id="settings-appearance-title" className="ui-card__title">主题模式</h3>
                  <p className="ui-hint">切换后立即生效</p>
                </div>
              </div>
              <div className="settings-theme-options" role="radiogroup" aria-labelledby="settings-appearance-title">
                {themeOptions.map(({ value, label, icon: Icon }) => <label
                  className={`settings-theme-option ui-card ui-card--interactive ui-pad-sm${theme === value ? ' is-selected' : ''}`} key={value}>
                  <input type="radio" name="theme" value={value} checked={theme === value}
                    onChange={() => onThemeChange(value)} />
                  <Icon size={16} aria-hidden="true" />
                  {label}
                </label>)}
              </div>
            </div>
          </section>
          <section id="settings-runtime" aria-labelledby="settings-runtime-title" hidden={section !== 'runtime'}>
            <h3 id="settings-runtime-title" className="settings-section-title ui-card__title">推理</h3>
            <div className="settings-card ui-card ui-pad-sm">
              <div className="ui-field">
                <label className="ui-label" htmlFor="engine">推理引擎</label>
                <input className="ui-input ui-input--sm" id="engine" readOnly value={displayDirectoryPath(initial.engine)} placeholder="未配置 sd-cli"
                  spellCheck={false} aria-describedby="engine-hint" />
                <p className="ui-hint" id="engine-hint">{desktop ? '通过启动环境的 PLINTHARC_ENGINE 设置。' : '通过服务启动参数 --engine 设置。'}</p>
              </div>
              <div className="ui-field">
                <label className="ui-label" htmlFor="backend">计算设备</label>
                <input className="ui-input ui-input--sm" id="backend" value={draft.backend} required spellCheck={false}
                  disabled={saving} placeholder="如 cpu、MTL0 或 CUDA0" aria-describedby="backend-hint"
                  onChange={(event) => setDraft({ ...draft, backend: event.target.value })} />
                <p className="ui-hint" id="backend-hint">设备名称以 sd-cli --list-devices 输出为准。</p>
              </div>
            </div>
          </section>
          <section id="settings-about" aria-labelledby="settings-about-title" hidden={section !== 'about'}>
            <h3 id="settings-about-title" className="settings-section-title ui-card__title">关于</h3>
            <div className="settings-card ui-card ui-pad-sm">
              <div className="settings-about-row">
                <div className="settings-about-meta">
                  <div className="ui-row">
                    <strong className="ui-card__title">PlinthArc</strong>
                    <span className="ui-badge ui-badge--primary">v0.1.0</span>
                  </div>
                  <p className="ui-hint">本地图像与视频生成工作台，由 Rust Plinth 运行时与 Arc 节点画布驱动。</p>
                </div>
              </div>
              <div className="ui-field">
                <div className="settings-about-row">
                  <div className="settings-about-meta">
                    <span className="ui-label">参考卡片模板页</span>
                    <p className="ui-hint">浏览 16 组 1:1 复刻的小组件卡片样式、叠加对照与推测动效。</p>
                  </div>
                  <button type="button" className="ui-btn ui-btn--secondary ui-btn--sm" onClick={() => {
                    onClose()
                    window.location.hash = '#/gallery'
                  }}>
                    <LayoutTemplate size={14} aria-hidden="true" />
                    打开卡片预览页
                    <ArrowUpRight size={14} aria-hidden="true" />
                  </button>
                </div>
              </div>
            </div>
          </section>
        </div>
        )}
        {section !== 'models' && (((section !== 'appearance' && section !== 'about') || error)) && <footer className="settings-footer ui-pad-sm">
          {error && <Notice>{error}</Notice>}
          {section !== 'appearance' && section !== 'about' && <div className="settings-actions ui-row">
            <button type="button" className="ui-btn ui-btn--secondary ui-btn--sm" onClick={onClose} disabled={busy}>取消</button>
            <button type="submit" className="ui-btn ui-btn--primary ui-btn--sm" disabled={busy}>
              {saving && <span className="ui-spinner" aria-hidden="true" />}保存设置
            </button>
          </div>}
        </footer>}
      </div>
    </form>
  </dialog>
}
