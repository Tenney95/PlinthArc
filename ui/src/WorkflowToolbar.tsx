import { useEffect, useId, useRef, useState } from 'react'
import { Blocks, Clock3, HardDriveDownload, LayoutTemplate, MousePointer2, Plus, Settings2 } from 'lucide-react'
import { WorkflowNodeOptions } from './WorkflowNodeOptions'
import type { WorkflowKind } from './workflow'
import './workspace-theme.css'
import './WorkflowToolbar.css'

export type WorkflowView = 'create' | 'history'

type WorkflowToolbarProps = {
  view: WorkflowView
  needsModelSetup?: boolean
  onChangeView(view: WorkflowView): void
  onOpenSettings(): void
  onOpenModelSetup(): void
  onOpenPlugins(trigger: HTMLButtonElement): void
  onAddNode(kind: WorkflowKind): void
}

export function WorkflowToolbar({
  view, needsModelSetup, onChangeView, onOpenSettings, onOpenModelSetup, onOpenPlugins, onAddNode,
}: WorkflowToolbarProps) {
  const [menuOpen, setMenuOpen] = useState(false)
  const toolbar = useRef<HTMLElement>(null)
  const addButton = useRef<HTMLButtonElement>(null)
  const firstItem = useRef<HTMLButtonElement>(null)
  const menuId = useId()

  useEffect(() => {
    if (!menuOpen) return
    firstItem.current?.focus()

    function dismissOutside(event: PointerEvent) {
      if (event.target instanceof Node && !toolbar.current?.contains(event.target)) setMenuOpen(false)
    }

    document.addEventListener('pointerdown', dismissOutside)
    return () => document.removeEventListener('pointerdown', dismissOutside)
  }, [menuOpen])

  function addNode(kind: WorkflowKind) {
    setMenuOpen(false)
    addButton.current?.focus()
    onAddNode(kind)
  }

  function changeView(next: WorkflowView) {
    setMenuOpen(false)
    onChangeView(next)
  }

  return <nav
    ref={toolbar}
    className="workflow-toolbar"
    aria-label="画布工具"
    onPointerDown={(event) => event.stopPropagation()}
    onBlur={(event) => {
      if (menuOpen && event.relatedTarget instanceof Node && !event.currentTarget.contains(event.relatedTarget)) {
        setMenuOpen(false)
      }
    }}
    onKeyDown={(event) => {
      if (event.key !== 'Escape' || !menuOpen) return
      event.preventDefault()
      event.stopPropagation()
      setMenuOpen(false)
      addButton.current?.focus()
    }}
  >
    <div className="workflow-toolbar__rail ui-card ui-pad-sm glass-bevel glass-bevel--floating">
      <button type="button" className="ui-icon-btn ui-icon-btn--ghost" aria-label="创作" title="创作"
        aria-pressed={view === 'create'} onClick={() => changeView('create')}>
        <MousePointer2 size={17} />
      </button>
      <button type="button" ref={addButton} className="workflow-toolbar__add ui-icon-btn ui-icon-btn--ghost"
        aria-label="添加节点" title="添加节点" aria-expanded={menuOpen} aria-controls={menuOpen ? menuId : undefined}
        onClick={() => setMenuOpen((open) => !open)}>
        <Plus size={21} />
      </button>
      <span className="workflow-toolbar__separator ui-divider" aria-hidden="true" />
      <button type="button" className="ui-icon-btn ui-icon-btn--ghost" aria-label="历史" title="历史"
        aria-pressed={view === 'history'} onClick={() => changeView('history')}>
        <Clock3 size={17} />
      </button>
      <button type="button" className="workflow-toolbar__setup-btn ui-icon-btn ui-icon-btn--ghost" aria-label="模型安装引导" title="模型安装引导（下载 / 手动放置）"
        aria-haspopup="dialog" onClick={() => { setMenuOpen(false); onOpenModelSetup() }}>
        <HardDriveDownload size={17} aria-hidden="true" />
        {needsModelSetup && <span className="workflow-toolbar__setup-dot" aria-hidden="true" />}
      </button>
      <button type="button" className="ui-icon-btn ui-icon-btn--ghost" aria-label="插件管理" title="插件管理"
        aria-haspopup="dialog" onClick={(event) => { setMenuOpen(false); onOpenPlugins(event.currentTarget) }}>
        <Blocks size={17} aria-hidden="true" />
      </button>
      <a className="ui-icon-btn ui-icon-btn--ghost" href="#/gallery" aria-label="参考模板" title="参考模板">
        <LayoutTemplate size={17} aria-hidden="true" />
      </a>
      <button type="button" className="ui-icon-btn ui-icon-btn--ghost" aria-label="打开设置" title="设置"
        onClick={() => { setMenuOpen(false); onOpenSettings() }}>
        <Settings2 size={17} />
      </button>
    </div>
    {menuOpen && <section className="workflow-toolbar__menu ui-menu ui-pad-sm" id={menuId} aria-labelledby={`${menuId}-title`}>
      <h2 id={`${menuId}-title`} className="ui-menu__label">添加节点</h2>
      <WorkflowNodeOptions onSelect={addNode} firstItem={firstItem} />
    </section>}
  </nav>
}
