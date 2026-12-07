import type { CSSProperties } from 'react'
import type { GallerySetMeta, GallerySetProps } from '../../types'
import './style.css'

export const meta: GallerySetMeta = {
  id: 's06',
  title: '三联特性卡 Instant / Adaptive / Open',
  source: '微信截图 223704',
  ref: '/gallery/refs/s06.png',
  width: 789,
  height: 385,
  backdrop: '#dddfdc',
  motion: [
    '入场：三张卡片自左向右依次上浮淡入（stagger 90ms，弹性缓出）。',
    'Instant：点阵以中心为源，亮度波纹快速扩散循环，暗示“瞬时响应”。',
    'Adaptive：白色圆点在多个布局间缓慢重排，光标沿路径滑动并点击，圆环随之扩张。',
    'Open：浅橙点阵缓慢呼吸，底部暖色光晕轻微漂移。',
    '悬停：卡片上浮 4px，光晕增强，点阵动画加速。',
  ],
}

type Dot = { x: number; y: number; r: number; tone: number; ring?: boolean }

/* Dot cluster approximating the reference (coordinates relative to the card, px). */
const instantDots: Dot[] = [
  { x: 54, y: 32, r: 2.2, tone: 0.35 },
  { x: 42, y: 43, r: 4.6, tone: 0.32 }, { x: 54, y: 43, r: 4.6, tone: 0.42 }, { x: 66, y: 43, r: 4.6, tone: 0.3 },
  { x: 30, y: 55, r: 4.6, tone: 0.28 }, { x: 42, y: 55, r: 4.6, tone: 0.4 }, { x: 54, y: 55, r: 4.6, tone: 0.7, ring: true },
  { x: 66, y: 55, r: 4.6, tone: 0.45 }, { x: 78, y: 55, r: 4.6, tone: 0.5 },
  { x: 30, y: 67, r: 4.6, tone: 0.3 }, { x: 42, y: 67, r: 4.6, tone: 0.44 }, { x: 54, y: 67, r: 4.6, tone: 0.6 },
  { x: 66, y: 67, r: 4.6, tone: 0.48 }, { x: 78, y: 67, r: 4.6, tone: 0.36 },
  { x: 42, y: 79, r: 4.6, tone: 0.42 }, { x: 54, y: 79, r: 4.6, tone: 0.52 }, { x: 66, y: 79, r: 4.6, tone: 0.55 },
  { x: 54, y: 91, r: 4.6, tone: 0.38 }, { x: 66, y: 91, r: 4.6, tone: 0.5 },
  { x: 30, y: 91, r: 4.6, tone: 0.18, ring: true }, { x: 42, y: 103, r: 3.6, tone: 0.2 },
  { x: 54, y: 103, r: 3.6, tone: 0.24 }, { x: 66, y: 103, r: 3.6, tone: 0.15 },
]

const adaptiveDots: Dot[] = [
  { x: 102, y: 46, r: 8, tone: 1 }, { x: 82, y: 59, r: 7, tone: 1, ring: true }, { x: 98, y: 68, r: 8, tone: 1 },
  { x: 116, y: 62, r: 5, tone: 1 }, { x: 76, y: 76, r: 7, tone: 1 }, { x: 112, y: 84, r: 6, tone: 1, ring: true },
  { x: 128, y: 82, r: 6.5, tone: 1 }, { x: 90, y: 94, r: 5.5, tone: 1, ring: true }, { x: 108, y: 102, r: 6, tone: 1 },
  { x: 122, y: 102, r: 6.5, tone: 1 }, { x: 138, y: 96, r: 5, tone: 1, ring: true }, { x: 122, y: 116, r: 5.5, tone: 1 },
  { x: 138, y: 112, r: 5, tone: 1, ring: true },
]

const openDots: Dot[] = [
  { x: 54, y: 32, r: 2, tone: 0.3 }, { x: 30, y: 43, r: 4.2, tone: 0.35 }, { x: 54, y: 43, r: 4.2, tone: 0.4 },
  { x: 66, y: 43, r: 4.2, tone: 0.55 }, { x: 78, y: 43, r: 4.2, tone: 0.42 },
  { x: 30, y: 55, r: 4.2, tone: 0.25, ring: true }, { x: 54, y: 55, r: 4.2, tone: 0.7 }, { x: 78, y: 55, r: 4.2, tone: 0.5 },
  { x: 54, y: 67, r: 4.2, tone: 0.55 }, { x: 66, y: 67, r: 4.2, tone: 0.32 },
  { x: 54, y: 79, r: 3.6, tone: 0.3 }, { x: 42, y: 67, r: 3.6, tone: 0.25 },
]

function DotField({ dots, color, className }: { dots: Dot[]; color: string; className: string }) {
  return <svg className={className} viewBox="0 0 160 130" width="160" height="130" aria-hidden="true">
    {dots.map((dot, index) => {
      const distance = Math.hypot(dot.x - 56, dot.y - 60)
      const style = { '--d': `${(distance / 60).toFixed(2)}s`, '--i': index, '--tone': dot.tone } as CSSProperties
      return dot.ring
        ? <circle key={index} cx={dot.x} cy={dot.y} r={dot.r - 0.8} fill="none" stroke={color} strokeWidth="1.4" style={style} />
        : <circle key={index} cx={dot.x} cy={dot.y} r={dot.r} fill={color} style={style} />
    })}
  </svg>
}

export default function S06Features(_: GallerySetProps) {
  return <div className="s06">
    <article className="s06-card s06-card--instant" style={{ '--n': 0 } as CSSProperties}>
      <DotField dots={instantDots} color="#bdbdbd" className="s06-dots s06-dots--instant" />
      <div className="s06-copy">
        <h3>Instant</h3>
        <p>Every action lands in under a second, no spinners</p>
      </div>
    </article>

    <article className="s06-card s06-card--adaptive" style={{ '--n': 1 } as CSSProperties}>
      <DotField dots={adaptiveDots} color="#ffffff" className="s06-dots s06-dots--adaptive" />
      <svg className="s06-cursor" viewBox="0 0 24 24" width="22" height="22" aria-hidden="true">
        <path d="M5 3.5 19 11l-6.2 1.6L9.6 19z" fill="#1b1b1b" stroke="#fff" strokeWidth="1.6" strokeLinejoin="round" />
      </svg>
      <div className="s06-copy">
        <h3>Adaptive</h3>
        <p>The surface reshapes around the work in front of you</p>
      </div>
    </article>

    <article className="s06-card s06-card--open" style={{ '--n': 2 } as CSSProperties}>
      <DotField dots={openDots} color="#f4a77a" className="s06-dots s06-dots--open" />
      <div className="s06-copy">
        <h3>Open</h3>
        <p>Bring your own model, data, and tooling no lock-in</p>
      </div>
    </article>
  </div>
}
