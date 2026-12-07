import { useState, type CSSProperties } from 'react'
import type { GallerySetMeta, GallerySetProps } from '../../types'
import './style.css'

export const meta: GallerySetMeta = {
  id: 's09',
  title: 'AI OS 暗色发光仪表盘',
  source: 'Slava Kornilov · AI OS',
  ref: '/gallery/refs/s09.jpg',
  width: 1080,
  height: 1350,
  backdrop: '#050408',
  motion: [
    '入场：所有悬浮玻璃卡片与主面板按层次依次上浮淡入（stagger 45ms），背景紫色光晕缓慢呼吸。',
    'Main 93%：点阵数字微弱闪烁，右侧黄色标尺缓慢上下微调，点击可切换电量档位。',
    'Weather Today 29°：珊瑚红光晕呼吸，底部刻度微幅起伏，点击可切换星期与温度。',
    'Color Experienced：中心薄荷绿光球脉动、外圈点环慢速旋转，点击可在 Green / Cyan / Amber 间切换。',
    'Songs Next 09:56：点阵时间冒号闪烁，底部音轨标尺律动，点击可切换播放/暂停状态。',
    'Today’s Matrix 2.0：毛玻璃高光柔和，点击卡片或 ±3 可微调矩阵分值并联动标尺。',
    '应用图标坞与大号闹钟播放键：悬停微抬并增强光晕，点击大号图标可切换播放/暂停态。',
    '点阵问号「?」：9 颗白色圆点沿问号轨迹循环亮度波纹。',
    'Light Variability 45：环形刻度沿右上高亮弧段循环扫光。',
    'Balance / Sleep / Enhance / Skin 四联卡：双正弦波流动、圆环波浪呼吸、情绪均衡器律动、散点气泡缓慢漂浮。',
    'Natural vs Artificial 双卡：点击滑轨可拖动黄三角并实时更新百分比。',
    '底部日程时间轴：红色时间指针轻脉动，点击日程卡可切换 ON/OFF 状态。',
  ],
}

/* 5x5 dot-matrix glyphs matching the reference poster dot-for-dot. */
const GLYPHS: Record<string, string[]> = {
  '0': ['.###.', '#...#', '#...#', '#...#', '.###.'],
  '1': ['..#..', '.##..', '..#..', '..#..', '.###.'],
  '2': ['.###.', '#...#', '..##.', '.#...', '#####'],
  '3': ['.###.', '#...#', '..##.', '#...#', '.###.'],
  '4': ['...#.', '..##.', '.#.#.', '#####', '...#.'],
  '5': ['#####', '#....', '####.', '....#', '####.'],
  '6': ['..##.', '.#...', '####.', '#...#', '.###.'],
  '7': ['#####', '...#.', '..#..', '.#...', '.#...'],
  '8': ['.###.', '#...#', '.###.', '#...#', '.###.'],
  '9': ['.###.', '#...#', '.####', '...#.', '.##..'],
  '%': ['##..#', '##.#.', '..#..', '.#.##', '#..##'],
  ':': ['.', '#', '.', '#', '.'],
  '.': ['.', '.', '.', '.', '#'],
}

function DotText({
  text,
  dotR = 2.4,
  step = 6.2,
  gap = 5.5,
  color = '#ffffff',
  className = '',
}: {
  text: string
  dotR?: number
  step?: number
  gap?: number
  color?: string
  className?: string
}) {
  const circles: { cx: number; cy: number; key: string; delay: number }[] = []
  let xCursor = dotR + 0.5
  let idx = 0

  for (const ch of text) {
    const rows = GLYPHS[ch]
    if (!rows) {
      xCursor += step * 2
      continue
    }
    const cols = rows[0].length
    for (let r = 0; r < rows.length; r++) {
      for (let c = 0; c < cols; c++) {
        if (rows[r][c] === '#') {
          circles.push({
            cx: xCursor + c * step,
            cy: dotR + 0.5 + r * step,
            key: `${idx}-${r}-${c}`,
            delay: ((r + c + idx) % 7) * 0.28,
          })
        }
      }
    }
    xCursor += cols * step + gap
    idx++
  }

  const width = Math.max(1, xCursor - gap + dotR + 0.5)
  const height = dotR * 2 + 1 + 4 * step

  return (
    <svg
      className={`s09-dottext ${className}`}
      viewBox={`0 0 ${width.toFixed(1)} ${height.toFixed(1)}`}
      width={width}
      height={height}
      aria-label={text}
    >
      {circles.map((d) => (
        <circle
          key={d.key}
          cx={d.cx}
          cy={d.cy}
          r={dotR}
          fill={color}
          style={{ '--d': `${d.delay.toFixed(2)}s` } as CSSProperties}
        />
      ))}
    </svg>
  )
}

/* Skin Damage Monitoring scatter bubbles (relative to 215x255 card) */
const SKIN_DOTS: { cx: number; cy: number; r: number; dim?: boolean }[] = [
  { cx: 52, cy: 100, r: 4.5, dim: true },
  { cx: 50, cy: 108, r: 2.5, dim: true },
  { cx: 68, cy: 101, r: 4, dim: true },
  { cx: 88, cy: 92, r: 4.5 },
  { cx: 102, cy: 110, r: 9 },
  { cx: 121, cy: 106, r: 4.5 },
  { cx: 141, cy: 113, r: 9.2 },
  { cx: 75, cy: 128, r: 4.8 },
  { cx: 75, cy: 141, r: 4.5 },
  { cx: 95, cy: 141, r: 9 },
  { cx: 101, cy: 133, r: 8.5 },
  { cx: 122, cy: 132, r: 9.5 },
  { cx: 131, cy: 134, r: 8.5 },
  { cx: 124, cy: 143, r: 8.8 },
  { cx: 137, cy: 138, r: 4.5 },
  { cx: 146, cy: 146, r: 4.5, dim: true },
  { cx: 108, cy: 156, r: 4.5 },
  { cx: 121, cy: 156, r: 4.5 },
  { cx: 58, cy: 172, r: 4.5, dim: true },
  { cx: 75, cy: 168, r: 9.2 },
  { cx: 117, cy: 168, r: 4.5 },
  { cx: 117, cy: 173, r: 4.8 },
  { cx: 124, cy: 172, r: 4.2, dim: true },
  { cx: 156, cy: 168, r: 4.5, dim: true },
  { cx: 99, cy: 184, r: 9 },
  { cx: 117, cy: 192, r: 4.5, dim: true },
  { cx: 131, cy: 204, r: 8.8 },
  { cx: 138, cy: 206, r: 8.2 },
  { cx: 141, cy: 198, r: 5.5 },
]

/* Dotted '?' glyph (9 circles matching s09 reference) */
const QMARK_DOTS = [
  { cx: 22, cy: 48 },
  { cx: 43, cy: 25 },
  { cx: 65, cy: 25 },
  { cx: 87, cy: 25 },
  { cx: 107, cy: 48 },
  { cx: 107, cy: 70 },
  { cx: 86, cy: 93 },
  { cx: 65, cy: 115 },
  { cx: 44, cy: 135 },
]

const WEATHER_STATES = [
  { day: 'Sun', temp: '29' },
  { day: 'Mon', temp: '27' },
  { day: 'Tue', temp: '31' },
]

const COLOR_STATES = [
  { label: 'Green', orb: '#9ee295', glow: 'rgba(158, 226, 149, 0.32)', pos: 50 },
  { label: 'Cyan', orb: '#7be8e2', glow: 'rgba(123, 232, 226, 0.34)', pos: 68 },
  { label: 'Amber', orb: '#f4d37a', glow: 'rgba(244, 211, 122, 0.34)', pos: 32 },
]

const MAIN_LEVELS = [
  { label: '93%', pct: 52 },
  { label: '96%', pct: 38 },
  { label: '88%', pct: 66 },
]

export default function S09AiOs({ replay }: GallerySetProps) {
  const [weatherIdx, setWeatherIdx] = useState(0)
  const [colorIdx, setColorIdx] = useState(0)
  const [mainIdx, setMainIdx] = useState(0)
  const [songsPlaying, setSongsPlaying] = useState(true)
  const [matrixVal, setMatrixVal] = useState(2.0)
  const [olivePct, setOlivePct] = useState(75)
  const [purplePct, setPurplePct] = useState(75)
  const [alarmPlaying, setAlarmPlaying] = useState(true)
  const [dogOn, setDogOn] = useState(true)
  const [runOn, setRunOn] = useState(true)
  const [activeNav, setActiveNav] = useState('Dashboard')

  const weather = WEATHER_STATES[weatherIdx]
  const colorMode = COLOR_STATES[colorIdx]
  const mainLevel = MAIN_LEVELS[mainIdx]

  const handleSliderClick = (
    e: React.MouseEvent<HTMLDivElement>,
    setter: (v: number) => void
  ) => {
    const rect = e.currentTarget.getBoundingClientRect()
    const ratio = Math.min(1, Math.max(0, (e.clientX - rect.left) / rect.width))
    setter(Math.round(ratio * 100))
  }

  return (
    <div className="s09" key={replay}>
      {/* Background ambient glows matching the poster */}
      <div className="s09-bg" aria-hidden="true" />

      {/* 1. Top-right Blue Cap Portrait Card (behind Songs & Dock) */}
      <div className="s09-card s09-bluecap" style={{ '--n': 0 } as CSSProperties}>
        <img src="/gallery/s09/bluecap.jpg" alt="" draggable={false} />
      </div>

      {/* 2. Central Main Dashboard Panel */}
      <section className="s09-card s09-main-panel" style={{ '--n': 1 } as CSSProperties}>
        {/* Red-lit portrait left/center */}
        <img
          className="s09-portrait-img"
          src="/gallery/s09/portrait.jpg"
          alt=""
          draggable={false}
        />

        {/* Top navigation bar inside main panel */}
        <nav className="s09-nav" aria-label="Dashboard navigation">
          {['Dashboard', 'Projects', 'Clients', 'Tasks', 'Invoices'].map((item) => (
            <button
              key={item}
              type="button"
              className={`s09-nav-btn ${activeNav === item ? 'is-active' : ''}`}
              onClick={() => setActiveNav(item)}
            >
              {item}
            </button>
          ))}
        </nav>

        {/* Big dotted '?' glyph on upper-left of main panel */}
        <svg
          className="s09-qmark"
          viewBox="0 0 130 150"
          width="130"
          height="150"
          aria-hidden="true"
        >
          {QMARK_DOTS.map((pt, i) => (
            <circle
              key={i}
              cx={pt.cx}
              cy={pt.cy}
              r="10.4"
              fill="#ffffff"
              style={{ '--i': i } as CSSProperties}
            />
          ))}
        </svg>

        {/* Small circular avatar above Slava Kornilov */}
        <div className="s09-avatar">
          <img src="/gallery/s09/avatar.jpg" alt="" draggable={false} />
        </div>

        {/* 2x2 Vibrant Glow Cards inside Main Panel */}
        {/* Balance Vitamin D */}
        <article className="s09-subcard s09-balance" style={{ '--n': 4 } as CSSProperties}>
          <div className="s09-head">
            <h3>Balance</h3>
            <p>Vitamin D</p>
          </div>
          <div className="s09-balance-num">
            <DotText text="85" dotR={2.35} step={5.5} gap={6.2} />
          </div>
          <svg className="s09-balance-wave" viewBox="0 0 190 42" width="190" height="42" aria-hidden="true">
            <line x1="12" y1="22" x2="178" y2="22" stroke="rgba(255,255,255,0.35)" strokeWidth="1" />
            <line x1="12" y1="22" x2="132" y2="22" stroke="#f7ef8a" strokeWidth="1.2" />
            <path
              className="s09-wave-a"
              d="M 12 22 Q 34 36 56 22 T 100 22 T 134 22"
              fill="none"
              stroke="#f7ef8a"
              strokeWidth="1.5"
            />
            <path
              className="s09-wave-b"
              d="M 12 22 Q 34 10 56 22 T 100 22 T 134 22"
              fill="none"
              stroke="rgba(247,239,138,0.45)"
              strokeWidth="1.1"
            />
            <polygon points="128,12 140,12 134,23" fill="#f7ef8a" />
          </svg>
          <span className="s09-foot">Good</span>
        </article>

        {/* Sleep Quality */}
        <article className="s09-subcard s09-sleep" style={{ '--n': 5 } as CSSProperties}>
          <div className="s09-head">
            <h3>Sleep</h3>
            <p>Quality</p>
          </div>
          <div className="s09-sleep-ring">
            <svg viewBox="0 0 160 160" width="160" height="160" aria-hidden="true">
              <circle
                cx="80"
                cy="80"
                r="66"
                fill="none"
                stroke="rgba(255,255,255,0.16)"
                strokeWidth="1"
              />
              <g className="s09-sleep-arc">
                <path
                  d="M 80 14 C 110 14, 146 42, 146 80"
                  fill="none"
                  stroke="#d9f47b"
                  strokeWidth="1.6"
                />
                <path
                  d="M 80 14 C 95 40, 118 32, 126 42 C 138 56, 144 64, 146 80"
                  fill="none"
                  stroke="#d9f47b"
                  strokeWidth="1.4"
                />
                <path
                  d="M 80 14 C 118 4, 126 32, 120 48 C 114 64, 134 74, 146 80"
                  fill="none"
                  stroke="rgba(217,244,123,0.42)"
                  strokeWidth="1.1"
                />
              </g>
            </svg>
            <div className="s09-sleep-val">
              <DotText text="25" dotR={2.3} step={5.3} gap={5.5} />
              <span className="s09-sleep-pct">%</span>
            </div>
          </div>
          <span className="s09-foot">Vitamin D</span>
        </article>

        {/* Enhance Mood */}
        <article className="s09-subcard s09-enhance" style={{ '--n': 6 } as CSSProperties}>
          <div className="s09-head">
            <h3>Enhance</h3>
            <p>Mood</p>
          </div>
          <div className="s09-enhance-num">
            <DotText text="45" dotR={2.3} step={5.3} gap={5.5} />
          </div>
          <div className="s09-enhance-bars" aria-hidden="true">
            {Array.from({ length: 25 }, (_, i) => {
              const dist = Math.abs(i - 12)
              const h = dist === 0 ? 64 : dist === 1 ? 56 : dist === 2 ? 40 : dist === 3 ? 28 : 26
              const isCenter = dist === 0
              const isNear = dist <= 2
              return (
                <span
                  key={i}
                  className={`s09-ebar ${isCenter ? 'is-center' : isNear ? 'is-near' : ''}`}
                  style={{ '--h': `${h}px`, '--i': i } as CSSProperties}
                />
              )
            })}
          </div>
          <span className="s09-foot">Nice</span>
        </article>

        {/* Skin Damage Monitoring */}
        <article className="s09-subcard s09-skin" style={{ '--n': 7 } as CSSProperties}>
          <div className="s09-head">
            <h3>Skin Damage</h3>
            <p>Monitoring</p>
          </div>
          <svg className="s09-skin-plot" viewBox="0 0 215 255" width="215" height="255" aria-hidden="true">
            <line x1="108" y1="68" x2="108" y2="220" stroke="rgba(255,255,255,0.22)" strokeWidth="1" />
            <line x1="28" y1="156" x2="188" y2="156" stroke="rgba(255,255,255,0.22)" strokeWidth="1" />
            {SKIN_DOTS.map((d, i) => (
              <circle
                key={i}
                cx={d.cx}
                cy={d.cy}
                r={d.r}
                fill={d.dim ? 'rgba(69, 178, 245, 0.34)' : '#39b6ff'}
                className="s09-skin-dot"
                style={{ '--i': i } as CSSProperties}
              />
            ))}
          </svg>
          <div className="s09-skin-foot">
            <span>AM</span>
            <span>PM</span>
          </div>
        </article>
      </section>

      {/* 3. Blurred Glass Card peeking behind bottom-right */}
      <div className="s09-card s09-blurred-peek" style={{ '--n': 8 } as CSSProperties} aria-hidden="true" />

      {/* 4. Bottom-Center Schedule & Timeline Card */}
      <section className="s09-card s09-timeline" style={{ '--n': 9 } as CSSProperties}>
        <div className="s09-sched-row">
          <button
            type="button"
            className={`s09-sched-tile ${dogOn ? 'is-on' : ''}`}
            onClick={() => setDogOn((v) => !v)}
          >
            <span className="s09-on-pill">{dogOn ? 'ON' : 'OFF'}</span>
            <div className="s09-sched-meta">
              <span className="s09-sched-label">Walking the dog</span>
              <DotText text="09:50" dotR={1.45} step={3.7} gap={3} color="rgba(255,255,255,0.82)" />
            </div>
          </button>

          <button
            type="button"
            className={`s09-sched-tile ${runOn ? 'is-on' : ''}`}
            onClick={() => setRunOn((v) => !v)}
          >
            <span className="s09-on-pill">{runOn ? 'ON' : 'OFF'}</span>
            <div className="s09-sched-meta">
              <span className="s09-sched-label">Morning Run</span>
              <DotText text="10:00" dotR={1.45} step={3.7} gap={3} color="rgba(255,255,255,0.82)" />
            </div>
          </button>
        </div>

        <div className="s09-tl-bar">
          <button type="button" className="s09-tl-iconbtn" aria-label="Calendar">
            <svg viewBox="0 0 18 18" width="15" height="15" fill="none" stroke="currentColor" strokeWidth="1.4">
              <rect x="2.5" y="3.5" width="13" height="12" rx="2" />
              <line x1="2.5" y1="7" x2="15.5" y2="7" />
              <line x1="6" y1="2" x2="6" y2="4.5" />
              <line x1="12" y1="2" x2="12" y2="4.5" />
              <line x1="6" y1="10.5" x2="10" y2="10.5" />
              <line x1="6" y1="13" x2="12" y2="13" />
            </svg>
          </button>

          <div className="s09-tl-pill">
            <div className="s09-tl-ticks s09-tl-ticks--top" aria-hidden="true">
              {Array.from({ length: 28 }, (_, i) => (
                <span key={i} className={i % 5 === 0 ? 'is-tall' : ''} />
              ))}
            </div>
            <div className="s09-tl-playhead" aria-hidden="true" />
            <span className="s09-tl-now">9:41</span>
            <span className="s09-tl-next">10:00</span>
            <div className="s09-tl-ticks s09-tl-ticks--bot" aria-hidden="true">
              {Array.from({ length: 28 }, (_, i) => (
                <span key={i} className={i % 5 === 0 ? 'is-tall' : ''} />
              ))}
            </div>
          </div>

          <button
            type="button"
            className="s09-tl-iconbtn"
            aria-label="Add schedule"
            onClick={() => {
              setDogOn(true)
              setRunOn(true)
            }}
          >
            +
          </button>
        </div>
      </section>

      {/* 5. Color Experienced (behind Main 93% & Matrix) */}
      <article
        className="s09-card s09-color-exp"
        style={{ '--n': 2, '--orb': colorMode.orb, '--orb-glow': colorMode.glow } as CSSProperties}
        onClick={() => setColorIdx((i) => (i + 1) % COLOR_STATES.length)}
      >
        <div className="s09-head">
          <h3>Color</h3>
          <p>Experienced</p>
        </div>
        <div className="s09-color-dial">
          <svg className="s09-color-dots" viewBox="0 0 84 84" width="84" height="84" aria-hidden="true">
            {Array.from({ length: 20 }, (_, i) => {
              const a = (i / 20) * Math.PI * 2 - Math.PI / 2
              const x = 42 + Math.cos(a) * 34
              const y = 42 + Math.sin(a) * 34
              const bright = i === 0 || i === 1 || i === 10 || i === 19
              return (
                <circle
                  key={i}
                  cx={x}
                  cy={y}
                  r={bright ? 1.5 : 1}
                  fill={bright ? 'rgba(255,255,255,0.8)' : 'rgba(255,255,255,0.22)'}
                />
              )
            })}
          </svg>
          <span className="s09-color-orb" />
        </div>
        <div className="s09-color-ruler">
          <div className="s09-color-ticks" aria-hidden="true">
            {Array.from({ length: 29 }, (_, i) => (
              <span key={i} />
            ))}
          </div>
          <div
            className="s09-color-needle"
            style={{ left: `${colorMode.pos}%` }}
            aria-hidden="true"
          />
          <div
            className="s09-color-tri"
            style={{ left: `${colorMode.pos}%` }}
            aria-hidden="true"
          />
        </div>
        <span className="s09-foot s09-color-foot">{colorMode.label}</span>
      </article>

      {/* 6. Songs Next 09:56 (behind Main 93% bottom-right) */}
      <article
        className={`s09-card s09-songs ${songsPlaying ? 'is-playing' : ''}`}
        style={{ '--n': 3 } as CSSProperties}
        onClick={() => setSongsPlaying((v) => !v)}
      >
        <div className="s09-songs-top">
          <h3>Songs</h3>
          <span className="s09-songs-ring" aria-hidden="true" />
        </div>
        <span className="s09-songs-next">Next</span>
        <div className="s09-songs-time">
          <DotText text="09:56" dotR={1.9} step={4.4} gap={4.2} />
        </div>
        <div className="s09-songs-bars" aria-hidden="true">
          {Array.from({ length: 35 }, (_, i) => {
            const isYellow = i === 5
            const isWhite = i === 15 || i === 25 || i === 27
            return (
              <span
                key={i}
                className={`s09-sbar ${isYellow ? 'is-yellow' : isWhite ? 'is-white' : ''}`}
                style={{ '--i': i } as CSSProperties}
              />
            )
          })}
        </div>
      </article>

      {/* 7. Main 93% (frosted glass overlapping Color Experienced & Songs) */}
      <article
        className="s09-card s09-main93"
        style={{ '--n': 4 } as CSSProperties}
        onClick={() => setMainIdx((i) => (i + 1) % MAIN_LEVELS.length)}
      >
        <span className="s09-main93-title">Main</span>
        <div className="s09-main93-num">
          <DotText text={mainLevel.label} dotR={2.4} step={5.6} gap={6.5} />
        </div>
        <span className="s09-main93-foot">All Day lite</span>

        <div className="s09-main93-ruler" aria-hidden="true">
          {Array.from({ length: 25 }, (_, i) => {
            const isActive = Math.abs(i - Math.round((mainLevel.pct / 100) * 24)) === 0
            const isNear = Math.abs(i - Math.round((mainLevel.pct / 100) * 24)) <= 2
            return (
              <span
                key={i}
                className={`s09-mruler-line ${isActive ? 'is-active' : isNear ? 'is-near' : ''}`}
              />
            )
          })}
          <span className="s09-mruler-tri" style={{ top: `${mainLevel.pct}%` }} />
        </div>
      </article>

      {/* 8. Weather Today 29° */}
      <article
        className="s09-card s09-weather"
        style={{ '--n': 2 } as CSSProperties}
        onClick={() => setWeatherIdx((i) => (i + 1) % WEATHER_STATES.length)}
      >
        <div className="s09-head">
          <h3>Weather</h3>
          <p>Today</p>
        </div>
        <div className="s09-weather-num">
          <DotText text={weather.temp} dotR={1.95} step={4.6} gap={5} />
          <span className="s09-weather-deg">o</span>
        </div>
        <div className="s09-weather-ruler" aria-hidden="true">
          {Array.from({ length: 31 }, (_, i) => {
            const isCenter = i === 15
            const isMajor = i % 5 === 0
            return (
              <span
                key={i}
                className={`s09-wruler ${isCenter ? 'is-center' : isMajor ? 'is-major' : ''}`}
                style={{ '--i': i } as CSSProperties}
              />
            )
          })}
        </div>
        <span className="s09-foot">{weather.day}</span>
      </article>

      {/* 9. Today's Matrix 2.0 (frosted glass overlapping Color, Main Panel & Balance) */}
      <article
        className="s09-card s09-matrix"
        style={{ '--n': 5 } as CSSProperties}
        onClick={() => setMatrixVal((v) => (v >= 2.6 ? 1.6 : Number((v + 0.2).toFixed(1))))}
      >
        <div className="s09-matrix-top">
          <div className="s09-head">
            <h3>Today’s</h3>
            <p>Matrix</p>
          </div>
          <span className="s09-matrix-dots" aria-hidden="true">
            <i className="is-lit" />
            <i />
            <i />
          </span>
        </div>

        <div className="s09-matrix-mid">
          <span className="s09-matrix-bound">+3</span>
          <DotText text={matrixVal.toFixed(1)} dotR={1.95} step={4.6} gap={4.6} />
          <span className="s09-matrix-bound">-3</span>
        </div>

        <div className="s09-matrix-ruler" aria-hidden="true">
          {Array.from({ length: 31 }, (_, i) => {
            const isCenter = i === 15
            const isMajor = i % 5 === 0
            return (
              <span
                key={i}
                className={`s09-xruler ${isCenter ? 'is-center' : isMajor ? 'is-major' : ''}`}
              />
            )
          })}
        </div>

        <span className="s09-foot s09-matrix-foot">All Day lite</span>
      </article>

      {/* 10. 2x2 App Icon Dock */}
      <div className="s09-card s09-dock" style={{ '--n': 3 } as CSSProperties}>
        {/* Mint Alarm Clock */}
        <button type="button" className="s09-app s09-app--alarm" aria-label="Alarm">
          <svg viewBox="0 0 40 40" width="38" height="38" aria-hidden="true">
            <path d="M9 12.5 13 8.5M31 12.5 27 8.5" stroke="#080808" strokeWidth="3.6" strokeLinecap="round" />
            <circle cx="20" cy="21" r="11.5" fill="#080808" />
            <path d="M13 31 10.5 34M27 31 29.5 34" stroke="#080808" strokeWidth="2.6" strokeLinecap="round" />
            <path d="M20 14.5 V21 H14.5" stroke="#aef3a8" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" fill="none" />
          </svg>
        </button>

        {/* Gold ChatGPT Swirl */}
        <button type="button" className="s09-app s09-app--gpt" aria-label="ChatGPT">
          <svg className="s09-gpt-svg" viewBox="0 0 40 40" width="34" height="34" fill="none" stroke="#ffffff" strokeWidth="1.9" aria-hidden="true">
            <g transform="translate(20,20)">
              {[0, 60, 120, 180, 240, 300].map((deg) => (
                <path
                  key={deg}
                  transform={`rotate(${deg})`}
                  d="M -3 -4 L -3 -11 C -3 -14.5 2 -16 5.5 -14 C 9 -12 9.5 -7 6.5 -4.5 L 2 -2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              ))}
            </g>
          </svg>
        </button>

        {/* Fiery Perplexity Starburst */}
        <button type="button" className="s09-app s09-app--perplexity" aria-label="Search AI">
          <svg viewBox="0 0 40 40" width="34" height="34" fill="none" stroke="#ffffff" strokeWidth="1.8" strokeLinejoin="round" aria-hidden="true">
            <line x1="20" y1="7" x2="20" y2="33" />
            <path d="M12 10 L20 18 L28 10 V18 H12 Z" />
            <path d="M9 18 H31 V26 H25 L20 21 L15 26 H9 Z" />
            <path d="M12 22 L20 18 L28 22 V32 L20 25 L12 32 Z" />
          </svg>
        </button>

        {/* Dark Rainbow-Glow White Dot */}
        <button type="button" className="s09-app s09-app--dot" aria-label="Focus Orb">
          <span className="s09-app-orb" />
        </button>
      </div>

      {/* 11. Light Variability 45 (left floating dark glass card) */}
      <article className="s09-card s09-light-var" style={{ '--n': 6 } as CSSProperties}>
        <div className="s09-light-sheen" aria-hidden="true" />
        <div className="s09-head">
          <h3>Light Variability</h3>
        </div>
        <div className="s09-lv-dial">
          <svg viewBox="0 0 144 144" width="144" height="144" aria-hidden="true">
            {Array.from({ length: 64 }, (_, i) => {
              const deg = (i / 64) * 360 - 90
              const rad = (deg * Math.PI) / 180
              const isPeak = i >= 5 && i <= 11
              const isNear = i >= 1 && i <= 16
              const rOuter = 61
              const rInner = isPeak ? 42 + Math.abs(i - 8) * 3.5 : isNear ? 53 : 56
              const x1 = 72 + Math.cos(rad) * rInner
              const y1 = 72 + Math.sin(rad) * rInner
              const x2 = 72 + Math.cos(rad) * rOuter
              const y2 = 72 + Math.sin(rad) * rOuter
              return (
                <line
                  key={i}
                  x1={x1.toFixed(1)}
                  y1={y1.toFixed(1)}
                  x2={x2.toFixed(1)}
                  y2={y2.toFixed(1)}
                  stroke={isPeak ? '#f5f2b8' : isNear ? 'rgba(255,255,255,0.65)' : 'rgba(255,255,255,0.16)'}
                  strokeWidth={isPeak ? 1.5 : 1}
                  className={isNear ? 's09-lv-tick-lit' : ''}
                  style={{ '--i': i } as CSSProperties}
                />
              )
            })}
          </svg>
          <div className="s09-lv-num">
            <DotText text="45" dotR={2.05} step={4.9} gap={5} />
          </div>
        </div>
        <span className="s09-foot s09-lv-foot">Norma</span>
      </article>

      {/* 12. Natural vs Artificial (Purple/Blue, bottom-left, behind Olive) */}
      <article className="s09-card s09-nat-purple" style={{ '--n': 8 } as CSSProperties}>
        <div className="s09-head">
          <h3>
            Natural <span className="s09-vs">vs</span>
          </h3>
          <h3>Artificial</h3>
        </div>
        <div className="s09-natp-num">
          <DotText text={String(purplePct)} dotR={1.95} step={4.6} gap={4.6} />
          <span className="s09-natp-pct">
            <DotText text="%" dotR={1.05} step={2.6} gap={2} color="rgba(255,255,255,0.68)" />
          </span>
        </div>
        <div
          className="s09-slider"
          onClick={(e) => handleSliderClick(e, setPurplePct)}
          role="slider"
          aria-label="Natural vs Artificial purple"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={purplePct}
          tabIndex={0}
        >
          <div className="s09-slider-track" />
          <div className="s09-slider-fill" style={{ left: `${purplePct}%`, width: `${100 - purplePct}%` }} />
          <span className="s09-slider-tri" style={{ left: `${purplePct}%` }} />
        </div>
        <div className="s09-nat-labels">
          <span className="is-dim">Natural</span>
          <span>Artificial</span>
        </div>
        <span className="s09-foot">Vitamin D</span>
      </article>

      {/* 13. Natural vs Artificial (Olive/Lime, overlapping Purple & Portrait) */}
      <article className="s09-card s09-nat-olive" style={{ '--n': 9 } as CSSProperties}>
        <div className="s09-head">
          <h3>
            Natural <span className="s09-vs">vs</span>
          </h3>
          <h3>Artificial</h3>
        </div>
        <div className="s09-nato-num">
          <span>{olivePct}</span>
          <sup>%</sup>
        </div>
        <div
          className="s09-slider s09-slider--olive"
          onClick={(e) => handleSliderClick(e, setOlivePct)}
          role="slider"
          aria-label="Natural vs Artificial olive"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={olivePct}
          tabIndex={0}
        >
          <div className="s09-slider-track" />
          <div className="s09-slider-fill" style={{ left: `${olivePct}%`, width: `${100 - olivePct}%` }} />
          <span className="s09-slider-tri" style={{ left: `${olivePct}%` }} />
        </div>
        <div className="s09-nat-labels">
          <span className="is-dim">Natural</span>
          <span>Artificial</span>
        </div>
        <span className="s09-foot">Vitamin D</span>
      </article>

      {/* 14. Big Lime Alarm-Play App Icon */}
      <button
        type="button"
        className={`s09-card s09-alarm-big ${alarmPlaying ? 'is-playing' : ''}`}
        style={{ '--n': 10 } as CSSProperties}
        onClick={() => setAlarmPlaying((v) => !v)}
        aria-label={alarmPlaying ? 'Pause alarm' : 'Play alarm'}
      >
        <svg viewBox="0 0 120 120" width="124" height="124" aria-hidden="true">
          <line x1="33" y1="31" x2="46" y2="23" stroke="#080808" strokeWidth="7.5" strokeLinecap="round" />
          <line x1="87" y1="31" x2="74" y2="23" stroke="#080808" strokeWidth="7.5" strokeLinecap="round" />
          <circle cx="60" cy="67" r="34" fill="#080808" />
          {alarmPlaying ? (
            <path d="M53 53.5 C53 51 55.6 49.6 57.7 50.9 L74.2 64.4 C76.1 65.8 76.1 68.5 74.2 69.9 L57.7 83.1 C55.6 84.4 53 83 53 80.5 Z" fill="#d9ee60" />
          ) : (
            <g fill="#d9ee60">
              <rect x="49" y="54" width="7.5" height="26" rx="3" />
              <rect x="63.5" y="54" width="7.5" height="26" rx="3" />
            </g>
          )}
        </svg>
      </button>
    </div>
  )
}
