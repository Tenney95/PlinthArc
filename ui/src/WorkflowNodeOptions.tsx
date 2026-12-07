import { Box, Film, Image as ImageIcon } from 'lucide-react'
import type { Ref } from 'react'
import type { WorkflowKind } from './workflow'

type Props = {
  onSelect: (kind: WorkflowKind) => void
  firstItem?: Ref<HTMLButtonElement>
}

export function WorkflowNodeOptions({ onSelect, firstItem }: Props) {
  return <>
    <button type="button" ref={firstItem} className="ui-menu__item" onClick={() => onSelect('model')}>
      <Box className="workflow-node-option__icon" size={16} aria-hidden="true" />模型
    </button>
    <button type="button" className="ui-menu__item" onClick={() => onSelect('image')}>
      <ImageIcon className="workflow-node-option__icon workflow-node-option__icon--image" size={16} aria-hidden="true" />图像生成
    </button>
    <button type="button" className="ui-menu__item" onClick={() => onSelect('video')}>
      <Film className="workflow-node-option__icon workflow-node-option__icon--video" size={16} aria-hidden="true" />视频生成 · H3
    </button>
  </>
}
