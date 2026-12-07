import { Boxes, ChevronsDownUp, ChevronsUpDown, FolderOpen, Play } from 'lucide-react'

type TargetAction = { id: string; label: string; disabled?: boolean; onRun(): void }

export function GroupWidgetNode({
  name, count, collapsed, memberKinds, onExpand, onRun, runLabel, busy, targets, issue,
}: {
  name: string
  count: number
  collapsed: boolean
  memberKinds: readonly string[]
  onExpand(): void
  onRun?(): void
  runLabel?: string
  busy?: boolean
  issue?: string
  targets?: readonly TargetAction[]
}) {
  const peekCards = memberKinds.slice(0, 3)
  while (peekCards.length < 3) peekCards.push('component')

  return <article className={`workflow-node-content widget-card widget-card--group${collapsed ? ' is-folder' : ' is-expanded'}`}>
    {collapsed && <div className="widget-folder-deck" data-workflow-drag-handle aria-hidden="true">
      <div className="widget-folder-back" />
      <div className="widget-folder-sheets">
        {peekCards.map((kind, index) => (
          <span key={index} className={`widget-folder-sheet widget-folder-sheet--${index}`} data-member-kind={kind}>
            <i />
          </span>
        ))}
      </div>
    </div>}

    <div className="widget-folder-pocket">
      <div className="workflow-node__heading widget-header" data-workflow-drag-handle>
        <span className="widget-icon-pill widget-icon-pill--violet">
          {collapsed ? <Boxes size={14} aria-hidden="true" /> : <FolderOpen size={14} aria-hidden="true" />}
        </span>
        <div className="widget-title-group">
          <span className="widget-eyebrow">{collapsed ? 'STACK · FOLDER' : 'GROUP · OPEN'}</span>
          <h2 className="ui-card__title widget-title">{name}</h2>
        </div>
        <span className="workflow-group__count widget-count-pill">{count} 个节点</span>
      </div>

      <div className="workflow-group__body widget-body" data-workflow-interactive>
        {issue && <div role="status" className="ui-hint widget-group-issue">{issue}</div>}
        <div className="workflow-group__actions">
          <button type="button" className="ui-btn ui-btn--secondary ui-btn--sm widget-pill-btn" aria-expanded={!collapsed} onClick={onExpand}>
            {collapsed ? <ChevronsUpDown size={13} aria-hidden="true" /> : <ChevronsDownUp size={13} aria-hidden="true" />}
            {collapsed ? '展开编辑' : '收起'}
          </button>
          {onRun && <button type="button" className="ui-btn ui-btn--primary ui-btn--sm widget-pill-btn" disabled={busy} onClick={onRun}>
            <Play size={12} aria-hidden="true" />{runLabel ?? '运行'}
          </button>}
          {targets?.map((target) => <button type="button" key={target.id} className="ui-btn ui-btn--secondary ui-btn--sm widget-pill-btn"
            onClick={target.onRun} disabled={target.disabled}>
            <Play size={12} aria-hidden="true" />{target.label}
          </button>)}
        </div>
      </div>
    </div>
  </article>
}
