import { Box, Image as ImageIcon } from 'lucide-react'
import type { Ref } from 'react'
import type { WorkflowKind } from './workflow'

type Props = {
  onSelect: (kind: WorkflowKind) => void
  firstItem?: Ref<HTMLButtonElement>
}

export function WorkflowNodeOptions({ onSelect, firstItem }: Props) {
  return <>
    <button type="button" ref={firstItem} className="workflow-node-option ui-menu__item" onClick={() => onSelect('model')}>
      <span className="workflow-node-option__icon" aria-hidden="true"><Box size={16} /></span>模型
    </button>
    <button type="button" className="workflow-node-option ui-menu__item" onClick={() => onSelect('image')}>
      <span className="workflow-node-option__icon workflow-node-option__icon--image" aria-hidden="true"><ImageIcon size={16} /></span>图像生成
    </button>
  </>
}
