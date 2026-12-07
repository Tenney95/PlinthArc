import { Boxes, ChevronDown, ChevronUp, Layers3, Plus, Save } from 'lucide-react'
import { useId, useRef, useState, type PointerEvent } from 'react'
import { componentRoles, roleLabels, type ComponentNode } from './workflow'
import './WorkflowGraphPanels.css'

type Point = { x: number; y: number }
type Family = ComponentNode['family']
type Role = ComponentNode['role']

export type WorkflowLibraryActions = {
  templates: readonly { id: string; name: string }[]
  onAddPreset(point: Point): void
  onAddComponent(family: Family, role: Role, point: Point): void
  onAddSampler(family: Family, point: Point): void
  onInsertTemplate(id: string, point: Point): void
  onSaveSelection(ids: string[], name: string): void
  canGroup?(ids: string[]): boolean
}

export const familyLabels: Record<Family, string> = { 'z-image': 'Z-Image', h3: 'H3' }

type Props = {
  actions: WorkflowLibraryActions
  selected: string[]
  center: Point
  dropAt(event: { clientX: number; clientY: number }): Point | undefined
  open: boolean
  setOpen(value: boolean): void
}

export function WorkflowLibrary({ actions, selected, center, dropAt, open, setOpen }: Props) {
  const [name, setName] = useState('')
  const [family, setFamily] = useState<Family>('h3')
  const panel = useId()
  const root = useRef<HTMLDivElement>(null)
  const drag = useRef<{ id: number; x: number; y: number } | undefined>(undefined)
  const skipClick = useRef(false)
  const groupable = selected.length > 0 && (actions.canGroup?.(selected) ?? true)

  function item(label: string, add: (position: Point) => void, custom = false) {
    function pointerUp(event: PointerEvent<HTMLButtonElement>) {
      const start = drag.current
      drag.current = undefined
      if (!start || event.pointerId !== start.id || Math.hypot(event.clientX - start.x, event.clientY - start.y) < 6) return
      skipClick.current = true
      const under = document.elementFromPoint(event.clientX, event.clientY)
      if (!under || root.current?.contains(under) || !under.closest('.workflow-canvas__stage')) return
      const position = dropAt(event)
      if (position) add(position)
    }
    return <button type="button" className="workflow-library__item" title={`添加${label}，或拖到画布`}
      onPointerDown={(event) => {
        if (event.button !== 0 || !event.isPrimary) return
        drag.current = { id: event.pointerId, x: event.clientX, y: event.clientY }
        skipClick.current = false
        event.currentTarget.setPointerCapture(event.pointerId)
      }}
      onPointerCancel={() => { drag.current = undefined }}
      onPointerUp={pointerUp}
      onClick={(event) => {
        if (!skipClick.current || event.detail === 0) add(center)
        skipClick.current = false
      }}>
      {custom ? <Boxes size={14} aria-hidden="true" /> : <Plus size={14} aria-hidden="true" />}
      <span>{label}</span>
    </button>
  }

  return <div className="workflow-library" ref={root}>
    <button type="button" className="ui-btn ui-btn--secondary ui-btn--sm workflow-library__trigger"
      aria-expanded={open} aria-controls={open ? panel : undefined} onClick={() => setOpen(!open)}>
      <Layers3 size={15} aria-hidden="true" />节点库
      {open ? <ChevronUp size={13} /> : <ChevronDown size={13} />}
    </button>
    {open && <section id={panel} aria-label="节点库" className="workflow-library__panel ui-card ui-scroll">
      <h2>工作流</h2>
      {item('生图 → H3 首帧 · 12GB', actions.onAddPreset)}
      <h2>组件</h2>
      <div className="workflow-library__families" role="group" aria-label="组件系列">
        {(['h3', 'z-image'] as const).map((value) => <button key={value} type="button"
          className="ui-btn ui-btn--sm" aria-pressed={value === family} onClick={() => setFamily(value)}>
          {familyLabels[value]}
        </button>)}
      </div>
      <ul>{componentRoles(family).map((role) => <li key={role}>{item(roleLabels[role], (p) => actions.onAddComponent(family, role, p))}</li>)}
        <li>{item('采样器', (p) => actions.onAddSampler(family, p))}</li></ul>
      <h2>我的节点</h2>
      {actions.templates.length > 0 && <ul>{actions.templates.map((template) => <li key={template.id}>
        {item(template.name, (p) => actions.onInsertTemplate(template.id, p), true)}
      </li>)}</ul>}
      <form className="workflow-library__save" onSubmit={(event) => {
        event.preventDefault()
        if (!groupable || !name.trim()) return
        actions.onSaveSelection(selected, name.trim())
        setName('')
      }}>
        <p className="ui-hint" aria-live="polite">{selected.length ? `已选 ${selected.length} 个节点` : '按住 Shift 点选要组合的节点。'}</p>
        <label className="ui-label" htmlFor={panel + '-name'}>组合名称</label>
        <input id={panel + '-name'} className="ui-input ui-input--sm" placeholder="例如：首帧转视频"
          value={name} onChange={(event) => setName(event.target.value)} maxLength={80} />
        <button type="submit" className="ui-btn ui-btn--secondary ui-btn--sm" disabled={!groupable || !name.trim()}>
          <Save size={14} aria-hidden="true" />保存为我的节点
        </button>
      </form>
    </section>}
  </div>
}
