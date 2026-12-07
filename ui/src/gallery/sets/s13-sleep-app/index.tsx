import { useState, type CSSProperties } from 'react'
import type { GallerySetMeta, GallerySetProps } from '../../types'
import './style.css'

export const meta: GallerySetMeta = {
  id: 's13',
  title: '睡眠监测手机卡片 Good Evening',
  source: '偷懒UI研究所',
  ref: '/gallery/refs/s13.jpg',
  width: 1080,
  height: 1424,
  backdrop: '#e7e7e7',
  motion: [
    '入场：手机主卡片柔和上浮淡入，内部顶栏、睡眠环、阶段行、时间轴、提示卡与底栏依次交错显现。',
    '星月与极光背景：右上角弯月缓慢漂浮，星芒交替微闪，卡片背景薰衣草紫晕轻柔呼吸。',
    '睡眠总览环与阶段交互：进度弧入场平滑描边展开；点击右侧 Deep / Light / REM 阶段可切换查看对应占比与弧长，再次点击恢复总睡眠。',
    '睡眠时间轴波形：曲线入场逐段绘制并微幅呼吸起伏，悬停提示光晕增强。',
    '提示卡与底部导航：底部四项标签支持点击切换高亮与圆点指示，提示卡右箭头与玻璃面板具备悬停微浮与按压反馈。',
  ],
}

type StageKey = 'deep' | 'light' | 'rem'
type TabKey = 'sleep' | 'sounds' | 'meditation' | 'stories'

type StageInfo = {
  key: StageKey
  label: string
  duration: string
  percent: string
  ratio: number
  quality: string
}

const STAGES: StageInfo[] = [
  { key: 'deep', label: 'Deep Sleep', duration: '2h 18m', percent: '30%', ratio: 0.3, quality: 'Restorative' },
  { key: 'light', label: 'Light Sleep', duration: '4h 56m', percent: '64%', ratio: 0.64, quality: 'Balanced' },
  { key: 'rem', label: 'REM Sleep', duration: '0h 28m', percent: '6%', ratio: 0.06, quality: 'Dreaming' },
]

const TABS: { key: TabKey; label: string }[] = [
  { key: 'sleep', label: 'Sleep' },
  { key: 'sounds', label: 'Sounds' },
  { key: 'meditation', label: 'Meditation' },
  { key: 'stories', label: 'Stories' },
]

const RING_R = 89
const RING_C = 2 * Math.PI * RING_R
const DEFAULT_ARC_RATIO = 240 / 360

const WAVE_LINE =
  'M 25 99 ' +
  'C 36 99, 43 96, 51 87 ' +
  'C 58 79, 63 74, 71 74 ' +
  'C 79 74, 86 80, 94 89 ' +
  'C 101 96, 106 99, 111 99 ' +
  'C 118 99, 125 92, 132 88 ' +
  'C 138 85, 143 86, 149 93 ' +
  'C 155 100, 160 103, 165 103 ' +
  'C 172 103, 178 93, 184 84 ' +
  'C 190 76, 194 74, 200 74 ' +
  'C 207 74, 214 82, 222 87 ' +
  'C 229 91, 236 95, 242 95 ' +
  'C 249 95, 255 86, 263 78 ' +
  'C 270 72, 276 71, 283 65 ' +
  'C 289 60, 294 58, 300 58 ' +
  'C 308 58, 315 65, 323 73 ' +
  'C 330 79, 338 80, 350 85'

const WAVE_AREA = `${WAVE_LINE} L 350 124 L 25 124 Z`

function StageIcon({ kind }: { kind: StageKey }) {
  if (kind === 'deep') {
    return (
      <svg viewBox="0 0 24 24" width="21" height="21" aria-hidden="true">
        <path
          d="M3.5 17.5v-8a1 1 0 0 1 2 0v4h14a1.5 1.5 0 0 1 1.5 1.5v2.5h-2v-1.8H5.5v1.8h-2Zm4-5.5a1.8 1.8 0 1 1 0-3.6 1.8 1.8 0 0 1 0 3.6Zm3-2.6h6.4a2.2 2.2 0 0 1 2.2 2.2v1.2h-8.6V9.4Z"
          fill="#ffffff"
        />
      </svg>
    )
  }
  if (kind === 'light') {
    return (
      <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true">
        <path
          d="M15.8 15.6A6.8 6.8 0 0 1 10.6 4.4a.5.5 0 0 0-.4-.8 8 8 0 1 0 9.8 10.6.5.5 0 0 0-.7-.6 6.7 6.7 0 0 1-3.5 2Z"
          fill="#ffffff"
        />
      </svg>
    )
  }
  return (
    <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true">
      <path
        d="M12 6C7.3 6 3.5 9.1 2.2 12c1.3 2.9 5.1 6 9.8 6s8.5-3.1 9.8-6C20.5 9.1 16.7 6 12 6Zm0 9.2a3.2 3.2 0 1 1 0-6.4 3.2 3.2 0 0 1 0 6.4Z"
        fill="#ffffff"
      />
      <circle cx="12" cy="12" r="1.5" fill="rgba(165, 138, 206, 0.9)" />
    </svg>
  )
}

function TabIcon({ kind }: { kind: TabKey }) {
  if (kind === 'sleep') {
    return (
      <svg viewBox="0 0 24 24" width="21" height="21" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M18.8 14.8A7.2 7.2 0 0 1 9.4 5.4a7.6 7.6 0 1 0 9.4 9.4Z" />
        <path d="M17.2 5.2v3.6M15.4 7h3.6" strokeWidth="1.6" />
      </svg>
    )
  }
  if (kind === 'sounds') {
    return (
      <svg viewBox="0 0 24 24" width="23" height="23" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M10 17.5V7l8-2v8.5" />
        <path d="M10 10.2l8-2" />
        <circle cx="7.6" cy="17.5" r="2.4" />
        <circle cx="15.6" cy="15.5" r="2.4" />
      </svg>
    )
  }
  if (kind === 'meditation') {
    return (
      <svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" strokeWidth="1.65" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M12 5.2c2.1 2.5 3.1 5.1 3.1 7.6 0 2.1-1.3 3.8-3.1 4.4-1.8-.6-3.1-2.3-3.1-4.4 0-2.5 1-5.1 3.1-7.6Z" />
        <path d="M8.8 16.9c-2.6-.4-4.5-2.1-4.8-5.1 2.2.3 3.9 1.6 4.9 3.6" />
        <path d="M15.2 16.9c2.6-.4 4.5-2.1 4.8-5.1-2.2.3-3.9 1.6-4.9 3.6" />
        <path d="M7.5 17.6c1.5.5 3 .8 4.5.8s3-.3 4.5-.8" />
      </svg>
    )
  }
  return (
    <svg viewBox="0 0 24 24" width="23" height="23" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M12 6.5c-1.8-1.2-4.3-1.6-7-1.3v12.2c2.7-.3 5.2.2 7 1.4 1.8-1.2 4.3-1.7 7-1.4V5.2c-2.7-.3-5.2.1-7 1.3Z" />
      <path d="M12 6.5v12.3" />
      <path d="M7.4 9.5h2.3M7.4 12.5h2.3" />
    </svg>
  )
}

export default function S13SleepApp({ replay }: GallerySetProps) {
  const [selectedStage, setSelectedStage] = useState<StageKey | null>(null)
  const [activeTab, setActiveTab] = useState<TabKey>('sleep')
  const [timelineFocused, setTimelineFocused] = useState(false)
  const [tipPulse, setTipPulse] = useState(0)

  const currentStage = STAGES.find((s) => s.key === selectedStage) ?? null
  const arcRatio = currentStage ? Math.max(currentStage.ratio, 0.08) : DEFAULT_ARC_RATIO
  const arcOffset = RING_C * (1 - arcRatio)

  return (
    <div className="s13" key={replay}>
      <section className="s13-phone" aria-label="Sleep monitor card">
        <div className="s13-bg-aurora" aria-hidden="true" />

        {/* Decorative subtle stars */}
        <div className="s13-stars" aria-hidden="true">
          <span className="s13-star s13-star--1" />
          <span className="s13-star s13-star--2" />
          <span className="s13-star s13-star--3" />
          <span className="s13-star s13-star--4" />
        </div>

        {/* Header */}
        <header className="s13-header s13-reveal" style={{ '--n': 0 } as CSSProperties}>
          <div className="s13-avatar-wrap">
            <img className="s13-avatar" src="/gallery/s13/avatar.png" alt="Ashley" />
          </div>
          <div className="s13-greeting">
            <span className="s13-greeting-sub">Good Evening,</span>
            <strong className="s13-greeting-name">Ashley</strong>
          </div>
          <div className="s13-moon-wrap" aria-hidden="true">
            <svg className="s13-moon" viewBox="0 0 44 44" width="42" height="42">
              <defs>
                <linearGradient id="s13-moon-grad" x1="15%" y1="10%" x2="85%" y2="90%">
                  <stop offset="0%" stopColor="#ffffff" />
                  <stop offset="65%" stopColor="#eef0ff" />
                  <stop offset="100%" stopColor="#cfd5f7" />
                </linearGradient>
              </defs>
              <path
                d="M27.6 29.8A13.8 13.8 0 0 1 17.4 6.2a.7.7 0 0 0-.6-1.2A16.5 16.5 0 1 0 36.2 27.2a.7.7 0 0 0-1-.8 13.6 13.6 0 0 1-7.6 3.4Z"
                fill="url(#s13-moon-grad)"
              />
            </svg>
            <svg className="s13-sparkle" viewBox="0 0 14 14" width="11" height="11">
              <path d="M7 0.5 8.4 5.6 13.5 7 8.4 8.4 7 13.5 5.6 8.4 0.5 7 5.6 5.6Z" fill="#f2f4ff" />
            </svg>
          </div>
        </header>

        {/* Middle: Ring + Sleep stages */}
        <div className="s13-summary s13-reveal" style={{ '--n': 1 } as CSSProperties}>
          <button
            type="button"
            className="s13-ring-box"
            onClick={() => setSelectedStage(null)}
            aria-label="Total Sleep 7h 42m, click to reset"
          >
            <svg className="s13-ring-svg" viewBox="0 0 194 194" width="194" height="194">
              <defs>
                <linearGradient id="s13-ring-grad" x1="0%" y1="0%" x2="100%" y2="100%">
                  <stop offset="0%" stopColor="#f3eeff" />
                  <stop offset="55%" stopColor="#e5dafc" />
                  <stop offset="100%" stopColor="#dfd3fb" />
                </linearGradient>
              </defs>
              {/* Soft frosted interior disc */}
              <circle cx="97" cy="97" r="85" fill="rgba(255, 255, 255, 0.045)" />
              {/* Track */}
              <circle
                cx="97"
                cy="97"
                r={RING_R}
                fill="none"
                stroke="rgba(255, 255, 255, 0.19)"
                strokeWidth="11"
              />
              {/* Active progress arc */}
              <circle
                className="s13-ring-arc"
                cx="97"
                cy="97"
                r={RING_R}
                fill="none"
                stroke="url(#s13-ring-grad)"
                strokeWidth="11"
                strokeLinecap="round"
                strokeDasharray={RING_C}
                strokeDashoffset={arcOffset}
                transform="rotate(-90 97 97)"
                style={{ '--target-offset': `${arcOffset}` } as CSSProperties}
              />
            </svg>
            <div className="s13-ring-copy">
              <span className="s13-ring-label">{currentStage ? currentStage.label : 'Total Sleep'}</span>
              <strong className="s13-ring-value">{currentStage ? currentStage.duration : '7h 42m'}</strong>
              <span className="s13-ring-quality">
                <svg viewBox="0 0 14 14" width="12" height="12" aria-hidden="true">
                  <path
                    d="M9.4 9.7A4.6 4.6 0 0 1 6 2.1a.35.35 0 0 0-.3-.6 5.4 5.4 0 1 0 6.5 7.2.35.35 0 0 0-.5-.4 4.5 4.5 0 0 1-2.3 1.4Z"
                    fill="#ffffff"
                  />
                </svg>
                {currentStage ? `${currentStage.percent} · ${currentStage.quality}` : 'Good Quality'}
              </span>
            </div>
          </button>

          <div className="s13-stages">
            {STAGES.map((stage) => {
              const active = selectedStage === stage.key
              return (
                <button
                  key={stage.key}
                  type="button"
                  className={`s13-stage-row${active ? ' is-active' : ''}`}
                  onClick={() => setSelectedStage((prev) => (prev === stage.key ? null : stage.key))}
                >
                  <span className="s13-stage-tile">
                    <StageIcon kind={stage.key} />
                  </span>
                  <span className="s13-stage-meta">
                    <span className="s13-stage-name">{stage.label}</span>
                    <strong className="s13-stage-time">{stage.duration}</strong>
                    <span className="s13-stage-pct">{stage.percent}</span>
                  </span>
                </button>
              )
            })}
          </div>
        </div>

        {/* Sleep Timeline frosted card */}
        <article
          className={`s13-timeline s13-reveal${timelineFocused ? ' is-focused' : ''}`}
          style={{ '--n': 2 } as CSSProperties}
          onClick={() => setTimelineFocused((v) => !v)}
        >
          <div className="s13-timeline-head">
            <span className="s13-pulse-badge" aria-hidden="true">
              <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="#5b57b6" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                <path d="M3 12.5h4l2.2-5.5 3.6 10 2.3-4.5H21" />
              </svg>
            </span>
            <div className="s13-timeline-titles">
              <h3>Sleep Timeline</h3>
              <span>7h 42m</span>
            </div>
            <svg className="s13-chevron" viewBox="0 0 16 16" width="15" height="15" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M6 3.5 10.5 8 6 12.5" />
            </svg>
          </div>

          <svg className="s13-chart" viewBox="0 0 374 134" width="374" height="134" aria-hidden="true">
            <defs>
              <linearGradient id="s13-area-fill" x1="0" y1="54" x2="0" y2="124" gradientUnits="userSpaceOnUse">
                <stop offset="0%" stopColor="#e4dbff" stopOpacity="0.92" />
                <stop offset="34%" stopColor="#9c92ef" stopOpacity="0.74" />
                <stop offset="74%" stopColor="#5c63c9" stopOpacity="0.48" />
                <stop offset="100%" stopColor="#35418e" stopOpacity="0.14" />
              </linearGradient>
              <linearGradient id="s13-line-stroke" x1="0%" y1="0%" x2="100%" y2="0%">
                <stop offset="0%" stopColor="#d6cffc" />
                <stop offset="50%" stopColor="#f4f0ff" />
                <stop offset="100%" stopColor="#d8d0fc" />
              </linearGradient>
              <filter id="s13-wave-glow" x="-6%" y="-20%" width="112%" height="150%">
                <feGaussianBlur stdDeviation="2.2" result="blur" />
                <feMerge>
                  <feMergeNode in="blur" />
                  <feMergeNode in="SourceGraphic" />
                </feMerge>
              </filter>
            </defs>

            {/* Left & right dashed guide lines */}
            <line x1="25" y1="62" x2="25" y2="124" stroke="rgba(255, 255, 255, 0.34)" strokeWidth="1.2" strokeDasharray="4 4" />
            <line x1="350" y1="62" x2="350" y2="124" stroke="rgba(255, 255, 255, 0.34)" strokeWidth="1.2" strokeDasharray="4 4" />

            <g className="s13-wave-group">
              <path className="s13-wave-area" d={WAVE_AREA} fill="url(#s13-area-fill)" />
              <path
                className="s13-wave-line"
                d={WAVE_LINE}
                fill="none"
                stroke="url(#s13-line-stroke)"
                strokeWidth="2.1"
                strokeLinecap="round"
                filter="url(#s13-wave-glow)"
              />
            </g>
          </svg>

          <div className="s13-timeline-foot">
            <span className="s13-time-mark">
              <svg viewBox="0 0 14 14" width="12" height="12" aria-hidden="true">
                <path
                  d="M9.4 9.7A4.6 4.6 0 0 1 6 2.1a.35.35 0 0 0-.3-.6 5.4 5.4 0 1 0 6.5 7.2.35.35 0 0 0-.5-.4 4.5 4.5 0 0 1-2.3 1.4Z"
                  fill="#eef1ff"
                />
              </svg>
              <span>11:12 PM</span>
            </span>
            <span className="s13-time-mark">
              <span>6:54 AM</span>
              <svg viewBox="0 0 16 16" width="14" height="14" fill="none" stroke="#eef1ff" strokeWidth="1.5" strokeLinecap="round" aria-hidden="true">
                <circle cx="8" cy="8" r="2.8" fill="#eef1ff" />
                <path d="M8 1.8v1.4M8 12.8v1.4M1.8 8h1.4M12.8 8h1.4M3.6 3.6l1 1M11.4 11.4l1 1M12.4 3.6l-1 1M4.6 11.4l-1 1" />
              </svg>
            </span>
          </div>
        </article>

        {/* Sleep Better, Live Brighter frosted banner */}
        <button
          type="button"
          className={`s13-banner s13-reveal${tipPulse % 2 === 1 ? ' is-pulsed' : ''}`}
          style={{ '--n': 3 } as CSSProperties}
          onClick={() => setTipPulse((n) => n + 1)}
        >
          <span className="s13-lotus-badge" aria-hidden="true">
            <svg viewBox="0 0 28 28" width="24" height="24" fill="#ffffff">
              <path d="M14 6.5c2.2 2.8 3.2 5.4 3.2 7.8 0 2.1-1.4 3.8-3.2 4.4-1.8-.6-3.2-2.3-3.2-4.4 0-2.4 1-5 3.2-7.8Z" />
              <path d="M10.4 18.4c-3.1-.3-5.3-2.2-5.6-5.8 2.6.3 4.6 1.8 5.8 4.2-.1.5-.2 1.1-.2 1.6Z" opacity="0.92" />
              <path d="M17.6 18.4c3.1-.3 5.3-2.2 5.6-5.8-2.6.3-4.6 1.8-5.8 4.2.1.5.2 1.1.2 1.6Z" opacity="0.92" />
            </svg>
          </span>
          <span className="s13-banner-copy">
            <strong>Sleep Better, Live Brighter</strong>
            <span>Quality sleep helps your mind<br />and body recharge.</span>
          </span>
          <span className="s13-banner-arrow" aria-hidden="true">
            <svg viewBox="0 0 16 16" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M6 3.5 10.5 8 6 12.5" />
            </svg>
          </span>
        </button>

        {/* Bottom Tab Bar */}
        <nav className="s13-tabbar s13-reveal" style={{ '--n': 4 } as CSSProperties} aria-label="Primary">
          {TABS.map((tab) => {
            const isActive = activeTab === tab.key
            return (
              <button
                key={tab.key}
                type="button"
                className={`s13-tab${isActive ? ' is-active' : ''}`}
                onClick={() => setActiveTab(tab.key)}
                aria-current={isActive ? 'page' : undefined}
              >
                <span className="s13-tab-icon">
                  <TabIcon kind={tab.key} />
                </span>
                <span className="s13-tab-label">{tab.label}</span>
                <span className="s13-tab-dot" aria-hidden="true" />
              </button>
            )
          })}
        </nav>
      </section>
    </div>
  )
}
