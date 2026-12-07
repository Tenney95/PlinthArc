import { useEffect, useState, type CSSProperties } from 'react'
import type { GallerySetMeta, GallerySetProps } from '../../types'
import './style.css'

export const meta: GallerySetMeta = {
  id: 's10',
  title: '暖调运动健康卡片组',
  source: 'JIAHUI DESIGN · 暖米运动 UI',
  ref: '/gallery/refs/s10.jpg',
  width: 1080,
  height: 1421,
  backdrop: '#aca499',
  motion: [
    '入场：六张卡片按网格顺序错峰上浮淡入（stagger 75ms，柔和缓出）。',
    '人物激励卡：人像缓慢微幅呼吸缩放，悬停时卡片微抬并掠过暖色光泽，右下徽标轻弹。',
    'Daily Activity：支持点击切换 17–23 日期，三条进度胶囊平滑过渡进度填充与数值，行内箭头悬停微移。',
    '120 BPM 心率卡：红心按 120 BPM 节奏双搏跳动，外圈金色放射刻度随脉搏波动呼吸。',
    'Tracking Now 计时卡：秒表实时递增跳动，支持点击橙色暂停/继续按钮与左侧停止重置按钮。',
    'Distance 距离卡：点击 Running 胶囊可切换 Running / Cycling / Walking 运动模式，右侧圆钮箭头微移。',
    'Weight Loss 曲线卡：入场时平滑曲线自左向右描绘，Apr 橙色光环脉动，点击或悬停月份可移动提示气泡。',
  ],
}

type DayData = {
  date: number
  label: string
  steps: number
  stepsGoal: number
  calories: number
  caloriesGoal: number
  water: string
  waterGoal: number
  waterPct: number
}

const WEEK_DAYS: DayData[] = [
  { date: 17, label: 'Mon', steps: 22000, stepsGoal: 22000, calories: 1420, caloriesGoal: 1680, water: '2,2', waterGoal: 3, waterPct: 73 },
  { date: 18, label: 'Tue', steps: 18450, stepsGoal: 22000, calories: 1560, caloriesGoal: 1680, water: '2,6', waterGoal: 3, waterPct: 87 },
  { date: 19, label: 'Wed', steps: 22000, stepsGoal: 22000, calories: 1680, caloriesGoal: 1680, water: '3,0', waterGoal: 3, waterPct: 100 },
  { date: 20, label: 'Thu', steps: 15200, stepsGoal: 22000, calories: 1210, caloriesGoal: 1680, water: '2,0', waterGoal: 3, waterPct: 67 },
  { date: 21, label: 'Fri', steps: 20100, stepsGoal: 22000, calories: 1490, caloriesGoal: 1680, water: '2,5', waterGoal: 3, waterPct: 83 },
  { date: 22, label: 'Sat', steps: 22000, stepsGoal: 22000, calories: 1640, caloriesGoal: 1680, water: '2,8', waterGoal: 3, waterPct: 93 },
  { date: 23, label: 'Sun', steps: 13800, stepsGoal: 22000, calories: 1120, caloriesGoal: 1680, water: '1,9', waterGoal: 3, waterPct: 63 },
]

type ActivityMode = {
  name: string
  distance: string
}

const ACTIVITY_MODES: ActivityMode[] = [
  { name: 'Running', distance: '3.37' },
  { name: 'Cycling', distance: '12.40' },
  { name: 'Walking', distance: '5.12' },
]

type MonthPoint = {
  short: string
  full: string
  weight: number
  x: number
  y: number
}

const WEIGHT_POINTS: MonthPoint[] = [
  { short: 'Jan', full: 'January', weight: 78, x: 97, y: 233 },
  { short: 'Feb', full: 'February', weight: 97, x: 180, y: 185 },
  { short: 'Mar', full: 'March', weight: 69, x: 264, y: 253 },
  { short: 'Apr', full: 'April', weight: 75, x: 348, y: 244.5 },
  { short: 'May', full: 'May', weight: 77, x: 432, y: 234 },
  { short: 'Jun', full: 'June', weight: 66, x: 518, y: 264 },
]

/* Smooth SVG path traced from the reference curve (viewBox 0 0 572 409). */
const WEIGHT_CURVE_PATH =
  'M 72 236 C 82 238, 90 236, 97 233 ' +
  'C 118 220, 142 183, 168 183 ' +
  'C 192 183, 206 196, 218 222 ' +
  'C 228 246, 236 268, 248 268 ' +
  'C 262 268, 274 233, 298 233 ' +
  'C 316 233, 326 248, 340 248 ' +
  'C 350 248, 368 222, 400 222 ' +
  'C 426 222, 440 242, 456 268 ' +
  'C 468 286, 478 288, 488 286 ' +
  'C 500 282, 508 270, 518 264 ' +
  'C 524 261, 530 260, 536 260'

/* 76 radial ticks matching the organic waveform modulation in the reference. */
const BPM_TICKS = Array.from({ length: 76 }, (_, i) => {
  const angle = (i / 76) * Math.PI * 2 - Math.PI / 2
  const wave =
    0.5 +
    0.26 * Math.sin(angle * 4 + 0.6) +
    0.16 * Math.cos(angle * 7 - 0.9) +
    0.12 * Math.sin(angle * 11 + 1.4)
  const rInner = 64.5
  const len = 8.5 + wave * 7.8
  const rOuter = rInner + len
  const cx = 128
  const cy = 99
  return {
    x1: cx + Math.cos(angle) * rInner,
    y1: cy + Math.sin(angle) * rInner,
    x2: cx + Math.cos(angle) * rOuter,
    y2: cy + Math.sin(angle) * rOuter,
    delay: (i * 0.032).toFixed(2),
  }
})

function formatTimer(totalSeconds: number) {
  const hrs = Math.floor(totalSeconds / 3600)
  const mins = Math.floor((totalSeconds % 3600) / 60)
  const secs = totalSeconds % 60
  return [hrs, mins, secs].map((v) => String(v).padStart(2, '0')).join(':')
}

function ArrowUpRight({ size = 12, strokeWidth = 2.1 }: { size?: number; strokeWidth?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 16 16" fill="none" aria-hidden="true">
      <path
        d="M4.5 11.5L11.5 4.5M11.5 4.5H6M11.5 4.5V10"
        stroke="currentColor"
        strokeWidth={strokeWidth}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  )
}

export default function S10WarmActivity(_: GallerySetProps) {
  const [selectedDayIdx, setSelectedDayIdx] = useState(0)
  const [modeIdx, setModeIdx] = useState(0)
  const [seconds, setSeconds] = useState(18 * 60 + 16)
  const [tracking, setTracking] = useState(true)
  const [activeMonthIdx, setActiveMonthIdx] = useState(3) // Apr
  const [bpmBoost, setBpmBoost] = useState(false)

  useEffect(() => {
    if (!tracking) return
    const id = window.setInterval(() => {
      setSeconds((prev) => prev + 1)
    }, 1000)
    return () => window.clearInterval(id)
  }, [tracking])

  const day = WEEK_DAYS[selectedDayIdx]
  const stepsPct = Math.round((day.steps / day.stepsGoal) * 100)
  const calPct = Math.round((day.calories / day.caloriesGoal) * 100)
  const mode = ACTIVITY_MODES[modeIdx]
  const activePoint = WEIGHT_POINTS[activeMonthIdx]
  const tooltipOnRight = activePoint.x < 190

  const handleStop = () => {
    if (seconds === 0 && !tracking) {
      setSeconds(18 * 60 + 16)
      setTracking(true)
    } else {
      setTracking(false)
      setSeconds(0)
    }
  }

  return (
    <div className="s10">
      {/* Card 1: Portrait Motivation Card */}
      <article className="s10-card s10-portrait" style={{ '--n': 0 } as CSSProperties}>
        <img className="s10-portrait-img" src="/gallery/s10/portrait.jpg" alt="" draggable={false} />
        <div className="s10-portrait-sheen" aria-hidden="true" />
        <div className="s10-portrait-copy">
          <span>UNLOCK YOUR</span>
          <span>POTENTIAL</span>
        </div>
        <div className="s10-portrait-badge" aria-label="Brand mark">
          <svg width="24" height="24" viewBox="0 0 24 24" fill="none" aria-hidden="true">
            <path d="M5.5 5H19.5L17.6 8.3H9.5L8.2 10.6H16.2L14.3 13.8H7.2L5.5 11.4L5.5 5Z" fill="#2d2521" />
            <path d="M9.6 13.6L6.6 18.8L9.6 20.5L12.6 15.3L9.6 13.6Z" fill="#2d2521" />
          </svg>
        </div>
      </article>

      {/* Card 2: Daily Activity */}
      <article className="s10-card s10-activity" style={{ '--n': 1 } as CSSProperties}>
        <header className="s10-activity-head">
          <h2>DAILY ACTIVITY</h2>
          <div className="s10-dots-menu" aria-hidden="true">
            <span />
            <span />
            <span />
          </div>
        </header>

        <div className="s10-week" role="tablist" aria-label="Week days">
          {WEEK_DAYS.map((item, idx) => {
            const active = idx === selectedDayIdx
            return (
              <button
                key={item.date}
                type="button"
                role="tab"
                aria-selected={active}
                className={`s10-day${active ? ' is-active' : ''}`}
                onClick={() => setSelectedDayIdx(idx)}
              >
                <span className="s10-day-num">{item.date}</span>
                <span className="s10-day-label">{item.label}</span>
              </button>
            )
          })}
        </div>

        <div className="s10-metrics">
          <div className="s10-metric-row">
            <div className="s10-metric-fill" style={{ width: `${stepsPct}%` }} />
            <span className="s10-metric-icon s10-metric-icon--orange">
              <ArrowUpRight size={11} strokeWidth={2.4} />
            </span>
            <div className="s10-metric-info">
              <span className="s10-metric-name">Steps</span>
              <span className="s10-metric-val">
                <strong>{day.steps}</strong> / {day.stepsGoal}
              </span>
            </div>
            <span className="s10-metric-status">{stepsPct >= 100 ? 'Completed' : 'In Progress'}</span>
            <span className="s10-metric-pct">{stepsPct}%</span>
          </div>

          <div className="s10-metric-row">
            <div className="s10-metric-fill" style={{ width: `${calPct}%` }} />
            <span className="s10-metric-icon s10-metric-icon--brown">
              <ArrowUpRight size={11} strokeWidth={2.4} />
            </span>
            <div className="s10-metric-info">
              <span className="s10-metric-name">Calories</span>
              <span className="s10-metric-val">
                <strong>{day.calories}</strong> / {day.caloriesGoal} Cal
              </span>
            </div>
            <span className="s10-metric-status">{calPct >= 100 ? 'Completed' : 'In Progress'}</span>
            <span className="s10-metric-pct">{calPct}%</span>
          </div>

          <div className="s10-metric-row">
            <div className="s10-metric-fill" style={{ width: `${day.waterPct}%` }} />
            <span className="s10-metric-icon s10-metric-icon--dark">
              <ArrowUpRight size={11} strokeWidth={2.4} />
            </span>
            <div className="s10-metric-info">
              <span className="s10-metric-name">Water</span>
              <span className="s10-metric-val">
                <strong>{day.water}</strong> / {day.waterGoal} L
              </span>
            </div>
            <span className="s10-metric-status">{day.waterPct >= 100 ? 'Completed' : 'In Progress'}</span>
            <span className="s10-metric-pct">{day.waterPct}%</span>
          </div>
        </div>
      </article>

      {/* Card 3: 120 BPM Heart Rate */}
      <article
        className={`s10-card s10-bpm${bpmBoost ? ' is-boosted' : ''}`}
        style={{ '--n': 2 } as CSSProperties}
        onClick={() => setBpmBoost((b) => !b)}
        title="Click to toggle cardio pace"
      >
        <svg className="s10-bpm-svg" viewBox="0 0 258 200" width="258" height="200" aria-hidden="true">
          <circle cx="128" cy="99" r="57.5" fill="none" stroke="#e5ddd3" strokeWidth="1.2" />
          <g className="s10-bpm-ticks">
            {BPM_TICKS.map((t, idx) => (
              <line
                key={idx}
                x1={t.x1.toFixed(2)}
                y1={t.y1.toFixed(2)}
                x2={t.x2.toFixed(2)}
                y2={t.y2.toFixed(2)}
                stroke="#cfa655"
                strokeWidth="1.9"
                strokeLinecap="round"
                style={{ '--d': `${t.delay}s` } as CSSProperties}
              />
            ))}
          </g>
        </svg>
        <div className="s10-bpm-center">
          <svg className="s10-heart" width="16" height="14" viewBox="0 0 24 22" fill="#d9333a" aria-hidden="true">
            <path d="M12 20.6C12 20.6 2 14.2 2 6.8C2 3.5 4.6 1 7.8 1C9.7 1 11.4 2 12 3.4C12.6 2 14.3 1 16.2 1C19.4 1 22 3.5 22 6.8C22 14.2 12 20.6 12 20.6Z" />
          </svg>
          <div className="s10-bpm-num">{bpmBoost ? 136 : 120}</div>
          <div className="s10-bpm-unit">BPM</div>
        </div>
      </article>

      {/* Card 4: Distance */}
      <article className="s10-card s10-distance" style={{ '--n': 3 } as CSSProperties}>
        <div className="s10-distance-top">
          <div>
            <div className="s10-distance-label">DISTANCE</div>
            <div className="s10-distance-val">
              <strong>{mode.distance}</strong>
              <span>km</span>
            </div>
          </div>
          <div className="s10-avatars">
            <img className="s10-avatar" src="/gallery/s10/avatar1.png" alt="" draggable={false} />
            <img className="s10-avatar s10-avatar--second" src="/gallery/s10/avatar2.png" alt="" draggable={false} />
          </div>
        </div>

        <div className="s10-distance-actions">
          <button
            type="button"
            className="s10-run-pill"
            onClick={() => setModeIdx((m) => (m + 1) % ACTIVITY_MODES.length)}
          >
            <span className="s10-shoe-circle" aria-hidden="true">
              <svg width="16" height="14" viewBox="0 0 24 20" fill="none">
                <path
                  d="M3.5 11.5L7.5 6.2C8.3 5.2 9.4 5.5 10.1 6.5C11.1 7.9 12.8 8.8 14.8 9.2L19.6 10.4C21 10.8 21.8 12.1 21.3 13.5L20.8 14.6C20.4 15.5 19.5 16 18.5 16H4.8C3.2 16 2.2 14.2 3.1 12.6L3.5 11.5Z"
                  fill="#f7f0ea"
                />
                <path d="M5.5 13.8H19" stroke="#3b322f" strokeWidth="1.2" strokeLinecap="round" />
              </svg>
            </span>
            <span className="s10-run-text">{mode.name}</span>
          </button>
          <button
            type="button"
            className="s10-arrow-circle"
            aria-label="Open activity details"
            onClick={() => setModeIdx((m) => (m + 1) % ACTIVITY_MODES.length)}
          >
            <ArrowUpRight size={15} strokeWidth={2.2} />
          </button>
        </div>
      </article>

      {/* Card 5: Tracking Now */}
      <article className="s10-card s10-tracking" style={{ '--n': 4 } as CSSProperties}>
        <div className="s10-tracking-head">
          <div className="s10-tracking-sub">
            Tracking
            <br />
            Now
          </div>
          <div className="s10-tracking-time">{formatTimer(seconds)}</div>
        </div>

        <div className="s10-tracking-divider" />

        <ul className="s10-history">
          <li>
            <span>5d ago</span>
            <span>10.37km</span>
          </li>
          <li>
            <span>9d ago</span>
            <span>8.21km</span>
          </li>
          <li>
            <span>14d ago</span>
            <span>9.54km</span>
          </li>
        </ul>

        <div className="s10-tracking-controls">
          <button
            type="button"
            className="s10-btn-stop"
            onClick={handleStop}
            aria-label={seconds === 0 ? 'Reset timer' : 'Stop tracking'}
          >
            <span className="s10-stop-sq" />
          </button>
          <button
            type="button"
            className={`s10-btn-pause${tracking ? '' : ' is-paused'}`}
            onClick={() => setTracking((t) => !t)}
            aria-label={tracking ? 'Pause tracking' : 'Resume tracking'}
          >
            {tracking ? (
              <span className="s10-pause-bars" aria-hidden="true">
                <i />
                <i />
              </span>
            ) : (
              <svg width="10" height="10" viewBox="0 0 12 12" fill="#322a25" aria-hidden="true">
                <path d="M2.5 1.5L10.5 6L2.5 10.5V1.5Z" />
              </svg>
            )}
          </button>
        </div>
      </article>

      {/* Card 6: Weight Loss Goal */}
      <article className="s10-card s10-weight" style={{ '--n': 5 } as CSSProperties}>
        <div className="s10-weight-bg" aria-hidden="true" />
        <header className="s10-weight-head">
          <div className="s10-scale-badge" aria-hidden="true">
            <svg width="24" height="24" viewBox="0 0 24 24" fill="none">
              <rect x="3.5" y="3.5" width="17" height="17" rx="4.2" fill="#2a2220" />
              <path d="M8.5 11.2C8.5 9.2 10.1 7.6 12 7.6C13.9 7.6 15.5 9.2 15.5 11.2H8.5Z" fill="#f7f0ea" />
              <path d="M12 11.2L13.4 8.7" stroke="#2a2220" strokeWidth="1.4" strokeLinecap="round" />
            </svg>
          </div>
          <div className="s10-weight-titles">
            <span className="s10-weight-eyebrow">WEIGHT LOSS</span>
            <h2>70 KG GOAL</h2>
          </div>
          <div className="s10-dots-menu s10-dots-menu--dark" aria-hidden="true">
            <span />
            <span />
            <span />
          </div>
        </header>

        <svg className="s10-chart-svg" viewBox="0 0 572 409" width="572" height="409" aria-label="Weight loss chart">
          <defs>
            <linearGradient id="s10-curve-grad" x1="72" y1="0" x2="536" y2="0" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#f5ede4" stopOpacity="0.18" />
              <stop offset="7%" stopColor="#f5ede4" stopOpacity="0.92" />
              <stop offset="94%" stopColor="#f5ede4" stopOpacity="0.92" />
              <stop offset="100%" stopColor="#f5ede4" stopOpacity="0.18" />
            </linearGradient>
            <linearGradient id="s10-vline-grad" x1="0" y1="142" x2="0" y2="322" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#f5ede4" stopOpacity="0" />
              <stop offset="28%" stopColor="#f5ede4" stopOpacity="0.52" />
              <stop offset="68%" stopColor="#f5ede4" stopOpacity="0.52" />
              <stop offset="100%" stopColor="#f5ede4" stopOpacity="0" />
            </linearGradient>
          </defs>

          {/* Horizontal grid lines */}
          {[123.5, 175.5, 227.5, 279.5, 331].map((y, idx) => (
            <g key={y}>
              <line x1="74" y1={y} x2="536" y2={y} stroke="rgba(255, 248, 240, 0.065)" strokeWidth="1" />
              <text x="58" y={y + 4} textAnchor="end" className="s10-chart-ylabel">
                {120 - idx * 20}
              </text>
            </g>
          ))}

          {/* Active vertical guide line */}
          <line
            x1={activePoint.x}
            y1="142"
            x2={activePoint.x}
            y2="322"
            stroke="url(#s10-vline-grad)"
            strokeWidth="1.2"
            className="s10-chart-vline"
          />

          {/* Smooth weight curve */}
          <path
            d={WEIGHT_CURVE_PATH}
            fill="none"
            stroke="url(#s10-curve-grad)"
            strokeWidth="2.1"
            strokeLinecap="round"
            className="s10-chart-path"
          />

          {/* End open nodes (Jan & Jun) */}
          <circle cx="97" cy="233" r="5.5" fill="#2f2724" stroke="#f5ede4" strokeWidth="2.2" />
          <circle cx="518" cy="264" r="5.5" fill="#2f2724" stroke="#f5ede4" strokeWidth="2.2" />

          {/* Active orange marker with ambient pulse */}
          <g className="s10-chart-active-node" style={{ transform: `translate(${activePoint.x}px, ${activePoint.y}px)` }}>
            <circle cx="0" cy="0" r="11" fill="rgba(233, 149, 44, 0.24)" className="s10-chart-pulse" />
            <circle cx="0" cy="0" r="6.2" fill="#3a2c22" stroke="#e9952c" strokeWidth="3.2" />
          </g>

          {/* Interactive hover targets per month */}
          {WEIGHT_POINTS.map((pt, idx) => (
            <g
              key={pt.short}
              className="s10-chart-hit"
              onClick={() => setActiveMonthIdx(idx)}
              onMouseEnter={() => setActiveMonthIdx(idx)}
            >
              <rect x={pt.x - 36} y="140" width="72" height="240" fill="transparent" />
              <text
                x={pt.x}
                y="371"
                textAnchor="middle"
                className={`s10-chart-xlabel${idx === activeMonthIdx ? ' is-active' : ''}`}
              >
                {pt.short}
              </text>
            </g>
          ))}
        </svg>

        {/* Floating Tooltip */}
        <div
          className={`s10-tooltip${tooltipOnRight ? ' is-right' : ''}`}
          style={{
            left: tooltipOnRight ? `${activePoint.x + 16}px` : `${activePoint.x - 103}px`,
            top: `${Math.max(110, Math.min(235, activePoint.y - 80))}px`,
          }}
        >
          <span>{activePoint.full}, </span>
          <strong>{activePoint.weight}</strong>
          <span> kg</span>
        </div>
      </article>
    </div>
  )
}
