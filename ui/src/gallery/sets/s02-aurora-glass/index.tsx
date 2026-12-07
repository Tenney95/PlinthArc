import { useEffect, useRef, useState } from 'react'
import type { CSSProperties, PointerEvent, ReactNode } from 'react'
import type { GallerySetMeta, GallerySetProps } from '../../types'
import './style.css'

export const meta: GallerySetMeta = {
  id: 's02',
  title: '极光玻璃健康小组件 Aurora Glass',
  source: '小红书 · 乐山Art（Figma 作品）',
  ref: '/gallery/refs/s02.jpg',
  width: 1080,
  height: 1469,
  backdrop: '#3f414e',
  motion: [
    '入场：四张玻璃卡片按 Z 字顺序依次上浮、去模糊淡入（stagger 110ms，弹性缓出）。',
    '心率卡：3D 爱心按当前 bpm 节拍跳动并发光，数字每隔数秒在 87–91 之间轻微浮动；点击爱心触发一次光晕扩散。',
    '步行卡：进度条从 0 推进到 69%，表面有一道高光循环扫过；步数从 0 滚动计数到 5,096 后缓慢递增；点击行人图标暂停/继续。',
    '日历卡：中央深青色光斑缓慢漂移；点击任意日期胶囊即选中并同步更新标题 “Sept. N”。',
    '跑步卡：路线自起点描绘出现，之后一段亮光沿路线循环流动；终点光点带扩散波纹；点阵数字 12.60 轻微闪烁。',
    '悬停：卡片上浮并随指针轻微 3D 倾斜，亮度增强并有高光扫过；按下时缩放 0.98。',
  ],
}

const CARD = 364

/* Tilt-on-hover glass card */
function Glass({ kind, x, y, n, children }: { kind: string; x: number; y: number; n: number; children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null)
  const onMove = (e: PointerEvent<HTMLDivElement>) => {
    const el = ref.current
    if (!el) return
    const r = el.getBoundingClientRect()
    const px = (e.clientX - r.left) / r.width - 0.5
    const py = (e.clientY - r.top) / r.height - 0.5
    el.style.setProperty('--rx', `${(-py * 6).toFixed(2)}deg`)
    el.style.setProperty('--ry', `${(px * 6).toFixed(2)}deg`)
  }
  const onLeave = () => {
    ref.current?.style.setProperty('--rx', '0deg')
    ref.current?.style.setProperty('--ry', '0deg')
  }
  return <div className="s02-slot" style={{ left: x, top: y, width: CARD, height: CARD, '--n': n } as CSSProperties}>
    <div ref={ref} className={`s02-card s02-card--${kind}`} onPointerMove={onMove} onPointerLeave={onLeave}>
      {children}
    </div>
  </div>
}

/* Heart rate */
function HeartCard() {
  const [bpm, setBpm] = useState(89)
  const [burst, setBurst] = useState(0)
  useEffect(() => {
    const seq = [89, 90, 88, 89, 91, 89, 87, 89]
    let i = 0
    const t = window.setInterval(() => { i = (i + 1) % seq.length; setBpm(seq[i]) }, 2600)
    return () => window.clearInterval(t)
  }, [])
  const period = `${(60 / bpm).toFixed(3)}s`
  return <>
    <div className="s02-pink-label">Current</div>
    <div className="s02-pink-value">{bpm}</div>
    <div className="s02-pink-unit">bpm</div>
    <button type="button" className="s02-heart" aria-label="心率脉冲" style={{ '--beat': period } as CSSProperties}
      onClick={() => setBurst(b => b + 1)}>
      <svg viewBox="0 0 120 106" width="120" height="106" aria-hidden="true">
        <defs>
          <radialGradient id="s02-heart-fill" cx="0.5" cy="0.28" r="0.8">
            <stop offset="0" stopColor="#ffffff" />
            <stop offset="0.45" stopColor="#fbf7ff" />
            <stop offset="0.75" stopColor="#f4e2f6" stopOpacity="0.85" />
            <stop offset="1" stopColor="#f7c6e6" stopOpacity="0" />
          </radialGradient>
          <filter id="s02-heart-blur" x="-30%" y="-30%" width="160%" height="160%">
            <feGaussianBlur stdDeviation="2.6" />
          </filter>
        </defs>
        <path className="s02-heart-shape" filter="url(#s02-heart-blur)" fill="url(#s02-heart-fill)"
          d="M60 30 C52 12 36 8 25 10 C10 13 4 26 6 40 C9 60 32 78 60 100 C88 78 111 60 114 40 C116 26 110 13 95 10 C84 8 68 12 60 30 Z" />
      </svg>
      {burst > 0 && <span key={burst} className="s02-heart-burst" />}
    </button>
  </>
}

/* Walk */
function WalkCard() {
  const [steps, setSteps] = useState(0)
  const [paused, setPaused] = useState(false)
  const pausedRef = useRef(paused)
  pausedRef.current = paused
  useEffect(() => {
    const target = 5096
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    if (reduce) { setSteps(target); return }
    let raf = 0
    const start = performance.now() + 450
    const tick = (now: number) => {
      const p = Math.min(1, Math.max(0, (now - start) / 1600))
      setSteps(Math.round(target * (1 - Math.pow(1 - p, 3))))
      if (p < 1) raf = requestAnimationFrame(tick)
    }
    raf = requestAnimationFrame(tick)
    const t = window.setInterval(() => { if (!pausedRef.current) setSteps(s => (s >= 5096 ? s + 1 : s)) }, 1800)
    return () => { cancelAnimationFrame(raf); window.clearInterval(t) }
  }, [])
  return <>
    <button type="button" className={`s02-walk-icon${paused ? ' is-paused' : ''}`} aria-label={paused ? '继续' : '暂停'}
      onClick={() => setPaused(p => !p)}>
      <svg viewBox="0 0 20 34" width="20" height="34" aria-hidden="true">
        <circle cx="12.6" cy="3.6" r="3.4" fill="#fff" />
        <path d="M10.2 9.2 C12.6 8.4 14.6 9.4 15.2 11.6 L16.2 15.6 L19 17.4 C19.9 18 19.4 19.6 18.2 19.2 L14.4 17.6 L13.6 15.2 L12.2 20.4 L15.8 25.4 L17 32 C17.2 33.6 15 34 14.7 32.6 L13.2 26.6 L9.4 22.6 L7.8 27.6 L3.4 32.8 C2.5 33.8 0.8 32.6 1.6 31.4 L5.4 26.2 L8.2 13.6 L6.4 14.6 L5 19 C4.6 20.2 2.8 19.8 3.1 18.4 L4.6 13 C5.6 11.2 8 9.9 10.2 9.2 Z" fill="#fff" />
      </svg>
    </button>
    <div className="s02-walk-title">Walk</div>
    <div className="s02-walk-sub">1hr35min</div>
    <div className={`s02-bar${paused ? ' is-paused' : ''}`}>
      <div className="s02-bar-fill"><span className="s02-bar-glow" /><span className="s02-bar-shine" /></div>
    </div>
    <div className="s02-walk-value">{steps.toLocaleString('en-US')}</div>
    <div className="s02-walk-unit">steps</div>
  </>
}

/* Calendar */
const WEEK = ['S', 'M', 'T', 'W', 'T', 'F', 'S']
function CalendarCard() {
  const [day, setDay] = useState(4)
  const cells: (number | null)[] = [null, null, ...Array.from({ length: 30 }, (_, i) => i + 1)]
  return <>
    <span className="s02-cal-spot" />
    <div className="s02-cal-title">Sept. {day}</div>
    {WEEK.map((w, i) => <span key={i} className="s02-cal-wd" style={{ left: 58.5 + i * 41 }}>{w}</span>)}
    {cells.map((d, i) => d === null ? null : <button type="button" key={d}
      className={`s02-chip${d === day ? ' is-on' : ''}`}
      style={{ left: 58.5 + (i % 7) * 41, top: 173.5 + Math.floor(i / 7) * 30 }}
      onClick={() => setDay(d)}>{d}</button>)}
  </>
}

/* Run */
const GLYPHS: Record<string, string[]> = {
  '1': ['..#..', '.##..', '#.#..', '..#..', '..#..', '#####'],
  '2': ['.###.', '#...#', '....#', '.###.', '#....', '#####'],
  '6': ['.###.', '#....', '####.', '#...#', '#...#', '.###.'],
  '0': ['.###.', '#...#', '#...#', '#...#', '#...#', '.###.'],
  '.': ['..', '..', '..', '..', '##', '##'],
}
const LAYOUT: [string, number][] = [['1', 0], ['2', 6], ['.', 13], ['6', 18], ['0', 24]]
const DOTS = LAYOUT.flatMap(([ch, col]) => GLYPHS[ch].flatMap((row, r) =>
  [...row].map((c, k) => (c === '#' ? { x: (col + k) * 6.1, y: r * 5.84 } : null)).filter(Boolean) as { x: number; y: number }[]))

const ROUTE_HEAD = 'M114 91 C124 78 131 66 142 67 C160 68 180 104 202 105 C216 106 224 93 233 84'
const ROUTE_MID = 'M233 84 L252 114 L290 113 L281 150'
const ROUTE_TAIL = 'M281 150 L276 166 C240 171 160 166 100 158 C88 151 79 140 77 125 C80 112 98 101 114 91'
const ROUTE_ALL = `${ROUTE_HEAD} L252 114 L290 113 L276 166 C240 171 160 166 100 158 C88 151 79 140 77 125 C80 112 98 101 114 91`

function RunCard() {
  return <>
    <span className="s02-run-plate" />
    <svg className="s02-route" viewBox="0 0 364 364" width="364" height="364" aria-hidden="true">
      <defs>
        <filter id="s02-route-soft" x="-20%" y="-20%" width="140%" height="140%"><feGaussianBlur stdDeviation="2.2" /></filter>
        <filter id="s02-route-glow" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="1.4" /></filter>
      </defs>
      <path className="s02-route-tail" d={ROUTE_TAIL} pathLength={1} filter="url(#s02-route-soft)" />
      <path className="s02-route-mid" d={ROUTE_MID} pathLength={1} />
      <path className="s02-route-head" d={ROUTE_HEAD} pathLength={1} />
      <path className="s02-route-flow" d={ROUTE_ALL} pathLength={100} filter="url(#s02-route-glow)" />
      <circle className="s02-route-halo" cx="233" cy="84" r="12.5" />
      <circle className="s02-route-ping" cx="233" cy="84" r="12.5" />
      <circle cx="233" cy="84" r="3.6" fill="#fff4c4" />
    </svg>
    <div className="s02-run-label">Last test</div>
    <div className="s02-run-time">48min</div>
    <svg className="s02-matrix" viewBox="-2 -2 180 34" width="180" height="34" aria-hidden="true">
      {DOTS.map((d, i) => <circle key={i} cx={d.x} cy={d.y} r="1.35" style={{ '--i': (i * 37) % 23 } as CSSProperties} />)}
    </svg>
    <div className="s02-run-unit">km</div>
  </>
}

export default function S02AuroraGlass(_: GallerySetProps) {
  return <div className="s02">
    <img className="s02-chip-logo s02-chip-logo--figma" src="/gallery/s02/figma.png" alt="" />
    <img className="s02-chip-logo s02-chip-logo--leshan" src="/gallery/s02/leshan.png" alt="" />
    <img className="s02-brand" src="/gallery/s02/leshan-text.png" alt="乐山" />

    <Glass kind="pink" x={158} y={353} n={0}><HeartCard /></Glass>
    <Glass kind="blue" x={558} y={353} n={1}><WalkCard /></Glass>
    <Glass kind="teal" x={158} y={752} n={2}><CalendarCard /></Glass>
    <Glass kind="orange" x={558} y={752} n={3}><RunCard /></Glass>
  </div>
}
