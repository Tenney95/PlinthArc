import { Layers3, Settings2 } from 'lucide-react'
import { WorkspaceSelect } from '../WorkspaceSelect'
import { modelId, type ModelChoice, type ModelNode } from '../workflow'

type Props = {
  node: ModelNode
  modelOptions: readonly { value: ModelChoice; label: string }[]
  ready: boolean
  loadingPlugins: boolean
  onSelectModel(model: ModelChoice): void
  onOpenSettings(): void
}

export function ModelWidgetNode({
  node, modelOptions, ready, loadingPlugins, onSelectModel, onOpenSettings,
}: Props) {
  const isBuiltin = node.model === modelId
  const options = isBuiltin || ready ? modelOptions : [
    ...modelOptions, { value: node.model, label: '已选插件（不可用）', disabled: true },
  ]
  return <article className="workflow-node-content widget-card widget-card--model" data-ready={ready || undefined}>
    <div className="widget-aurora" aria-hidden="true" />
    <div className="workflow-node__heading widget-header" data-workflow-drag-handle>
      <span className="widget-icon-pill widget-icon-pill--model"><Layers3 size={15} aria-hidden="true" /></span>
      <div className="widget-title-group">
        <span className="widget-eyebrow">MODEL · {isBuiltin ? 'BUILTIN' : 'PLUGIN'}</span>
        <h2 className="ui-card__title widget-title">模型包</h2>
      </div>
      <span className={`widget-status-chip${ready ? ' is-ready' : ' is-warn'}`}>
        <i className="widget-status-dot" aria-hidden="true" />
        {ready ? '就绪' : '待配置'}
      </span>
    </div>
    <div className="workflow-model-node__body widget-body" data-workflow-interactive>
      <div className="ui-field widget-tile">
        <label className="ui-label" htmlFor={`model-${node.id}`}>选择模型</label>
        <WorkspaceSelect id={`model-${node.id}`} label="选择模型" value={node.model} compact
          options={[...options]} onChange={(model) => onSelectModel(model)} />
      </div>
      <div className="widget-footer-strip">
        {ready
          ? <span className="ui-badge ui-badge--success widget-pill-badge"><i className="ui-badge__dot" />模型已就绪</span>
          : isBuiltin
            ? <button type="button" className="ui-btn ui-btn--link widget-action-link" onClick={onOpenSettings}>
              <Settings2 size={12} aria-hidden="true" />设置模型目录
            </button>
            : <span className="ui-badge ui-badge--warning widget-pill-badge">
              {loadingPlugins ? '正在读取插件状态' : '插件不可用，请重新选择'}
            </span>}
        <span className="widget-micro-tag">{isBuiltin ? 'Z-IMAGE' : 'LOCAL PKG'}</span>
      </div>
    </div>
  </article>
}
