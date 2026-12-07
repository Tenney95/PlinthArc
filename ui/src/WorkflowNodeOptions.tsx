import { Box, Eye, Film, Headphones, Image as ImageIcon, PlaySquare } from 'lucide-react'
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
    <div className="ui-menu__sep" aria-hidden="true" />
    <span className="ui-menu__label">媒体预览</span>
    <button type="button" className="ui-menu__item" onClick={() => onSelect('preview-image')}>
      <Eye className="workflow-node-option__icon workflow-node-option__icon--image" size={16} aria-hidden="true" />图片预览
    </button>
    <button type="button" className="ui-menu__item" onClick={() => onSelect('preview-video')}>
      <PlaySquare className="workflow-node-option__icon workflow-node-option__icon--video" size={16} aria-hidden="true" />视频预览
    </button>
    <button type="button" className="ui-menu__item" onClick={() => onSelect('preview-audio')}>
      <Headphones className="workflow-node-option__icon" size={16} style={{ color: '#f43f5e' }} aria-hidden="true" />音频预览
    </button>
  </>
}
