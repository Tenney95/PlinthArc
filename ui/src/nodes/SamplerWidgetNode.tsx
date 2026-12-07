import { Dice5, SlidersHorizontal } from 'lucide-react'
import { WorkspaceSelect } from '../WorkspaceSelect'
import { familyLabels } from '../WorkflowLibrary'
import type { SamplerNode } from '../workflow'

const TICK_COUNT = 20

export function SamplerWidgetNode({
  node, onChange,
}: {
  node: SamplerNode
  onChange(patch: { method?: SamplerNode['method']; steps?: string; seed?: string }): void
}) {
  const maxSteps = node.family === 'h3' ? 20 : 50
  const parsedSteps = Math.max(0, Math.min(maxSteps, Number.parseInt(node.steps, 10) || 0))
  const activeTicks = Math.max(1, Math.round((parsedSteps / maxSteps) * TICK_COUNT))
  const title = `${familyLabels[node.family]} · 采样器`

  return <article className="workflow-node-content widget-card widget-card--sampler">
    <div className="widget-aurora" aria-hidden="true" />
    <div className="workflow-node__heading widget-header" data-workflow-drag-handle>
      <span className="widget-icon-pill widget-icon-pill--amber"><SlidersHorizontal size={14} aria-hidden="true" /></span>
      <div className="widget-title-group">
        <span className="widget-eyebrow">{familyLabels[node.family].toUpperCase()} · SAMPLER</span>
        <h2 id={node.id + '-component-title'} className="ui-card__title widget-title">{title}</h2>
      </div>
      <span className="widget-metric-hero" aria-hidden="true">
        <strong>{String(parsedSteps).padStart(2, '0')}</strong>
        <small>/{maxSteps}</small>
      </span>
    </div>
    <div className="workflow-component__body widget-body ui-scroll" data-workflow-interactive>
      <div className="widget-gauge" aria-hidden="true">
        <div className="widget-gauge__ticks">
          {Array.from({ length: TICK_COUNT }, (_, index) => {
            const lit = index < activeTicks
            const major = index === activeTicks - 1 || index % 5 === 0
            return <span key={index} className={`widget-gauge__tick${lit ? ' is-lit' : ''}${index === activeTicks - 1 ? ' is-head' : ''}${major ? ' is-major' : ''}`} />
          })}
        </div>
        <div className="widget-gauge__caption">
          <span>{node.method.toUpperCase()}</span>
          <span>STEPS · {parsedSteps}</span>
        </div>
      </div>

      <div className="ui-field">
        <label className="ui-label" htmlFor={node.id + '-method'}>原生采样算法</label>
        <WorkspaceSelect id={node.id + '-method'} label={title + '算法'} value={node.method} compact
          options={[{ value: 'euler', label: 'Euler' }, { value: 'heun', label: 'Heun' }]}
          onChange={(method) => onChange({ method })} />
      </div>

      <div className="field-grid">
        <div className="ui-field">
          <label className="ui-label" htmlFor={node.id + '-steps'}>步数</label>
          <input className="ui-input ui-input--sm widget-num-input" id={node.id + '-steps'} type="number" min={1} max={maxSteps}
            value={node.steps} onChange={(event) => onChange({ steps: event.target.value })} />
        </div>
        <div className="ui-field">
          <label className="ui-label" htmlFor={node.id + '-seed'}>种子</label>
          <div className="number-field ui-input-group">
            <input className="ui-input ui-input--sm widget-num-input" id={node.id + '-seed'} type="text" inputMode="numeric"
              value={node.seed} onChange={(event) => onChange({ seed: event.target.value })} />
            <button type="button" className="ui-icon-btn ui-icon-btn--sm ui-icon-btn--ghost"
              title="随机种子" aria-label="随机种子"
              onClick={() => onChange({ seed: String(crypto.getRandomValues(new Uint32Array(1))[0]) })}>
              <Dice5 size={13} aria-hidden="true" />
            </button>
          </div>
        </div>
      </div>
    </div>
  </article>
}
