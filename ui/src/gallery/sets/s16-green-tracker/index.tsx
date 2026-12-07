import { useEffect, useState, type CSSProperties } from 'react'
import { Calendar, ChevronDown, LayoutGrid, Pause, Play, Plus, Square } from 'lucide-react'
import type { GallerySetMeta, GallerySetProps } from '../../types'
import './style.css'

export const meta: GallerySetMeta = {
  id: 's16',
  title: '清新绿时间追踪仪表盘 Time Tracker',
  source: '灯野鹿 / 简约清爽卡片',
  ref: '/gallery/refs/s16.jpg',
  width: 1080,
  height: 1440,
  backdrop: '#e5e8dd',
  motion: [
    '入场：五张卡片按从上到下、从左到右错落上浮淡入（stagger 80ms）。',
    'TIME TRACKER：柔焦绿叶光斑背景缓慢呼吸漂移；计时圆环进度条入场描绘并随计时器运行推进，冒号轻闪烁，点击暂停/继续、停止重置、+15m 按钮与日期范围胶囊均可实时交互。',
    'PROJECTS TIME：甘特图胶囊条自左向右依次伸展入场，悬停泛起柔光；点击顶部项目筛选或底部图例可高亮对应项目。',
    'FUTURE ANNIVERSARY：头像与日期徽章入场轻弹，悬停头像微微放大并浮现柔光。',
    'Project time 68h：三段式进度条按 65% / 12% / 8% 依次向右展开。',
    'TODAY\'S MEETINGS：两行会议依次淡入，Privacy 开关支持点击弹性切换并同步轨道与滑块配色，+ Add new meet 支持微反馈。',
  ],
}

type ProjectKey = 'all' | 'norsic' | 'techrise' | 'swifthive'

const PERIOD_OPTIONS = [
  { label: 'Today', total: '56h' },
  { label: 'Week', total: '56h' },
  { label: 'Month', total: '218h' },
] as const

const PROJECT_CYCLE: { key: ProjectKey; label: string }[] = [
  { key: 'all', label: 'All Projects' },
  { key: 'norsic', label: 'Norsic project' },
  { key: 'techrise', label: 'TechRise project' },
  { key: 'swifthive', label: 'SwiftHive project' },
]

const RING_R = 102
const RING_CIRC = 2 * Math.PI * RING_R
const TICK_COUNT = 24

function formatMinutes(totalMins: number) {
  const clamped = Math.max(0, totalMins)
  const h = Math.floor(clamped / 60)
  const m = clamped % 60
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`
}

export default function S16GreenTracker({ replay }: GallerySetProps) {
  // Time tracker interactive state (initial 07:16 = 436 mins, 75% of ring)
  const [minutes, setMinutes] = useState(436)
  const [running, setRunning] = useState(true)
  const [periodIdx, setPeriodIdx] = useState(0)
  const [pulseAdd, setPulseAdd] = useState(false)

  // Projects filter state
  const [activeProject, setActiveProject] = useState<ProjectKey>('all')

  // Meetings privacy toggles
  const [privacy, setPrivacy] = useState<[boolean, boolean]>([true, false])
  const [addedHint, setAddedHint] = useState(false)

  // Gentle ticking every 60s (1-minute cadence for HH:MM HOURS readout)
  useEffect(() => {
    if (!running) return
    const id = window.setInterval(() => {
      setMinutes((m) => (m >= 580 ? 436 : m + 1))
    }, 60000)
    return () => window.clearInterval(id)
  }, [running])

  const progress = Math.min(0.95, Math.max(0.05, (minutes / 436) * 0.75))
  const dashOffset = RING_CIRC * (1 - progress)
  const knobAngleRad = (-90 + progress * 360) * (Math.PI / 180)
  const knobX = 115 + RING_R * Math.cos(knobAngleRad)
  const knobY = 115 + RING_R * Math.sin(knobAngleRad)

  const currentPeriod = PERIOD_OPTIONS[periodIdx]
  const currentProjectObj = PROJECT_CYCLE.find((p) => p.key === activeProject) ?? PROJECT_CYCLE[0]

  const handleAddTime = () => {
    setMinutes((m) => Math.min(580, m + 15))
    setPulseAdd(true)
    window.setTimeout(() => setPulseAdd(false), 450)
  }

  const handleCycleProject = () => {
    const idx = PROJECT_CYCLE.findIndex((p) => p.key === activeProject)
    setActiveProject(PROJECT_CYCLE[(idx + 1) % PROJECT_CYCLE.length].key)
  }

  const toggleProject = (key: Exclude<ProjectKey, 'all'>) => {
    setActiveProject((prev) => (prev === key ? 'all' : key))
  }

  const isDimmed = (key: Exclude<ProjectKey, 'all'>) => activeProject !== 'all' && activeProject !== key

  return (
    <div className="s16" key={replay}>
      {/* Card 1: TIME TRACKER */}
      <article className="s16-card s16-tracker" style={{ '--n': 0 } as CSSProperties}>
        <div className="s16-tracker-bokeh" aria-hidden="true" />
        <div className="s16-tracker-header">
          <div>
            <h2 className="s16-tracker-title">TIME TRACKER</h2>
            <p className="s16-tracker-sub">
              Week total: <strong>{currentPeriod.total}</strong>
            </p>
          </div>
          <button
            type="button"
            className="s16-today-pill"
            onClick={() => setPeriodIdx((i) => (i + 1) % PERIOD_OPTIONS.length)}
            aria-label="Switch time range"
          >
            <Calendar size={14} strokeWidth={2.2} className="s16-today-cal" />
            <span>{currentPeriod.label}</span>
            <ChevronDown size={13} strokeWidth={2.2} />
          </button>
        </div>

        <div className="s16-ring-wrap">
          <svg className="s16-ring-svg" viewBox="0 0 230 230" width="230" height="230" aria-hidden="true">
            {/* Inner translucent dark green disc */}
            <circle cx="115" cy="115" r="76" fill="rgba(34, 56, 22, 0.42)" />
            {/* 24 subtle dial dots */}
            {Array.from({ length: TICK_COUNT }).map((_, idx) => {
              const angle = (idx * (360 / TICK_COUNT) - 90) * (Math.PI / 180)
              const r = 67
              const x = 115 + r * Math.cos(angle)
              const y = 115 + r * Math.sin(angle)
              const cardinal = idx % 6 === 0
              return (
                <circle
                  key={idx}
                  cx={x}
                  cy={y}
                  r={cardinal ? 1.55 : 0.95}
                  fill={cardinal ? 'rgba(255,255,255,0.88)' : 'rgba(255,255,255,0.34)'}
                />
              )
            })}
            {/* Outer faint track */}
            <circle
              cx="115"
              cy="115"
              r={RING_R}
              fill="none"
              stroke="rgba(255,255,255,0.18)"
              strokeWidth="4"
            />
            {/* Active white progress arc */}
            <circle
              className="s16-ring-arc"
              cx="115"
              cy="115"
              r={RING_R}
              fill="none"
              stroke="#ffffff"
              strokeWidth="5.5"
              strokeLinecap="round"
              strokeDasharray={RING_CIRC}
              strokeDashoffset={dashOffset}
              transform="rotate(-90 115 115)"
            />
            {/* Active tip knob */}
            <circle className="s16-ring-knob" cx={knobX} cy={knobY} r="6.5" fill="#ffffff" />
          </svg>

          <div className="s16-ring-readout">
            <div className={`s16-ring-time ${running ? 'is-running' : ''}`}>
              <span>{formatMinutes(minutes).slice(0, 2)}</span>
              <span className="s16-colon">:</span>
              <span>{formatMinutes(minutes).slice(3, 5)}</span>
            </div>
            <div className="s16-ring-unit">HOURS</div>
          </div>
        </div>

        <div className="s16-tracker-footer">
          <div className="s16-tracker-controls">
            <button
              type="button"
              className="s16-btn-stop"
              onClick={() => {
                setRunning(false)
                setMinutes(436)
              }}
              aria-label="Stop and reset timer"
            >
              <Square size={12} fill="#18270d" stroke="none" />
            </button>
            <button
              type="button"
              className="s16-btn-pause"
              onClick={() => setRunning((r) => !r)}
              aria-label={running ? 'Pause timer' : 'Resume timer'}
            >
              {running ? (
                <Pause size={15} fill="#ffffff" stroke="none" />
              ) : (
                <Play size={15} fill="#ffffff" stroke="none" />
              )}
            </button>
          </div>

          <div className="s16-add-wrap">
            <div className={`s16-add-tooltip ${pulseAdd ? 'is-pulsing' : ''}`}>
              {pulseAdd ? '+15m' : 'Add time'}
            </div>
            <button
              type="button"
              className="s16-btn-plus"
              onClick={handleAddTime}
              aria-label="Add 15 minutes"
            >
              <Plus size={18} strokeWidth={2.2} />
            </button>
          </div>
        </div>
      </article>

      {/* Card 2: PROJECTS TIME */}
      <article className="s16-card s16-projects" style={{ '--n': 1 } as CSSProperties}>
        <div className="s16-projects-header">
          <h2 className="s16-projects-title">PROJECTS TIME</h2>
          <button
            type="button"
            className="s16-projects-pill"
            onClick={handleCycleProject}
            aria-label="Filter projects"
          >
            <LayoutGrid size={13} strokeWidth={2.2} className="s16-grid-ico" />
            <span>{currentProjectObj.label}</span>
            <ChevronDown size={13} strokeWidth={2.1} />
          </button>
        </div>

        <div className="s16-gantt">
          {/* Vertical axis & dashed grid lines */}
          <div className="s16-grid-line s16-grid-line--axis" style={{ left: '74.5px' }} />
          <div className="s16-grid-line" style={{ left: '126.5px' }} />
          <div className="s16-grid-line" style={{ left: '178px' }} />
          <div className="s16-grid-line" style={{ left: '230px' }} />
          <div className="s16-grid-line" style={{ left: '282px' }} />
          <div className="s16-grid-line" style={{ left: '333.5px' }} />
          <div className="s16-grid-line" style={{ left: '385px' }} />

          {/* Row date labels */}
          <span className="s16-gantt-date" style={{ top: '116px' }}>28.06</span>
          <span className="s16-gantt-date" style={{ top: '182px' }}>27.06</span>
          <span className="s16-gantt-date" style={{ top: '252px' }}>26.06</span>

          {/* Row 28.06 bars */}
          <div
            className={`s16-bar s16-bar--olive ${isDimmed('techrise') ? 'is-dim' : ''}`}
            style={{ left: '163px', top: '114px', width: '64px', '--b': 0 } as CSSProperties}
            onClick={() => toggleProject('techrise')}
          >
            <span className="s16-bar-dot" />
          </div>
          <div
            className={`s16-bar s16-bar--sage ${isDimmed('swifthive') ? 'is-dim' : ''}`}
            style={{ left: '230px', top: '114px', width: '123px', '--b': 1 } as CSSProperties}
            onClick={() => toggleProject('swifthive')}
          >
            <span className="s16-bar-dot" />
          </div>

          {/* Row 27.06 bars */}
          <div
            className={`s16-bar s16-bar--lavender ${isDimmed('norsic') ? 'is-dim' : ''}`}
            style={{ left: '125px', top: '180px', width: '136px', '--b': 2 } as CSSProperties}
            onClick={() => toggleProject('norsic')}
          >
            <span className="s16-bar-dot" />
          </div>
          <div
            className={`s16-bar s16-bar--lavender ${isDimmed('norsic') ? 'is-dim' : ''}`}
            style={{ left: '263px', top: '180px', width: '54px', '--b': 3 } as CSSProperties}
            onClick={() => toggleProject('norsic')}
          />

          {/* Row 26.06 bars */}
          <div
            className={`s16-bar s16-bar--olive ${isDimmed('techrise') ? 'is-dim' : ''}`}
            style={{ left: '222px', top: '250px', width: '137px', '--b': 4 } as CSSProperties}
            onClick={() => toggleProject('techrise')}
          >
            <span className="s16-bar-dot" />
          </div>
          <div
            className={`s16-bar s16-bar--olive s16-bar--circle ${isDimmed('techrise') ? 'is-dim' : ''}`}
            style={{ left: '361px', top: '250px', width: '19px', '--b': 5 } as CSSProperties}
            onClick={() => toggleProject('techrise')}
          />

          {/* X-axis tick labels */}
          <span className="s16-axis-lbl" style={{ left: '74.5px' }}>0</span>
          <span className="s16-axis-lbl" style={{ left: '126.5px' }}>10 am</span>
          <span className="s16-axis-lbl" style={{ left: '178px' }}>11 am</span>
          <span className="s16-axis-lbl" style={{ left: '230px' }}>12 am</span>
          <span className="s16-axis-lbl" style={{ left: '282px' }}>01 pm</span>
          <span className="s16-axis-lbl" style={{ left: '333.5px' }}>02 pm</span>
          <span className="s16-axis-lbl" style={{ left: '385px' }}>03 pm</span>
        </div>

        <div className="s16-legend">
          <button
            type="button"
            className={`s16-legend-item ${activeProject === 'norsic' ? 'is-active' : ''}`}
            onClick={() => toggleProject('norsic')}
          >
            <span className="s16-legend-dot s16-legend-dot--lavender" />
            <span>Norsic project</span>
          </button>
          <button
            type="button"
            className={`s16-legend-item ${activeProject === 'techrise' ? 'is-active' : ''}`}
            onClick={() => toggleProject('techrise')}
          >
            <span className="s16-legend-dot s16-legend-dot--olive" />
            <span>TechRise project</span>
          </button>
          <button
            type="button"
            className={`s16-legend-item ${activeProject === 'swifthive' ? 'is-active' : ''}`}
            onClick={() => toggleProject('swifthive')}
          >
            <span className="s16-legend-dot s16-legend-dot--sage" />
            <span>SwiftHive project</span>
          </button>
        </div>
      </article>

      {/* Card 3: FUTURE ANNIVERSARY */}
      <article className="s16-card s16-anniv" style={{ '--n': 2 } as CSSProperties}>
        <div className="s16-anniv-date">
          <span className="s16-anniv-month">June</span>
          <span className="s16-anniv-day">02</span>
        </div>
        <div className="s16-anniv-divider" aria-hidden="true" />
        <img
          src="/gallery/s16/ann.png"
          alt="Ann Stollen"
          className="s16-anniv-avatar"
          width={62}
          height={62}
        />
        <div className="s16-anniv-info">
          <div className="s16-anniv-title">
            FUTURE
            <br />
            ANNIVERSARY
          </div>
          <div className="s16-anniv-name">Ann Stollen</div>
        </div>
      </article>

      {/* Card 4: Project time 68h */}
      <article className="s16-card s16-projtime" style={{ '--n': 3 } as CSSProperties}>
        <div className="s16-projtime-left">
          <span className="s16-projtime-label">Project time</span>
          <span className="s16-projtime-val">68h</span>
        </div>

        <div className="s16-projtime-chart">
          {/* Stepped labels with vertical dotted guides */}
          <div className="s16-seg-guide s16-seg-guide--1">
            <span>65%</span>
          </div>
          <div className="s16-seg-guide s16-seg-guide--2">
            <span>12%</span>
          </div>
          <div className="s16-seg-guide s16-seg-guide--3">
            <span>8%</span>
          </div>

          <div className="s16-seg-bars">
            <span className="s16-seg s16-seg--1" />
            <span className="s16-seg s16-seg--2" />
            <span className="s16-seg s16-seg--3" />
          </div>
        </div>
      </article>

      {/* Card 5: TODAY'S MEETINGS */}
      <article className="s16-card s16-meetings" style={{ '--n': 4 } as CSSProperties}>
        <div className="s16-meetings-header">
          <div className="s16-meetings-title-wrap">
            <h2 className="s16-meetings-title">TODAY&apos;S MEETINGS</h2>
            <span className="s16-meetings-badge">2</span>
          </div>
          <button
            type="button"
            className="s16-meetings-add"
            onClick={() => {
              setAddedHint(true)
              window.setTimeout(() => setAddedHint(false), 1200)
            }}
          >
            {addedHint ? '✓ Scheduled' : '+ Add new meet'}
          </button>
        </div>

        <div className="s16-meet-row s16-meet-row--1">
          <span className="s16-meet-time">09:20</span>
          <div className="s16-meet-copy">
            <div className="s16-meet-name">Daily Project Review</div>
            <div className="s16-meet-sub">Team organization</div>
          </div>
          <div className="s16-meet-avatars">
            <img src="/gallery/s16/meet1.png" alt="" className="s16-avatar" width={31} height={31} />
            <img src="/gallery/s16/meet2.png" alt="" className="s16-avatar s16-avatar--overlap" width={31} height={31} />
            <span className="s16-avatar-more">+2</span>
          </div>
          <div className="s16-privacy">
            <span className="s16-privacy-lbl">Privacy</span>
            <button
              type="button"
              role="switch"
              aria-checked={privacy[0]}
              aria-label="Toggle privacy for Daily Project Review"
              className={`s16-toggle ${privacy[0] ? 'is-on' : ''}`}
              onClick={() => setPrivacy(([a, b]) => [!a, b])}
            >
              <span className="s16-toggle-thumb" />
            </button>
          </div>
        </div>

        <div className="s16-meet-divider" aria-hidden="true" />

        <div className="s16-meet-row s16-meet-row--2">
          <span className="s16-meet-time">11:00</span>
          <div className="s16-meet-copy">
            <div className="s16-meet-name">Sprint Surge</div>
            <div className="s16-meet-sub">Daily Boost for Agile Progress</div>
          </div>
          <div className="s16-meet-avatars">
            <img src="/gallery/s16/meet3.png" alt="" className="s16-avatar" width={31} height={31} />
          </div>
          <div className="s16-privacy">
            <span className="s16-privacy-lbl">Privacy</span>
            <button
              type="button"
              role="switch"
              aria-checked={privacy[1]}
              aria-label="Toggle privacy for Sprint Surge"
              className={`s16-toggle ${privacy[1] ? 'is-on' : ''}`}
              onClick={() => setPrivacy(([a, b]) => [a, !b])}
            >
              <span className="s16-toggle-thumb" />
            </button>
          </div>
        </div>
      </article>
    </div>
  )
}
