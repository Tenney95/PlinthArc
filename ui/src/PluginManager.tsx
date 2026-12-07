import { useLayoutEffect, useRef, useState, type FormEvent, type KeyboardEvent } from 'react'
import { Blocks, CircleAlert, Download, FolderOpen, Info, RefreshCw, Search, X } from 'lucide-react'
import { chooseLocalDirectory, errorText, request } from './api'
import { modelId, modelName } from './workflow'
import './PluginManager.css'

export type Plugin = {
  id: string
  model_id: string
  variant: string
  revision: string
  enabled: boolean
  available: boolean
}

type PluginManagerProps = {
  plugins: Plugin[] | null
  loading: boolean
  loadError: string
  onRefresh(): void
  onUpsert(plugin: Plugin): void
  onRemove(id: string): void
  onClose(): void
}

const tabs = [
  { id: 'installed', label: '已装插件', icon: Blocks },
  { id: 'install', label: '安装插件', icon: Download },
] as const
type Tab = typeof tabs[number]['id']

export function pluginName(plugin: Plugin) {
  return plugin.model_id === modelId ? modelName : plugin.model_id
}

export function PluginManager({ plugins, loading, loadError, onRefresh, onUpsert, onRemove, onClose }: PluginManagerProps) {
  const dialog = useRef<HTMLDialogElement>(null)
  const tabButtons = useRef<Partial<Record<Tab, HTMLButtonElement>>>({})
  const cancelButton = useRef<HTMLButtonElement>(null)
  const removeButton = useRef<HTMLButtonElement>(null)
  const [tab, setTab] = useState<Tab>('installed')
  const [search, setSearch] = useState('')
  const [directory, setDirectory] = useState('')
  const [pending, setPending] = useState('')
  const [feedback, setFeedback] = useState<{ message: string; error?: boolean }>()
  const [confirmation, setConfirmation] = useState<Plugin>()
  const busy = Boolean(pending)
  const query = search.trim().toLowerCase()
  const filtered = plugins?.filter((plugin) =>
    [pluginName(plugin), plugin.model_id, plugin.variant, plugin.revision, plugin.id].some((value) => value.toLowerCase().includes(query)))

  useLayoutEffect(() => {
    if (dialog.current && !dialog.current.open) {
      dialog.current.showModal()
      tabButtons.current.installed?.focus()
    }
  }, [])

  useLayoutEffect(() => {
    if (confirmation) cancelButton.current?.focus()
    else if (removeButton.current) {
      removeButton.current.focus()
      removeButton.current = null
    }
  }, [confirmation])

  function changeTab(next: Tab, focus = false) {
    setTab(next)
    setFeedback(undefined)
    removeButton.current = null
    setConfirmation(undefined)
    if (focus) tabButtons.current[next]?.focus()
  }

  function navigateTabs(event: KeyboardEvent<HTMLDivElement>) {
    if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight' && event.key !== 'Home' && event.key !== 'End') return
    event.preventDefault()
    const next = event.key === 'Home' ? 'installed'
      : event.key === 'End' ? 'install' : tab === 'installed' ? 'install' : 'installed'
    changeTab(next, true)
  }

  async function perform(label: string, action: () => Promise<void>) {
    if (busy) return
    setPending(label)
    setFeedback(undefined)
    try {
      await action()
    } catch (error) {
      setFeedback({ message: errorText(error), error: true })
    } finally {
      setPending('')
    }
  }

  function install(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!directory.trim()) return
    void perform('正在校验模型包…', async () => {
      const plugin = await request<Plugin>('/plugins', {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ directory: directory.trim() }),
      })
      onUpsert(plugin)
      setDirectory('')
      setSearch('')
      changeTab('installed', true)
      setFeedback({ message: `已安装 ${pluginName(plugin)} · ${plugin.variant}` })
    })
  }

  function toggle(plugin: Plugin) {
    void perform('正在保存插件状态…', async () => {
      const saved = await request<Plugin>(`/plugins/${encodeURIComponent(plugin.id)}`, {
        method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ enabled: !plugin.enabled }),
      })
      onUpsert(saved)
      setFeedback({ message: saved.enabled ? '已启用插件。' : '已停用插件。' })
    })
  }

  function cancelRemoval() {
    setConfirmation(undefined)
  }

  function uninstall(plugin: Plugin) {
    void perform('正在卸载插件…', async () => {
      await request<void>(`/plugins/${encodeURIComponent(plugin.id)}`, { method: 'DELETE' })
      onRemove(plugin.id)
      removeButton.current = null
      setConfirmation(undefined)
      tabButtons.current.installed?.focus()
      setFeedback({ message: '已卸载插件。' })
    })
  }

  return <dialog ref={dialog} className="plugin-manager ui-dialog-surface" aria-labelledby="plugin-manager-title"
    onClose={onClose} onCancel={(event) => {
      if (busy || confirmation) event.preventDefault()
      if (!busy && confirmation) cancelRemoval()
    }}>
    <header className="plugin-manager__header ui-stack ui-pad-sm">
      <div className="ui-row ui-row--between">
        <h2 id="plugin-manager-title" className="ui-title">插件管理</h2>
        <div className="ui-row">
          <button type="button" className="ui-icon-btn ui-icon-btn--sm" aria-label="刷新插件列表" title="刷新插件列表"
            disabled={busy || loading} onClick={() => { setFeedback(undefined); onRefresh() }}>
            <RefreshCw size={16} aria-hidden="true" />
          </button>
          <button type="button" className="ui-close-btn" aria-label="关闭插件管理" title="关闭插件管理"
            disabled={busy} onClick={() => dialog.current?.close()}><X size={16} aria-hidden="true" /></button>
        </div>
      </div>
      <div className="plugin-manager__navigation ui-row ui-row--between">
        <div className="ui-tabs ui-tabs--sm" role="tablist" aria-label="插件管理分类" onKeyDown={navigateTabs}>
          <div className="ui-tabs__content">
            {tabs.map(({ id, label, icon: Icon }) => <button key={id} ref={(element) => { if (element) tabButtons.current[id] = element }}
              className={`ui-tabs__item${tab === id ? ' is-active' : ''}`} id={`plugin-manager-tab-${id}`} role="tab" type="button" aria-selected={tab === id}
              aria-controls={`plugin-manager-panel-${id}`} tabIndex={tab === id ? 0 : -1} onClick={() => changeTab(id)}>
              <Icon size={15} aria-hidden="true" />{label}
            </button>)}
          </div>
        </div>
        {tab === 'installed' && <label className="plugin-manager__search ui-input-group">
          <span className="ui-input-affix ui-input-affix--leading"><Search size={15} aria-hidden="true" /></span>
          <input className="ui-input ui-input--sm" type="search" aria-label="搜索已装插件" placeholder="搜索已装插件…" value={search}
            onChange={(event) => setSearch(event.target.value)} />
        </label>}
      </div>
    </header>

    <div className="plugin-manager__body ui-stack ui-scroll ui-pad-sm">
      {pending && <p className="ui-row ui-text-secondary" role="status"><span className="ui-spinner" aria-hidden="true" />{pending}</p>}
      {feedback && <div className={`ui-alert ui-pad-sm ${feedback.error ? 'ui-alert--danger' : 'ui-alert--success'}`} role={feedback.error ? 'alert' : 'status'}>
        {feedback.error ? <CircleAlert className="ui-alert__icon" size={16} aria-hidden="true" /> : <Info className="ui-alert__icon" size={16} aria-hidden="true" />}
        <p className="ui-alert__body">{feedback.message}</p>
      </div>}
      <section className="plugin-manager__panel ui-stack" id="plugin-manager-panel-installed" role="tabpanel"
        aria-labelledby="plugin-manager-tab-installed" aria-busy={loading || busy} tabIndex={0} hidden={tab !== 'installed'}>
        {loadError && <div className="ui-alert ui-alert--danger ui-pad-sm" role="alert">
          <CircleAlert className="ui-alert__icon" size={16} aria-hidden="true" /><p className="ui-alert__body">{loadError}</p>
          <button type="button" className="ui-btn ui-btn--sm" disabled={loading || busy} onClick={onRefresh}>重试</button>
        </div>}
        {confirmation && <div className="plugin-manager__confirmation ui-alert ui-alert--warning ui-pad-sm" role="group" aria-label="确认卸载">
          <CircleAlert className="ui-alert__icon" size={16} aria-hidden="true" />
          <p className="ui-alert__body">要卸载「{pluginName(confirmation)} · {confirmation.variant}」吗？卸载只撤销登记，保留原始模型包和运行历史。</p>
          <div className="plugin-manager__confirm-actions ui-row">
            <button type="button" className="ui-btn ui-btn--secondary ui-btn--sm" ref={cancelButton} disabled={busy} onClick={cancelRemoval}>取消</button>
            <button type="button" className="ui-btn ui-btn--danger ui-btn--sm" disabled={busy} onClick={() => uninstall(confirmation)}>确认卸载</button>
          </div>
        </div>}
        {loading && plugins === null && <p className="ui-row ui-text-secondary" role="status"><span className="ui-spinner" aria-hidden="true" />正在读取已装插件…</p>}
        {filtered?.length ? <div className="plugin-manager__table-wrap ui-card ui-scroll ui-scroll--both" role="region" aria-label="已装插件列表" tabIndex={0}>
          <table className="plugin-manager__table ui-table ui-table--compact">
            <thead><tr><th scope="col">启用</th><th scope="col">插件名 / 变体</th><th scope="col">版本 / ID</th><th scope="col">操作</th></tr></thead>
            <tbody>{filtered.map((plugin) => <tr key={plugin.id}>
              <td><button type="button" className="ui-switch" role="switch" aria-label={`启用 ${pluginName(plugin)} · ${plugin.variant}`}
                aria-checked={plugin.enabled} disabled={busy || Boolean(confirmation)} onClick={() => toggle(plugin)} /></td>
              <td><strong title={plugin.model_id}>{pluginName(plugin)}</strong><span className="ui-hint">{plugin.variant}</span>
                {!plugin.available && <span className="ui-badge ui-badge--warning">模型包不可用</span>}</td>
              <td><span>{plugin.revision}</span><code className="ui-hint" title={plugin.id}>{plugin.id.slice(0, 12)}</code></td>
              <td><button type="button" className="ui-btn ui-btn--danger ui-btn--sm" disabled={busy || Boolean(confirmation)}
                aria-label={`卸载 ${pluginName(plugin)} · ${plugin.variant}`} onClick={(event) => {
                  removeButton.current = event.currentTarget
                  setFeedback(undefined)
                  setConfirmation(plugin)
                }}>卸载</button></td>
            </tr>)}</tbody>
          </table>
        </div> : filtered && <div className="ui-empty ui-pad-sm">
          <Blocks size={27} className="ui-empty__icon" aria-hidden="true" />
          <p className="ui-empty__title">{plugins?.length ? '没有匹配的插件' : '暂无已装插件'}</p>
          {!plugins?.length && <button type="button" className="ui-btn ui-btn--link" onClick={() => changeTab('install', true)}>安装本地模型包</button>}
        </div>}
      </section>

      <section className="plugin-manager__panel ui-stack" id="plugin-manager-panel-install" role="tabpanel"
        aria-labelledby="plugin-manager-tab-install" aria-busy={busy} tabIndex={0} hidden={tab !== 'install'}>
        <div className="ui-alert ui-alert--info ui-pad-sm"><Info className="ui-alert__icon" size={16} aria-hidden="true" />
          <p className="ui-alert__body">选择包含 <code>model.json</code> 的本地模型包目录。安装后可在模型节点中选择此模型包。</p>
        </div>
        <form className="ui-card ui-stack ui-pad-sm" onSubmit={install}>
          <label className="ui-label" htmlFor="plugin-package-directory">模型包目录</label>
          <div className="plugin-manager__directory">
            <input className="ui-input ui-input--sm" id="plugin-package-directory" value={directory} required spellCheck={false}
              placeholder="输入绝对路径或选择文件夹" disabled={busy} onChange={(event) => setDirectory(event.target.value)} />
            <button type="button" className="ui-btn ui-btn--secondary ui-btn--sm" disabled={busy} onClick={() => void perform('正在选择文件夹…', async () => {
              const selected = await chooseLocalDirectory(directory)
              if (selected !== null) setDirectory(selected)
            })}><FolderOpen size={16} aria-hidden="true" />选择文件夹</button>
          </div>
          <button type="submit" className="plugin-manager__install-button ui-btn ui-btn--primary ui-btn--sm" disabled={busy || !directory.trim()}>
            <Download size={16} aria-hidden="true" />安装
          </button>
        </form>
      </section>
    </div>
  </dialog>
}
