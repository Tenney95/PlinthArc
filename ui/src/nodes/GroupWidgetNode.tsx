import { ChevronsDownUp, ChevronsUpDown, Play } from 'lucide-react'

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
      <div className="widget-folder-head" data-workflow-drag-handle>
        <div className="widget-folder-head__copy">
          <h2 className="widget-folder-head__title">{name}</h2>
          <span className="widget-folder-head__meta">{count} 个节点 · {collapsed ? '点击展开' : '已展开'}</span>
        </div>
        <button type="button" className="widget-folder-toggle" aria-expanded={!collapsed}
          title={collapsed ? '展开编辑' : '收起组合'} aria-label={collapsed ? '展开编辑' : '收起'}
          onClick={(e) => { e.stopPropagation(); onExpand() }}>
          {collapsed ? <ChevronsUpDown size={15} aria-hidden="true" /> : <ChevronsDownUp size={15} aria-hidden="true" />}
        </button>
      </div>

      <div className="workflow-group__body widget-body" data-workflow-interactive>
        {issue && <div role="status" className="ui-hint widget-group-issue">{issue}</div>}
        <div className="workflow-group__actions">
          <button type="button" className="ui-btn ui-btn--secondary ui-btn--sm widget-pill-btn" aria-expanded={!collapsed} onClick={onExpand}>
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
