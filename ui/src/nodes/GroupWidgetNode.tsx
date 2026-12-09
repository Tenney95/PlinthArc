import { ChevronsUpDown, Folder, Palette, Play, Ungroup } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { GROUP_COLORS } from '../workflow'

type TargetAction = { id: string; label: string; disabled?: boolean; onRun(): void }

export function GroupWidgetNode({
  name, count, collapsed, color, memberKinds, onExpand, onRename, onChangeColor, onUngroup,
  onRun, runLabel, busy, targets, issue,
}: {
  name: string
  count: number
  collapsed: boolean
  color?: string
  memberKinds: readonly string[]
  onExpand(): void
  onRename?(nextName: string): void
  onChangeColor?(nextColor: string): void
  onUngroup?(): void
  onRun?(): void
  runLabel?: string
  busy?: boolean
  issue?: string
  targets?: readonly TargetAction[]
}) {
  const [editing, setEditing] = useState(false)
  const [draftName, setDraftName] = useState(name)
  const [showColors, setShowColors] = useState(false)
  const inputRef = useRef<HTMLInputElement>(null)
  const paletteRef = useRef<HTMLDivElement>(null)
  const colorBtnRef = useRef<HTMLButtonElement>(null)

  useEffect(() => {
    setDraftName(name)
  }, [name])

  useEffect(() => {
    if (editing) {
      inputRef.current?.focus()
      inputRef.current?.select()
    }
  }, [editing])

  useEffect(() => {
    if (!showColors) return
    function onPointerDown(event: PointerEvent) {
      const target = event.target as Node | null
      if (paletteRef.current?.contains(target) || colorBtnRef.current?.contains(target)) return
      setShowColors(false)
    }
    document.addEventListener('pointerdown', onPointerDown, true)
    return () => document.removeEventListener('pointerdown', onPointerDown, true)
  }, [showColors])

  function commitRename() {
    setEditing(false)
    const trimmed = draftName.trim()
    if (trimmed && trimmed !== name) {
      onRename?.(trimmed)
    } else {
      setDraftName(name)
    }
  }

  const activeColor = color ?? GROUP_COLORS[0]

  const colorPicker = onChangeColor && (
    <div className="widget-group-color-wrap" data-workflow-interactive>
      <button
        ref={colorBtnRef}
        type="button"
        className="widget-folder-toggle"
        title="分组颜色"
        aria-label="分组颜色"
        aria-expanded={showColors}
        onClick={(e) => { e.stopPropagation(); setShowColors((v) => !v) }}
      >
        <Palette size={14} aria-hidden="true" />
      </button>
      {showColors && (
        <div ref={paletteRef} className="widget-group-palette glass-bevel glass-bevel--floating" role="group" aria-label="选择分组颜色">
          {GROUP_COLORS.map((swatch) => (
            <button
              key={swatch}
              type="button"
              className={`widget-group-swatch${swatch === activeColor ? ' is-active' : ''}`}
              style={{ backgroundColor: swatch }}
              aria-label={`分组颜色 ${swatch}`}
              aria-pressed={swatch === activeColor}
              onClick={(e) => {
                e.stopPropagation()
                onChangeColor(swatch)
                setShowColors(false)
              }}
            />
          ))}
        </div>
      )}
    </div>
  )

  const titleEl = editing && onRename ? (
    <input
      ref={inputRef}
      type="text"
      className="widget-group-title-input"
      value={draftName}
      maxLength={60}
      data-workflow-interactive
      onChange={(e) => setDraftName(e.target.value)}
      onBlur={commitRename}
      onClick={(e) => e.stopPropagation()}
      onPointerDown={(e) => e.stopPropagation()}
      onKeyDown={(e) => {
        e.stopPropagation()
        if (e.key === 'Enter') { e.preventDefault(); commitRename() }
        if (e.key === 'Escape') { e.preventDefault(); setDraftName(name); setEditing(false) }
      }}
    />
  ) : (
    <h2
      className="widget-folder-head__title"
      title={onRename ? '双击重命名分组' : name}
      onDoubleClick={(e) => {
        if (!onRename) return
        e.stopPropagation()
        setEditing(true)
      }}
    >
      {name}
    </h2>
  )

  if (!collapsed) {
    return (
      <article className="workflow-node-content widget-card widget-card--group is-expanded is-group-backdrop">
        <div
          className="widget-group-bar"
          data-workflow-drag-handle
          onDoubleClick={(e) => {
            if ((e.target as Element).closest('button, input, .widget-group-palette')) return
            e.stopPropagation()
            onExpand()
          }}
        >
          <span className="widget-group-dot" aria-hidden="true" />
          <div className="widget-group-bar__title">{titleEl}</div>
          <span className="widget-group-bar__count">{count} 节点</span>

          <div className="widget-group-bar__actions" data-workflow-interactive>
            {onRun && (
              <button
                type="button"
                className="widget-folder-toggle widget-folder-toggle--run"
                title={runLabel ?? '运行分组'}
                aria-label={runLabel ?? '运行分组'}
                disabled={busy}
                onClick={(e) => { e.stopPropagation(); onRun() }}
              >
                <Play size={13} aria-hidden="true" />
              </button>
            )}
            {colorPicker}
            {onUngroup && (
              <button
                type="button"
                className="widget-folder-toggle"
                title="取消分组"
                aria-label="取消分组"
                onClick={(e) => { e.stopPropagation(); onUngroup() }}
              >
                <Ungroup size={14} aria-hidden="true" />
              </button>
            )}
            <button
              type="button"
              className="widget-folder-toggle"
              aria-expanded={true}
              title="折叠为文件夹"
              aria-label="折叠为文件夹"
              onClick={(e) => { e.stopPropagation(); onExpand() }}
            >
              <Folder size={14} aria-hidden="true" />
            </button>
          </div>
        </div>
        <div className="widget-group-frame-body" aria-hidden="true" />
      </article>
    )
  }

  const peekCards = memberKinds.slice(0, 3)
  while (peekCards.length < 3) peekCards.push('component')

  return (
    <article
      className="workflow-node-content widget-card widget-card--group is-folder"
      onDoubleClick={(e) => {
        if ((e.target as Element).closest('button, input, .widget-group-palette')) return
        e.stopPropagation()
        onExpand()
      }}
    >
      <div className="widget-folder-deck" data-workflow-drag-handle aria-hidden="true">
        <div className="widget-folder-back" />
        <div className="widget-folder-sheets">
          {peekCards.map((kind, index) => (
            <span key={index} className={`widget-folder-sheet widget-folder-sheet--${index}`} data-member-kind={kind}>
              <i />
            </span>
          ))}
        </div>
      </div>

      <div className="widget-folder-pocket">
        <div className="widget-folder-head" data-workflow-drag-handle>
          <div className="widget-folder-head__copy">
            {titleEl}
            <span className="widget-folder-head__meta">{count} 个节点 · 双击展开</span>
          </div>
          <div className="widget-folder-head__btns" data-workflow-interactive>
            {colorPicker}
            {onUngroup && (
              <button
                type="button"
                className="widget-folder-toggle"
                title="取消分组"
                aria-label="取消分组"
                onClick={(e) => { e.stopPropagation(); onUngroup() }}
              >
                <Ungroup size={14} aria-hidden="true" />
              </button>
            )}
            <button
              type="button"
              className="widget-folder-toggle"
              aria-expanded={false}
              title="展开编辑"
              aria-label="展开编辑"
              onClick={(e) => { e.stopPropagation(); onExpand() }}
            >
              <ChevronsUpDown size={15} aria-hidden="true" />
            </button>
          </div>
        </div>

        <div className="workflow-group__body widget-body" data-workflow-interactive>
          {issue && <div role="status" className="ui-hint widget-group-issue">{issue}</div>}
          <div className="workflow-group__actions">
            <button type="button" className="ui-btn ui-btn--secondary ui-btn--sm widget-pill-btn" aria-expanded={false} onClick={onExpand}>
              展开编辑
            </button>
            {onRun && (
              <button type="button" className="ui-btn ui-btn--primary ui-btn--sm widget-pill-btn" disabled={busy} onClick={onRun}>
                <Play size={12} aria-hidden="true" />{runLabel ?? '运行'}
              </button>
            )}
            {targets?.map((target) => (
              <button
                type="button"
                key={target.id}
                className="ui-btn ui-btn--secondary ui-btn--sm widget-pill-btn"
                onClick={target.onRun}
                disabled={target.disabled}
              >
                <Play size={12} aria-hidden="true" />{target.label}
              </button>
            ))}
          </div>
        </div>
      </div>
    </article>
  )
}
