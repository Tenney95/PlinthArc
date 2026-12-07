import { useRef, type PointerEvent } from 'react'
import { Dice5 } from 'lucide-react'
import { familyLabels } from '../WorkflowLibrary'
import type { SamplerNode } from '../workflow'

const TICK_COUNT = 20

const GLYPHS: Record<string, readonly string[]> = {
  '0': ['111', '101', '101', '101', '111'],
  '1': ['010', '110', '010', '010', '111'],
  '2': ['111', '001', '111', '100', '111'],
  '3': ['111', '001', '111', '001', '111'],
  '4': ['101', '101', '111', '001', '001'],
  '5': ['111', '100', '111', '001', '111'],
  '6': ['111', '100', '111', '101', '111'],
  '7': ['111', '001', '001', '010', '010'],
  '8': ['111', '101', '111', '101', '111'],
  '9': ['111', '101', '111', '001', '111'],
}

function DotMatrixDigits({ value }: { value: string }) {
  const chars = value.split('')
  const width = chars.length * 19 - 4
  return <svg className="widget-dot-digits" viewBox={`0 0 ${width} 27`} width={width} height="27" aria-hidden="true">
    {chars.map((char, cIdx) => {
      const rows = GLYPHS[char] ?? GLYPHS['0']
      return rows.flatMap((row, rIdx) => [...row].map((bit, bIdx) => (
        <circle key={`${cIdx}-${rIdx}-${bIdx}`}
          cx={cIdx * 19 + bIdx * 5.2 + 2.4}
          cy={rIdx * 5.2 + 2.6}
          r={1.85}
          className={bit === '1' ? 'is-on' : 'is-off'} />
      )))
    })}
  </svg>
}

export function SamplerWidgetNode({
  node, onChange,
}: {
  node: SamplerNode
  onChange(patch: { method?: SamplerNode['method']; steps?: string; seed?: string }): void
}) {
  const maxSteps = node.family === 'h3' ? 20 : 50
  const parsedSteps = Math.max(0, Math.min(maxSteps, Number.parseInt(node.steps, 10) || 0))
  const activeTicks = Math.max(1, Math.round((parsedSteps / maxSteps) * TICK_COUNT))
  const family = familyLabels[node.family]
  const title = `${family} · 采样器`
  const trackRef = useRef<HTMLDivElement>(null)
  const dragging = useRef(false)

  function scrubTo(clientX: number) {
    const rect = trackRef.current?.getBoundingClientRect()
    if (!rect || rect.width <= 0) return
    const ratio = Math.max(0, Math.min(1, (clientX - rect.left) / rect.width))
    const next = Math.max(1, Math.min(maxSteps, Math.round(ratio * maxSteps)))
    onChange({ steps: String(next) })
  }

  function handleGaugeDown(event: PointerEvent<HTMLDivElement>) {
    if (event.button !== 0) return
    event.stopPropagation()
    dragging.current = true
    event.currentTarget.setPointerCapture(event.pointerId)
    scrubTo(event.clientX)
  }

  function handleGaugeMove(event: PointerEvent<HTMLDivElement>) {
    if (!dragging.current) return
    event.stopPropagation()
    scrubTo(event.clientX)
  }

  function handleGaugeUp(event: PointerEvent<HTMLDivElement>) {
    if (!dragging.current) return
    event.stopPropagation()
    dragging.current = false
  }

  return <article className="workflow-node-content widget-card widget-card--sampler">
    <div className="widget-aurora" aria-hidden="true" />

    <div className="widget-sampler-hero" data-workflow-drag-handle>
      <div className="widget-dot-readout widget-dot-readout--hero" aria-hidden="true">
        <DotMatrixDigits value={String(parsedSteps).padStart(2, '0')} />
        <small>/{maxSteps}</small>
      </div>
      <div className="widget-sampler-hero__meta">
        <span className="widget-eyebrow">{family.toUpperCase()} · SAMPLER</span>
        <h2 id={node.id + '-component-title'} className="widget-sampler-hero__title">采样仪表盘</h2>
      </div>
    </div>

    <div className="workflow-component__body widget-body" data-workflow-interactive>
      <div ref={trackRef} className="widget-gauge widget-gauge--scrub" role="slider" tabIndex={0}
        aria-label="拖拽调节采样步数" aria-valuemin={1} aria-valuemax={maxSteps} aria-valuenow={parsedSteps}
        onPointerDown={handleGaugeDown} onPointerMove={handleGaugeMove} onPointerUp={handleGaugeUp} onPointerCancel={handleGaugeUp}
        onKeyDown={(event) => {
          if (event.key === 'ArrowRight' || event.key === 'ArrowUp') {
            event.preventDefault()
            onChange({ steps: String(Math.min(maxSteps, parsedSteps + 1)) })
          } else if (event.key === 'ArrowLeft' || event.key === 'ArrowDown') {
            event.preventDefault()
            onChange({ steps: String(Math.max(1, parsedSteps - 1)) })
          }
        }}>
        <div className="widget-gauge__ticks">
          {Array.from({ length: TICK_COUNT }, (_, index) => {
            const lit = index < activeTicks
            const major = index === activeTicks - 1 || index % 5 === 0
            return <span key={index} className={`widget-gauge__tick${lit ? ' is-lit' : ''}${index === activeTicks - 1 ? ' is-head' : ''}${major ? ' is-major' : ''}`} />
          })}
        </div>
        <div className="widget-gauge__caption">
          <span>{node.method.toUpperCase()}</span>
          <span>DRAG · {parsedSteps} STEPS</span>
        </div>
      </div>

      <div className="widget-capsule-switch" role="radiogroup" aria-label={title + '算法'}>
        {(['euler', 'heun'] as const).map((method) => (
          <button key={method} type="button" role="radio" aria-checked={node.method === method}
            className={`widget-capsule-switch__btn${node.method === method ? ' is-active' : ''}`}
            onClick={() => onChange({ method })}>
            {method === 'euler' ? 'Euler' : 'Heun'}
          </button>
        ))}
      </div>

      <div className="field-grid">
        <div className="widget-metric-input">
          <label htmlFor={node.id + '-steps'}>STEPS</label>
          <input className="ui-input ui-input--sm widget-num-input" id={node.id + '-steps'} type="number" min={1} max={maxSteps}
            value={node.steps} onChange={(event) => onChange({ steps: event.target.value })} />
        </div>
        <div className="widget-metric-input">
          <label htmlFor={node.id + '-seed'}>SEED</label>
          <div className="number-field ui-input-group">
            <input className="ui-input ui-input--sm widget-num-input" id={node.id + '-seed'} type="text" inputMode="numeric"
              value={node.seed} onChange={(event) => onChange({ seed: event.target.value })} />
            <button type="button" className="ui-icon-btn ui-icon-btn--sm ui-icon-btn--ghost widget-dice-btn"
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
