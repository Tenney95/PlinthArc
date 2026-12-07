import { ArrowDownToLine, ArrowRight, Clock3, Film, Image as ImageIcon, RefreshCw, X } from 'lucide-react'
import { runImage, runSize, runTitle, runVideo, type Run } from '../types'
import { Notice, Status } from './Feedback'

export function HistoryPanel({
  runs, selectedId, refreshing, onSelect, onRefresh, onReuse, onClose,
}: {
  runs: Run[]
  selectedId: string | null
  refreshing: boolean
  onSelect(id: string): void
  onRefresh(): void
  onReuse(run: Run): void
  onClose(): void
}) {
  const savedRun = runs.find((run) => run.id === selectedId)
  return <aside className="workflow-history side-panel ui-card ui-scroll glass-bevel glass-bevel--floating" data-view="history" aria-label="运行历史">
    <button className="workflow-history__close ui-close-btn" type="button"
      onClick={onClose} aria-label="关闭历史"><X size={16} /></button>
    <div className="panel-heading ui-card__header">
      <Clock3 size={17} /><h2 className="ui-card__title">运行历史</h2>
      <button type="button" className="icon-button ui-icon-btn ui-icon-btn--sm" onClick={onRefresh}
        disabled={refreshing} aria-label="刷新历史" title="刷新历史">
        {refreshing ? <span className="ui-spinner" aria-hidden="true" /> : <RefreshCw size={15} />}
      </button>
    </div>
    {runs.length ? <ul className="run-list ui-scroll ui-pad-sm">
      {runs.map((run) => <li key={run.id}>
        <button type="button" className={`run-row ui-card ui-card--interactive ui-pad-sm${run.id === selectedId ? ' is-selected' : ''}`}
          aria-pressed={run.id === selectedId} onClick={() => onSelect(run.id)}>
          <div className="run-thumb">{run.request && 'operation' in run.request ? <Film size={17} aria-hidden="true" />
            : run.status === 'succeeded' ? <img src={runImage(run)} alt="" loading="lazy" /> : <ImageIcon size={17} />}</div>
          <div className="run-row-body"><strong title={runTitle(run)}>{runTitle(run)}</strong><span>{runSize(run) || '单张图片'}</span></div>
          <Status value={run.status} />
        </button>
      </li>)}
    </ul> : <div className="panel-empty ui-empty"><p className="ui-empty__desc">暂无运行记录</p></div>}
    {savedRun?.status === 'succeeded' && (savedRun.request && 'operation' in savedRun.request
      ? <video className="workflow-history__preview" src={runVideo(savedRun)} controls preload="metadata" aria-label="生成的视频" />
      : <img className="workflow-history__preview" src={runImage(savedRun)} alt="生成结果" loading="lazy" />)}
    {savedRun && <SelectedRun run={savedRun} onReuse={() => onReuse(savedRun)} />}
  </aside>
}

function SelectedRun({ run, onReuse }: { run: Run; onReuse(): void }) {
  const request = run.request
  const video = !!request && 'operation' in request
  const generation = video ? request.params : run.report?.generation ?? request
  return <section className="run-inspector ui-pad-sm" aria-labelledby="run-inspector-title">
    <div className="ui-row ui-row--between"><h3 id="run-inspector-title" className="ui-card__title">运行详情</h3><Status value={run.status} /></div>
    {generation && <dl className="run-data">
      <div><dt>尺寸</dt><dd>{runSize(run)}</dd></div>
      <div><dt>种子</dt><dd>{generation.seed}</dd></div>
      {typeof run.report?.engine_ms === 'number' && <div><dt>推理耗时</dt><dd>{(run.report.engine_ms / 1000).toFixed(1)} 秒</dd></div>}
    </dl>}
    {run.error && <Notice>{run.error}</Notice>}
    {generation && <div className="ui-row">
      <button type="button" className="ui-btn ui-btn--secondary ui-btn--sm" onClick={onReuse}><ArrowRight size={14} />用这些设置</button>
      {run.status === 'succeeded' && <a className="ui-btn ui-btn--secondary ui-btn--sm"
        href={video ? runVideo(run) : runImage(run)} download={video ? 'PlinthArc.mp4' : 'PlinthArc.png'}>
        <ArrowDownToLine size={14} />{video ? '下载视频' : '下载图片'}</a>}
    </div>}
  </section>
}
