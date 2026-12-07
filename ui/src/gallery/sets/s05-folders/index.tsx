import { useRef, useState, type CSSProperties, type KeyboardEvent, type MouseEvent, type PointerEvent, type ReactNode } from 'react'
import { Plus } from 'lucide-react'
import type { GallerySetMeta, GallerySetProps } from '../../types'
import './style.css'

export const meta: GallerySetMeta = {
  id: 's05',
  title: '三维文件夹卡片 My Files / Archives',
  source: '参考截图 s05（Folder cards）',
  ref: '/gallery/refs/s05.png',
  width: 882,
  height: 510,
  backdrop: '#ffffff',
  motion: [
    '入场：三个文件夹自左向右依次上浮淡入（stagger 110ms），Archives 中的四张文件随后由袋内依次升起并扇形展开。',
    '悬停（Lean）：文件夹跟随指针在 3D 中倾斜（rotateX/rotateY ±7°），前袋向前微倾，袋内文件探出一截。',
    '点击（Open）：前袋以底边为轴向前翻开（透视 rotateX −19°），文件逐张错峰升起并扇形散开；再次点击收回。',
    '“+” 按钮：向 My Files 追加一张新文件，弹性弹出并更新 “N items” 计数（最多 7 张）；按下时缩放回弹。',
    '“ooo” 按钮：洗牌，把最前面的文件移到最后，其余文件沿扇形重新排布。',
    '环境：背板流体图缓慢漂移，磨砂前袋上有一道柔光周期性扫过，“+” 按钮外圈轻微呼吸提示可添加。',
  ],
}

type Sheet = { id: string; title: string; meta: string; art?: string }

const FOLDER_TOP = 195

const backPath = 'M0 31Q0 21 10 21L86 21C97 21 100 0 113 0L200 0Q212 0 212 12L212 156Q212 168 200 168L12 168Q0 168 0 156Z'
const pocketPath = 'M0 12Q0 0 12 0L82 0C94 0 96 18 109 18L200 18Q212 18 212 30L212 109Q212 121 200 121L12 121Q0 121 0 109Z'

/* Reference fan for four sheets (top-left corner relative to the folder box, rotation in degrees). */
const fan4 = [
  { x: -11, y: -51, r: -2.7 },
  { x: 11, y: -32, r: -1.7 },
  { x: 28, y: -17, r: -0.4 },
  { x: 56, y: -14, r: 2.4 },
]

function fanPose(index: number, count: number) {
  if (count === 4) return fan4[index]
  const t = count <= 1 ? 1 : index / (count - 1)
  return { x: -11 + 67 * t, y: -51 + 37 * (1 - (1 - t) ** 2), r: -2.7 + 5.1 * t * t }
}

function SheetCard({ sheet, index, count, fresh }: { sheet: Sheet; index: number; count: number; fresh: boolean }) {
  const pose = fanPose(index, count)
  const style = {
    '--x': `${pose.x}px`,
    '--y': `${pose.y}px`,
    '--r': `${pose.r}deg`,
    '--i': index,
    zIndex: index + 1,
    ...(sheet.art ? { backgroundImage: `url(${sheet.art})` } : null),
  } as CSSProperties
  return <div className={`s05-sheet${sheet.art ? ' s05-sheet--art' : ''}${fresh ? ' s05-sheet--new' : ''}`} style={style}>
    <div className="s05-sheet-head">
      <strong>{sheet.title}</strong>
      <span>{sheet.meta}</span>
    </div>
    {!sheet.art && <div className="s05-sheet-lines" aria-hidden="true">
      <i className="s05-l1" /><i className="s05-l2" /><i className="s05-l3" /><i className="s05-l4" /><i className="s05-l5" />
    </div>}
  </div>
}

type FolderProps = {
  variant: 'frost' | 'white' | 'dark'
  left: number
  order: number
  art?: string
  sheets: Sheet[]
  defaultOpen?: boolean
  freshId?: string
  children: ReactNode
}

function Folder({ variant, left, order, art, sheets, defaultOpen = false, freshId, children }: FolderProps) {
  const [open, setOpen] = useState(defaultOpen)
  const ref = useRef<HTMLDivElement>(null)

  function lean(event: PointerEvent<HTMLDivElement>) {
    const element = ref.current
    if (!element) return
    const rect = element.getBoundingClientRect()
    const nx = (event.clientX - rect.left) / rect.width - 0.5
    const ny = (event.clientY - rect.top) / rect.height - 0.5
    element.style.setProperty('--ry', `${(nx * 14).toFixed(2)}deg`)
    element.style.setProperty('--rx', `${(-ny * 10).toFixed(2)}deg`)
  }

  function rest() {
    ref.current?.style.setProperty('--ry', '0deg')
    ref.current?.style.setProperty('--rx', '0deg')
  }

  function onKey(event: KeyboardEvent<HTMLDivElement>) {
    if (event.target !== event.currentTarget) return
    if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); setOpen((value) => !value) }
  }

  return <div ref={ref} className={`s05-folder s05-folder--${variant}${open ? ' is-open' : ''}`}
    style={{ left, top: FOLDER_TOP, '--n': order } as CSSProperties}
    role="button" tabIndex={0} aria-expanded={open}
    onPointerMove={lean} onPointerLeave={rest} onClick={() => setOpen((value) => !value)} onKeyDown={onKey}>
    <div className="s05-tilt">
      <div className="s05-shadow" />
      <div className="s05-back" style={art ? { backgroundImage: `url(${art})` } : undefined} />
      <div className="s05-sheets">
        {sheets.map((sheet, index) => <SheetCard key={sheet.id} sheet={sheet} index={index} count={sheets.length}
          fresh={sheet.id === freshId} />)}
      </div>
      <div className="s05-pocket">
        <svg className="s05-rim" viewBox="0 0 212 121" width="212" height="121" aria-hidden="true">
          <path d={pocketPath} fill="none" />
        </svg>
        {children}
      </div>
    </div>
  </div>
}

const leftSeed: Sheet[] = [
  { id: 'l1', title: 'Moodboard', meta: '24 images', art: '/gallery/s05/art-left.png' },
  { id: 'l2', title: 'Brief.pdf', meta: 'PDF · 86 KB' },
  { id: 'l3', title: 'Notes.txt', meta: 'TXT · 4 KB' },
]

const archiveSeed: Sheet[] = [
  { id: 'a1', title: 'Lookbook 2024', meta: '38 images', art: '/gallery/s05/art-lookbook.png' },
  { id: 'a2', title: 'Invoices', meta: '12 PDFs' },
  { id: 'a3', title: 'Shoot', meta: '64 RAW', art: '/gallery/s05/art-right.png' },
  { id: 'a4', title: 'Contract.pdf', meta: 'PDF · 320 KB' },
]

const rightSeed: Sheet[] = [
  { id: 'r1', title: 'Render_019.png', meta: '4.2 MB', art: '/gallery/s05/art-right.png' },
  { id: 'r2', title: 'Call notes', meta: 'MD · 2 KB' },
]

export default function S05Folders(_: GallerySetProps) {
  const [mine, setMine] = useState(leftSeed)
  const [fresh, setFresh] = useState<string>()
  const [archives, setArchives] = useState(archiveSeed)
  const counter = useRef(0)

  function add(event: MouseEvent) {
    event.stopPropagation()
    if (mine.length >= 7) return
    counter.current += 1
    const id = `n${counter.current}`
    setFresh(id)
    setMine((list) => [...list, { id, title: `Untitled ${counter.current}`, meta: 'New · 0 KB' }])
  }

  function shuffle(event: MouseEvent) {
    event.stopPropagation()
    setArchives((list) => [list[list.length - 1], ...list.slice(0, -1)])
  }

  return <div className="s05">
    <div className="s05-dots" aria-hidden="true" />

    <Folder variant="frost" left={94} order={0} art="/gallery/s05/art-left.png" sheets={mine} freshId={fresh}>
      <div className="s05-label s05-label--bottom">
        <h3>My Files</h3>
        <p>{mine.length} items</p>
      </div>
      <button type="button" className="s05-btn s05-btn--plus" aria-label="添加文件" onClick={add}
        onKeyDown={(event) => event.stopPropagation()}>
        <Plus size={15} strokeWidth={1.7} aria-hidden="true" />
      </button>
    </Folder>

    <Folder variant="white" left={340} order={1} sheets={archives} defaultOpen>
      <div className="s05-label s05-label--top">
        <h3>Archives</h3>
        <p>{archives.length} items</p>
      </div>
      <button type="button" className="s05-btn s05-btn--more" aria-label="洗牌" onClick={shuffle}
        onKeyDown={(event) => event.stopPropagation()}>
        <svg viewBox="0 0 24 10" width="21" height="9" aria-hidden="true">
          <circle cx="5" cy="5" r="3.3" /><circle cx="12" cy="5" r="3.3" /><circle cx="19" cy="5" r="3.3" />
        </svg>
      </button>
    </Folder>

    <Folder variant="dark" left={587} order={2} art="/gallery/s05/art-right.png" sheets={rightSeed}>
      <div className="s05-label s05-label--right">
        <h3>My Files</h3>
        <p>Wed 19 Aug</p>
      </div>
    </Folder>

    <p className="s05-caption">HOVER TO LEAN · CLICK TO OPEN · + TO ADD</p>
  </div>
}
