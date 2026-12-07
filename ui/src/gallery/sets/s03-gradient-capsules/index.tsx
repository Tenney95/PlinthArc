import { useEffect, useRef, useState } from 'react'
import type { CSSProperties, PointerEvent as ReactPointerEvent, ReactNode } from 'react'
import type { GallerySetMeta, GallerySetProps } from '../../types'
import './style.css'

export const meta: GallerySetMeta = {
  id: 's03',
  title: '渐变胶囊卡片组件（夏夏）',
  source: '小红书 · 夏夏 XIA DESIGN',
  ref: '/gallery/refs/s03.jpg',
  width: 1080,
  height: 1440,
  backdrop: '#ffffff',
  motion: [
    '入场：十张胶囊卡按行列顺序依次上浮、轻微缩放淡入（stagger 70ms）。',
    'FIRST LIGHT：刻度弧依次点亮，白色“当前”刻度与三角指针沿弧线缓慢前进，日出粉色刻度呼吸。',
    'WORKOUT STREAK：竖条自下而上充能；点击任意一天切换完成状态，“N days” 实时更新；周四白色滑块上下浮动。',
    'LAPS：秒表实时计时（点击暂停/继续），中央白色泳道条脉动，两侧模糊条交替明灭模拟划水节奏。',
    '冥想 5M29S：秒数递增，弧形光条按 72 BPM 节奏自左向右扫过辉光，AVG 心率轻微波动。',
    '89 BPM：心形按 89 次/分心跳缩放并伴随红色光晕扩散；点击右侧圆形按钮开始/停止测量，波形条跳动、数值波动。',
    'ARRIVE IN：剩余分钟数定时递减并以翻页动画切换，冒号闪烁，LCD 面板悬停发光。',
    'COOLING TO：温度滑块可拖动（16°–30°），标题温度与两侧冷暖光条随之变化，光条缓慢流光。',
    '雷达：绿色光点沿航线往返滑行，亮线随之延伸，网格扫描光带横扫，D 徽章呼吸。',
    '潜水：左侧深度刻度持续滚动，潜水时长递增，水面倒计时递减并同步收缩黄色圆环，铃铛轻摇。',
    '日出日落：表盘内部漩涡阴影与光环缓慢旋转，环面高光流动，悬停加速。',
    '交互：所有卡片悬停上浮并增强阴影，按下轻微缩小；尊重 prefers-reduced-motion。',
  ],
}

const W = 298
const H = 129

function useReducedMotion() {
  const [reduced, setReduced] = useState(false)
  useEffect(() => {
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)')
    const update = () => setReduced(mq.matches)
    update()
    mq.addEventListener('change', update)
    return () => mq.removeEventListener('change', update)
  }, [])
  return reduced
}

/** Calls `fn` every `ms` while `active`. */
function useInterval(fn: () => void, ms: number, active = true) {
  const ref = useRef(fn)
  ref.current = fn
  useEffect(() => {
    if (!active) return
    const id = window.setInterval(() => ref.current(), ms)
    return () => window.clearInterval(id)
  }, [ms, active])
}

const pad = (n: number) => String(n).padStart(2, '0')

function Card({ n, x, y, kind, children, onClick }: { n: number; x: number; y: number; kind: string; children: ReactNode; onClick?: () => void }) {
  return <article className={`s03-card s03-card--${kind}`} style={{ left: x, top: y, '--n': n } as CSSProperties} onClick={onClick}>
    {children}
  </article>
}

/* ───────────── 1. FIRST LIGHT ───────────── */
function FirstLight({ reduced }: { reduced: boolean }) {
  const [now, setNow] = useState(-4)
  useInterval(() => setNow(v => (v >= 6 ? -8 : v + 1)), 1600, !reduced)
  const ticks = []
  for (let i = -10; i <= 10; i++) {
    const a = (i * 7 * Math.PI) / 180
    const x1 = 150 + 91 * Math.sin(a), y1 = 91 * Math.cos(a)
    const x2 = 150 + 117 * Math.sin(a), y2 = 117 * Math.cos(a)
    const edge = Math.abs(i)
    const cls = i === now ? 's03-fl-tick is-now' : i === 7 ? 's03-fl-tick is-sun' : edge === 10 ? 's03-fl-tick is-far' : edge === 9 ? 's03-fl-tick is-fade' : 's03-fl-tick'
    ticks.push(<line key={i} className={cls} x1={x1} y1={y1} x2={x2} y2={y2} style={{ '--i': i + 10 } as CSSProperties} />)
  }
  const pa = (now * 7 * Math.PI) / 180
  const px = 150 + 80 * Math.sin(pa), py = 80 * Math.cos(pa)
  const rot = -now * 7
  return <>
    <svg className="s03-svg" viewBox={`0 0 ${W} ${H}`} width={W} height={H} aria-hidden="true">
      {ticks}
      <g className="s03-fl-pointer" style={{ transform: `translate(${px}px, ${py}px) rotate(${rot}deg)` }}>
        <path d="M-3.6 -5 L5.4 0 L-3.6 5 Z" fill="#fff" />
      </g>
    </svg>
    <div className="s03-t s03-head"><b>10</b><i> H </i><b>23</b><i> M</i></div>
    <div className="s03-t s03-head s03-fl-title">FIRST LIGHT</div>
    <div className="s03-t s03-fl-12" style={{ left: 17 }}>12</div>
    <div className="s03-t s03-fl-12" style={{ right: 16 }}>12</div>
  </>
}

/* ───────────── 2. WORKOUT STREAK ───────────── */
const DAYS = ['M', 'T', 'W', 'T', 'F', 'S', 'S']
function Streak() {
  const [done, setDone] = useState([true, true, true, false, false, false, false])
  const count = 5 + done.filter(Boolean).length
  return <>
    <div className="s03-t s03-head s03-st-head"><b>{count}</b> days</div>
    <div className="s03-t s03-st-title">WORKOUT STREAK</div>
    {DAYS.map((d, i) => {
      const today = i === 3
      const cx = 29.5 + i * 40.4
      return <button key={i} type="button" className={`s03-st-day${done[i] ? ' is-done' : ''}${today ? ' is-today' : ''}`}
        style={{ left: cx - 14, '--i': i } as CSSProperties}
        aria-pressed={done[i]} aria-label={`day ${d}`}
        onClick={() => setDone(v => v.map((x, k) => (k === i ? !x : x)))}>
        <span className="s03-st-bar"><span className="s03-st-fill" />{today && !done[i] && <span className="s03-st-knob" />}</span>
        <span className="s03-st-label">{d}</span>
      </button>
    })}
  </>
}

/* ───────────── 3. LAPS ───────────── */
function Laps({ reduced }: { reduced: boolean }) {
  const [cs, setCs] = useState(196226)
  const [running, setRunning] = useState(true)
  const last = useRef(0)
  useEffect(() => {
    if (!running || reduced) return
    last.current = performance.now()
    const id = window.setInterval(() => {
      const t = performance.now()
      const d = Math.floor((t - last.current) / 10)
      if (d > 0) { last.current += d * 10; setCs(v => v + d) }
    }, 37)
    return () => window.clearInterval(id)
  }, [running, reduced])
  const m = Math.floor(cs / 6000), s = Math.floor(cs / 100) % 60, c = cs % 100
  return <div className={`s03-laps${running ? ' is-running' : ''}`} onClick={() => setRunning(v => !v)} title="点击暂停/继续">
    <div className="s03-t s03-head"><b>21</b><span className="s03-laps-unit"> LAPS</span></div>
    <div className="s03-t s03-head s03-laps-time">{pad(m)}:{pad(s)}.{pad(c)}</div>
    <div className="s03-t s03-laps-n" style={{ left: 17 }}>0</div>
    <div className="s03-t s03-laps-n" style={{ right: 16 }}>40</div>
    {Array.from({ length: 9 }, (_, i) => <span key={i} className={`s03-laps-bar s03-laps-bar--${Math.abs(i - 4)}`} style={{ left: 44.5 + i * 25.1, '--i': i } as CSSProperties} />)}
    <div className="s03-t s03-laps-pace"><b>80′46″</b><span>/100YD</span></div>
  </div>
}

/* ───────────── 4. MEDITATION / TEAL ───────────── */
function Teal({ reduced }: { reduced: boolean }) {
  const [sec, setSec] = useState(329)
  const [bpm, setBpm] = useState(72)
  useInterval(() => setSec(v => v + 1), 1000, !reduced)
  useInterval(() => setBpm(v => [72, 71, 72, 73, 72, 74, 73, 72][(v * 7 + Math.floor(performance.now() / 1000)) % 8]), 1700, !reduced)
  const bars = []
  const glow = [0.12, 0.3, 0.62, 0.9, 1, 0.92, 0.8, 0.55, 0.38, 0.26, 0.16]
  for (let k = 0; k < 11; k++) {
    const deg = -48 + k * 12
    const a = (deg * Math.PI) / 180
    const cx = 152, cy = 128
    const x1 = cx + 66 * Math.sin(a), y1 = cy - 66 * Math.cos(a)
    const x2 = cx + 85 * Math.sin(a), y2 = cy - 85 * Math.cos(a)
    bars.push(<line key={k} x1={x1} y1={y1} x2={x2} y2={y2} className="s03-tl-bar" style={{ '--g': glow[k], '--i': k } as CSSProperties} />)
  }
  return <>
    <svg className="s03-svg s03-tl-svg" viewBox={`0 0 ${W} ${H}`} width={W} height={H} aria-hidden="true">
      <defs>
        <linearGradient id="s03-tl-grad" x1="0" x2="1" y1="0" y2="0">
          <stop offset="0" stopColor="#2fe6cf" /><stop offset="0.45" stopColor="#8affd0" /><stop offset="1" stopColor="#2fe0d4" />
        </linearGradient>
      </defs>
      {bars}
    </svg>
    <svg className="s03-tl-icon" viewBox="0 0 28 26" width="28" height="26" aria-hidden="true">
      <circle cx="14" cy="4.2" r="3.4" fill="#33e3dc" />
      <path d="M2.5 8.5 7.6 13.4 10.6 11.2 M25.5 8.5 20.4 13.4 17.4 11.2" fill="none" stroke="#33e3dc" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
      <rect x="10.2" y="8.8" width="7.6" height="10" rx="3" fill="#33e3dc" />
      <path d="M3.6 20.6c3-2.4 6.6-2.6 10.4-1.2 3.8-1.4 7.4-1.2 10.4 1.2-2.6 2.6-6.6 3.4-10.4 2.2-3.8 1.2-7.8.4-10.4-2.2Z" fill="#33e3dc" />
    </svg>
    <div className="s03-t s03-head"><b>{Math.floor(sec / 60)}</b><i> M </i><b>{pad(sec % 60)}</b><i> S</i></div>
    <div className="s03-t s03-tl-avg"><i>AVG </i><b>{bpm}</b><i> BPM</i></div>
  </>
}

/* ───────────── 5. HEART ───────────── */
function Heart({ reduced }: { reduced: boolean }) {
  const [measuring, setMeasuring] = useState(false)
  const [bpm, setBpm] = useState(89)
  useInterval(() => setBpm(86 + Math.floor(Math.random() * 7)), 900, measuring && !reduced)
  return <div className={`s03-heart${measuring ? ' is-measuring' : ''}`} style={{ '--beat': `${(60 / bpm).toFixed(3)}s` } as CSSProperties}>
    <div className="s03-heart-glow" />
    <svg className="s03-heart-svg" viewBox="0 0 298 129" width={W} height={H} aria-hidden="true">
      <defs>
        <radialGradient id="s03-heart-g" cx="0.5" cy="0.42" r="0.62">
          <stop offset="0" stopColor="#fff2ea" /><stop offset="0.45" stopColor="#ffc9bc" /><stop offset="0.8" stopColor="#ff6f68" /><stop offset="1" stopColor="#ff2a32" />
        </radialGradient>
      </defs>
      <g className="s03-heart-shape">
        <path transform="translate(114 27.4) scale(3)" d="M19 14c1.49-1.46 3-3.21 3-5.5A5.5 5.5 0 0 0 16.5 3c-1.76 0-3 .5-4.5 2-1.5-1.5-2.74-2-4.5-2A5.5 5.5 0 0 0 2 8.5c0 2.3 1.5 4.05 3 5.5l7 7Z" fill="url(#s03-heart-g)" />
      </g>
    </svg>
    <div className="s03-t s03-head s03-heart-bpm">{bpm} BPM</div>
    <div className="s03-t s03-heart-ago">{measuring ? 'MEASURING' : '3M AGO'}</div>
    <button type="button" className="s03-heart-btn" aria-pressed={measuring} aria-label="measure heart rate" onClick={() => setMeasuring(v => !v)}>
      {[7, 15, 7, 21, 7, 15, 7].map((h, i) => <span key={i} style={{ height: h, '--i': i } as CSSProperties} />)}
    </button>
  </div>
}

/* ───────────── 6. ARRIVE ───────────── */
function Arrive({ reduced }: { reduced: boolean }) {
  const [mins, setMins] = useState(49)
  useInterval(() => setMins(v => (v <= 40 ? 49 : v - 1)), 6000, !reduced)
  return <>
    <div className="s03-t s03-head s03-ar-head">ARRIVE IN <b key={mins} className="s03-ar-min">{mins}</b> MINS</div>
    <div className="s03-ar-panel">
      <div className="s03-ar-lcd">
        <span className="s03-t s03-ar-digits" style={{ left: 28 }}>22<i className="s03-ar-colon">:</i>35</span>
        <svg className="s03-ar-bag" viewBox="0 0 28 24" width="28" height="24" aria-hidden="true">
          <path d="M9 5V2.6C9 1.7 9.7 1 10.6 1h6.8c.9 0 1.6.7 1.6 1.6V5" fill="none" stroke="#f3d23a" strokeWidth="2.2" />
          <rect x="0.5" y="5" width="27" height="18.5" rx="2.6" fill="#f3d23a" />
          <rect x="6" y="5" width="2.4" height="18.5" fill="#1d1c18" />
          <rect x="19.6" y="5" width="2.4" height="18.5" fill="#1d1c18" />
        </svg>
        <span className="s03-t s03-ar-digits" style={{ left: 192 }}>13C</span>
        <span className="s03-ar-split" />
      </div>
      <span className="s03-ar-notch s03-ar-notch--l" /><span className="s03-ar-notch s03-ar-notch--r" />
    </div>
  </>
}

/* ───────────── 7. COOLING ───────────── */
const T_MIN = 16, T_MAX = 30, TX0 = 18, TX1 = 282
function Cooling() {
  const [temp, setTemp] = useState(22)
  const dragging = useRef(false)
  const setFrom = (e: ReactPointerEvent<HTMLDivElement>) => {
    const r = e.currentTarget.getBoundingClientRect()
    const scale = r.width / (TX1 - TX0)
    const x = (e.clientX - r.left) / scale
    const v = T_MIN + Math.max(0, Math.min(1, x / (TX1 - TX0))) * (T_MAX - T_MIN)
    setTemp(Math.round(v * 2) / 2)
  }
  const hx = TX0 + ((temp - T_MIN) / (T_MAX - T_MIN)) * (TX1 - TX0)
  return <>
    <div className="s03-t s03-head s03-co-head"><span>COOLING TO </span><b>{temp % 1 ? temp.toFixed(1) : temp}°C</b></div>
    <div className="s03-co-track"
      onPointerDown={e => { dragging.current = true; e.currentTarget.setPointerCapture(e.pointerId); setFrom(e) }}
      onPointerMove={e => { if (dragging.current) setFrom(e) }}
      onPointerUp={() => { dragging.current = false }}
      onPointerCancel={() => { dragging.current = false }}
      role="slider" aria-valuemin={T_MIN} aria-valuemax={T_MAX} aria-valuenow={temp} tabIndex={0}
      onKeyDown={e => {
        if (e.key === 'ArrowLeft') setTemp(v => Math.max(T_MIN, v - 0.5))
        if (e.key === 'ArrowRight') setTemp(v => Math.min(T_MAX, v + 0.5))
      }}>
      <span className="s03-co-cold" style={{ width: Math.max(0, hx - 8 - TX0) }} />
      <span className="s03-co-warm" style={{ left: hx + 9 - TX0, width: Math.max(0, TX1 - 20 - hx - 9) }} />
      <span className="s03-co-handle" style={{ left: hx - 2.5 - TX0 }} />
      <span className="s03-t s03-co-lab" style={{ left: 0 }}>16°</span>
      <span className="s03-t s03-co-lab" style={{ right: 0 }}>30°</span>
    </div>
    <div className="s03-t s03-co-sched">Scheduled until 21:30</div>
  </>
}

/* ───────────── 8. RADAR ───────────── */
function Radar() {
  const O = { x: 17.5, y: 111.5 }
  const ends = [{ x: 65, y: 17.5 }, { x: 127, y: 17.5 }, { x: 188, y: 17.5 }, { x: 252, y: 17.5 }]
  const e = ends[2]
  return <>
    <div className="s03-rd-panel">
      <div className="s03-rd-scan" />
    </div>
    <svg className="s03-svg" viewBox={`0 0 ${W} ${H}`} width={W} height={H} aria-hidden="true">
      {ends.map((p, i) => <line key={i} x1={O.x} y1={O.y} x2={p.x} y2={p.y} className={i === 2 ? 's03-rd-line is-route' : 's03-rd-line'} />)}
      <line className="s03-rd-bright" x1={O.x} y1={O.y} x2={e.x} y2={e.y} pathLength={100} />
      <circle className="s03-rd-dot" r="4.6" cx={0} cy={0} style={{ '--ox': `${O.x}px`, '--oy': `${O.y}px`, '--dx': `${e.x - O.x}px`, '--dy': `${e.y - O.y}px` } as CSSProperties} />
    </svg>
    <div className="s03-rd-badge">D</div>
    <div className="s03-t s03-rd-stat">96<small>%</small> <em>123</em><small> km</small></div>
  </>
}

/* ───────────── 9. DIVE ───────────── */
function Dive({ reduced }: { reduced: boolean }) {
  const [dive, setDive] = useState(35 * 60 + 47)
  const [surface, setSurface] = useState(210)
  useInterval(() => { setDive(v => v + 1); setSurface(v => (v <= 0 ? 210 : v - 1)) }, 1000, !reduced)
  const R = 22.4, C = 2 * Math.PI * R
  const frac = (surface / 210) * 0.75
  return <>
    <div className="s03-dv-gauge" aria-hidden="true">
      <div className="s03-dv-lines">
        {Array.from({ length: 14 }, (_, i) => <span key={i} className={i % 2 === 0 ? 'is-major' : ''} style={{ top: i * 14.2 }} />)}
      </div>
    </div>
    <svg className="s03-dv-marker" viewBox="0 0 30 14" width="30" height="14" aria-hidden="true">
      <path d="M0.5 0.6 L13 7 L0.5 13.4 Z" fill="#fff" />
      <rect x="17" y="5.8" width="12.5" height="2.6" rx="1" fill="#fff" />
    </svg>
    <div className="s03-t s03-head" style={{ left: 55 }}><b>29</b> ft</div>
    <div className="s03-t s03-head s03-dv-time">{Math.floor(dive / 60)}:{pad(dive % 60)}</div>
    <div className="s03-dv-p1">
      <svg className="s03-dv-arrow" viewBox="0 0 16 20" width="16" height="20" aria-hidden="true">
        <path d="M8 18.5V2.5M1.8 8.6 8 2.4l6.2 6.2" fill="none" stroke="#fff" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
      <span className="s03-t s03-dv-surface">{pad(Math.floor(surface / 60))}:{pad(surface % 60)}</span>
      <span className="s03-t s03-dv-label">Surface Time</span>
    </div>
    <div className="s03-dv-p2">
      <svg viewBox="0 0 67 68" width="67" height="68" aria-hidden="true">
        <circle cx="34" cy="34.3" r={R} fill="none" stroke="#f3d52f" strokeWidth="5.6" strokeLinecap="round"
          strokeDasharray={`${C * frac} ${C}`} transform={`rotate(${17 - 90} 34 34.3)`} className="s03-dv-ring" />
        <g className="s03-dv-bell">
          <path d="M34 26.5c-3.6 0-5.8 2.7-5.8 6.2v3.8l-1.9 2.6h15.4l-1.9-2.6v-3.8c0-3.5-2.2-6.2-5.8-6.2Z" fill="#fff" />
          <circle cx="34" cy="25.7" r="1.2" fill="#fff" />
          <path d="M31.8 40.6a2.3 2.3 0 0 0 4.4 0Z" fill="#fff" />
        </g>
      </svg>
    </div>
  </>
}

/* ───────────── 10. SUNRISE ───────────── */
function SunIcon({ down }: { down?: boolean }) {
  return <svg viewBox="0 0 34 30" width="34" height="30" aria-hidden="true">
    {down
      ? <path d="M17 1v8.4M13.4 6.2 17 9.8l3.6-3.6" fill="none" stroke="#fff" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
      : <path d="M17 10V1.6M13.4 5 17 1.4 20.6 5" fill="none" stroke="#fff" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />}
    <path d="M9.6 22.4a7.4 7.4 0 0 1 14.8 0Z" fill="#fff" />
    <path d="M4 21.2h2.8M27.2 21.2H30M6.6 13.6l2 1.7M27.4 13.6l-2 1.7" stroke="#fff" strokeWidth="2.2" strokeLinecap="round" />
    <rect x="1" y="24.6" width="32" height="3.4" rx="1.2" fill="#fff" />
  </svg>
}

function Sunrise() {
  return <>
    <div className="s03-sn-icon" style={{ left: 18 }}><SunIcon /></div>
    <div className="s03-sn-icon" style={{ left: 247 }}><SunIcon down /></div>
    <div className="s03-sn-dial">
      <div className="s03-sn-ring" />
      <div className="s03-sn-disc"><div className="s03-sn-swirl" /></div>
      <div className="s03-sn-knob" />
      <svg className="s03-sn-marks" viewBox="0 0 114 114" width="114" height="114" aria-hidden="true">
        <path d="M49.5 29.5 57 23l7.5 6.5Z" fill="#fff" opacity="0.92" />
        <circle cx="12.5" cy="35" r="2.6" fill="#fff" />
        <circle cx="100.5" cy="34" r="2.6" fill="#fff" />
      </svg>
    </div>
    <div className="s03-t s03-sn-time" style={{ left: 13 }}>05:37</div>
    <div className="s03-t s03-sn-time" style={{ right: 11 }}>20:19</div>
  </>
}

const COLS = [189, 556]
const ROWS = [410, 607, 804, 1001, 1198]

export default function S03GradientCapsules(_: GallerySetProps) {
  const reduced = useReducedMotion()
  return <div className="s03">
    <Card n={0} x={COLS[0]} y={ROWS[0]} kind="first"><FirstLight reduced={reduced} /></Card>
    <Card n={1} x={COLS[1]} y={ROWS[0]} kind="streak"><Streak /></Card>
    <Card n={2} x={COLS[0]} y={ROWS[1]} kind="laps"><Laps reduced={reduced} /></Card>
    <Card n={3} x={COLS[1]} y={ROWS[1]} kind="teal"><Teal reduced={reduced} /></Card>
    <Card n={4} x={COLS[0]} y={ROWS[2]} kind="heart"><Heart reduced={reduced} /></Card>
    <Card n={5} x={COLS[1]} y={ROWS[2]} kind="arrive"><Arrive reduced={reduced} /></Card>
    <Card n={6} x={COLS[0]} y={ROWS[3]} kind="cool"><Cooling /></Card>
    <Card n={7} x={COLS[1]} y={ROWS[3]} kind="radar"><Radar /></Card>
    <Card n={8} x={COLS[0]} y={ROWS[4]} kind="dive"><Dive reduced={reduced} /></Card>
    <Card n={9} x={COLS[1]} y={ROWS[4]} kind="sun"><Sunrise /></Card>
  </div>
}
