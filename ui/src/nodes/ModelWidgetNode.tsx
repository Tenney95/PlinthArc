import { Settings2 } from 'lucide-react'
import { WorkspaceSelect } from '../WorkspaceSelect'
import { modelId, modelName, type ModelChoice, type ModelNode } from '../workflow'

type Props = {
  node: ModelNode
  modelOptions: readonly { value: ModelChoice; label: string }[]
  ready: boolean
  loadingPlugins: boolean
  onSelectModel(model: ModelChoice): void
  onOpenSettings(): void
}

/* Directly inspired by s11 Bank Balance stacked metallic card */
export function ModelWidgetNode({
  node, modelOptions, ready, loadingPlugins, onSelectModel, onOpenSettings,
}: Props) {
  const isBuiltin = node.model === modelId
  const options = isBuiltin || ready ? modelOptions : [
    ...modelOptions, { value: node.model, label: '已选插件（不可用）', disabled: true },
  ]
  const activeLabel = options.find((o) => o.value === node.model)?.label ?? modelName
  const heroName = activeLabel.split(' · ')[0]

  return <article className="workflow-node-content widget-card widget-s11-model" data-ready={ready || undefined}>
    <div className="widget-s11-model__top" data-workflow-drag-handle>
      <div className="widget-s11-model__bar">
        <span className="widget-s11-model__eyebrow">Model Package</span>
        <span className={`widget-s11-pill${ready ? ' is-ready' : ' is-warn'}`}>
          {ready ? 'Active' : 'Setup'}
        </span>
      </div>
      <h2 className="widget-s11-model__title" title={activeLabel}>{heroName}</h2>
      <span className="widget-s11-model__sub">{isBuiltin ? 'LOCAL WEIGHTS · BUILTIN' : 'INSTALLED PLUGIN'}</span>
    </div>

    <div className="widget-s11-stack" data-workflow-interactive>
      <div className="widget-s11-layer widget-s11-layer--back">
        <span>WEIGHTS</span>
        <span>{isBuiltin ? 'Z-IMG' : 'PKG'}</span>
      </div>
      <div className="widget-s11-layer widget-s11-layer--front">
        <WorkspaceSelect id={`model-${node.id}`} label="选择模型" value={node.model} compact
          options={[...options]} onChange={(model) => onSelectModel(model)} />
        {!ready && (isBuiltin
          ? <button type="button" className="widget-s11-setup" onClick={onOpenSettings}>
            <Settings2 size={11} aria-hidden="true" />配置目录
          </button>
          : <span className="widget-s11-setup">{loadingPlugins ? '读取中…' : '不可用'}</span>)}
      </div>
    </div>
  </article>
}
