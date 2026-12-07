import type { FormEvent } from 'react'
import { ArrowRight, Dice5, Image as ImageIcon, Sparkles } from 'lucide-react'
import { Notice, Status } from '../components/Feedback'
import { WorkspaceSelect } from '../WorkspaceSelect'
import { runImage, type Run } from '../types'
import type { Draft, ImageNode } from '../workflow'

const numberFields = [
  ['width', '宽度', 64, 2048, 32], ['height', '高度', 64, 2048, 32],
  ['steps', '步数', 1, 50, 1], ['seed', '种子', 0, 4294967295, 1],
] as const

function gcd(a: number, b: number): number {
  let x = Math.abs(Math.round(a))
  let y = Math.abs(Math.round(b))
  while (y) { const t = x % y; x = y; y = t }
  return x || 1
}

function aspectSummary(widthRaw: string, heightRaw: string) {
  const w = Math.max(64, Number.parseInt(widthRaw, 10) || 512)
  const h = Math.max(64, Number.parseInt(heightRaw, 10) || 512)
  const factor = gcd(w, h)
  const rw = Math.round(w / factor)
  const rh = Math.round(h / factor)
  const ratio = rw <= 32 && rh <= 32 ? `${rw}:${rh}` : `${(w / h).toFixed(2)}:1`
  const maxDim = Math.max(w, h)
  return {
    label: `${w} × ${h}`,
    ratio,
    boxWidth: Math.max(10, Math.round((w / maxDim) * 24)),
    boxHeight: Math.max(10, Math.round((h / maxDim) * 24)),
  }
}

export function ImageWidgetNode({
  node, run, canSubmit, confirming, submitting, issue, onDraft, onSubmit, onResult, wiredSampler,
}: {
  node: ImageNode
  wiredSampler?: { steps: string; seed: string; method?: string }
  run?: Run
  canSubmit: boolean
  confirming: boolean
  submitting: boolean
  issue: string
  onDraft(draft: Draft): void
  onSubmit(event: FormEvent<HTMLFormElement>): void
  onResult(run: Run): void
}) {
  const { draft } = node
  const working = submitting || run?.status === 'running'
  const aspect = aspectSummary(draft.width, draft.height)

  return <article className="workflow-node-content workflow-image-node widget-card widget-card--image" data-working={working || undefined}>
    <div className="widget-aurora" aria-hidden="true" />
    <div className="workflow-node__heading widget-header" data-workflow-drag-handle>
      <span className="widget-icon-pill widget-icon-pill--emerald"><ImageIcon size={15} aria-hidden="true" /></span>
      <div className="widget-title-group">
        <span className="widget-eyebrow">Z-IMAGE · RENDER</span>
        <h2 className="ui-card__title widget-title">图像生成</h2>
      </div>
      {run ? <Status value={run.status} /> : <div className="widget-aspect-chip" aria-hidden="true" title={`画幅 ${aspect.label}`}>
        <span className="widget-aspect-box" style={{ width: aspect.boxWidth, height: aspect.boxHeight }} />
        <span>{aspect.ratio}</span>
      </div>}
    </div>

    <div className="workflow-node__scroll ui-scroll" data-workflow-interactive>
      <form className="workflow-node__form ui-pad-sm" onSubmit={onSubmit}>
        <div className="widget-telemetry-bar" aria-hidden="true">
          <span className="widget-telemetry-pill">{aspect.label}</span>
          <span className="widget-telemetry-pill">
            {wiredSampler ? `${(wiredSampler.method ?? 'euler').toUpperCase()} · ${wiredSampler.steps}步` : `EULER · ${draft.steps}步`}
          </span>
          <span className="widget-telemetry-pill widget-telemetry-pill--muted">
            {draft.weight_storage === 'disk' ? 'DISK 2G' : draft.offload_to_cpu ? 'CPU OFFLOAD' : 'AUTO VRAM'}
          </span>
        </div>

        <div className="ui-field">
          <label className="ui-label" htmlFor={`${node.id}-prompt`}>提示词</label>
          <textarea className="ui-textarea widget-prompt" id={`${node.id}-prompt`} placeholder="描述你想生成的画面"
            aria-label="提示词" value={draft.prompt} required={!confirming}
            onChange={(event) => onDraft({ ...draft, prompt: event.target.value })} />
        </div>

        <div className="field-grid">
          {numberFields.map(([key, label, min, max, step]) =>
            <div className="ui-field" key={key}>
              <label className="ui-label" htmlFor={`${node.id}-${key}`}>
                {label}
                {wiredSampler && (key === 'steps' || key === 'seed') && <span className="widget-wired-dot" title="由采样器节点控制" />}
              </label>
              <div className={key === 'seed' ? 'number-field ui-input-group' : 'number-field'}>
                <input className="ui-input ui-input--sm" id={`${node.id}-${key}`} type="number" required={!confirming}
                  min={min} max={max} step={step} value={wiredSampler && (key === 'steps' || key === 'seed') ? wiredSampler[key] : draft[key]}
                  disabled={!!wiredSampler && (key === 'steps' || key === 'seed')} onChange={(event) => onDraft({ ...draft, [key]: event.target.value })} />
                {key === 'seed' && <button type="button" className="ui-icon-btn ui-icon-btn--sm ui-icon-btn--ghost"
                  title="随机种子" aria-label="随机种子" disabled={!!wiredSampler}
                  onClick={() => onDraft({ ...draft, seed: String(crypto.getRandomValues(new Uint32Array(1))[0]) })}><Dice5 size={15} /></button>}
              </div>
            </div>)}
        </div>

        {node.wiringMode === 'explicit' ? <div className="ui-field widget-tile">
          <label className="ui-label" htmlFor={node.id + '-residency'}>权重加载方式</label>
          <WorkspaceSelect id={node.id + '-residency'} label="权重加载方式" compact
            value={draft.weight_storage === 'disk' ? 'disk' : draft.offload_to_cpu ? 'cpu' : 'default'}
            options={[{ value: 'disk', label: '按需从磁盘读取' }, { value: 'cpu', label: '驻留 CPU 内存' }, { value: 'default', label: '引擎默认' }]}
            onChange={(value) => onDraft({ ...draft, weight_storage: value === 'disk' ? 'disk' : undefined, offload_to_cpu: value === 'cpu' })} />
          {draft.weight_storage === 'disk' && <span className="ui-hint">显存分段预算 2 GiB</span>}
        </div> : <div className="toggle-label ui-label widget-tile widget-tile--row">
          <span id={`${node.id}-offload-label`}>权重卸载到 CPU</span>
          <button type="button" className="ui-switch" role="switch" aria-labelledby={`${node.id}-offload-label`}
            aria-checked={draft.offload_to_cpu} onClick={() => onDraft({ ...draft, offload_to_cpu: !draft.offload_to_cpu })} />
        </div>}

        <button className="ui-btn ui-btn--primary ui-btn--sm ui-btn--block widget-cta-btn widget-cta-btn--image" type="submit" formNoValidate={confirming} disabled={!canSubmit}>
          {working ? <span className="ui-spinner" aria-hidden="true" /> : <Sparkles size={15} />}
          {submitting ? '提交中' : confirming ? '确认上次提交' : working ? '生成中' : '生成图片'}
        </button>
        {issue && <Notice tone="warning">{issue}</Notice>}
      </form>

      {run?.status === 'succeeded' && <button type="button" className="workflow-node__result widget-result-card ui-btn ui-btn--secondary ui-btn--sm"
        onClick={() => onResult(run)} aria-label="查看生成结果">
        <img src={runImage(run)} alt="" loading="lazy" decoding="async" draggable={false} />
        <span>查看生成结果</span><ArrowRight size={14} aria-hidden="true" />
      </button>}
      {run?.error && <div className="workflow-node__error"><Notice>{run.error}</Notice></div>}
    </div>
  </article>
}
