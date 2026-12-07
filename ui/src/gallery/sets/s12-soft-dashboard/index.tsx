import { useState, type CSSProperties } from 'react'
import { ArrowRight, Calendar, Clock, CreditCard, MoreHorizontal, Pause, Play, ScanLine, Send } from 'lucide-react'
import type { GallerySetMeta, GallerySetProps } from '../../types'
import './style.css'

export const meta: GallerySetMeta = {
  id: 's12',
  title: '柔和粉彩仪表盘（13 张卡片）',
  source: '偷懒研究所 UI/UX 卡片',
  ref: '/gallery/refs/s12.jpg',
  width: 1080,
  height: 1424,
  backdrop: '#fdfdfd',
  motion: [
    '入场：13 张粉彩卡片按网格顺序依次上浮淡入（stagger 45ms，柔和弹性缓出）。',
    '天气卡：太阳图标缓慢自转，点击可在 28°C 与 82°F 之间切换。',
    '饮水卡：底部双层蓝色水波轻柔流动，点击卡片可逐步加水并抬升水位。',
    '冥想卡：底部紫色柔波缓慢呼吸，点击 Start session 可切换呼吸引导状态并泛起光晕。',
    '月度进度：折线入场描边绘制、节点微光呼吸，点击月份胶囊可切换 5/6/7 月数据。',
    '今日聚焦：右下角青柠色柔光缓慢呼吸，点击卡片可勾选/取消完成状态。',
    '余额卡：右侧蓝紫柔波轻微起伏，点击圆形箭头按钮可在可用余额与月度储蓄间切换。',
    '连续打卡：点亮的火焰依次微弱跳动，点击火焰可切换点亮天数。',
    '睡眠与心率：睡眠紫波与月亮徽章轻盈漂浮；心率红心按约 72 BPM 节律轻搏。',
    '歌单卡：右侧 3D 柔光块微幅悬浮，点击绿色播放键可切换播放状态并扩散声波涟漪。',
    '日程与目标：悬停头像组微微展开；蓝色圆环入场平滑填充至 60%，点击可递进目标进度。',
    '快捷操作：四宫格磁贴支持悬停抬起与点击高亮反馈。',
  ],
}

const MONTHS = [
  {
    name: 'June',
    pct: 78,
    path: 'M 22 232 C 44 222, 54 190, 78 188 C 102 186, 112 206, 134 194 C 154 182, 162 150, 186 150 C 202 150, 212 162, 228 160 C 254 156, 266 106, 286 92',
    dotX: 191,
    dotY: 152,
  },
  {
    name: 'July',
    pct: 86,
    path: 'M 22 224 C 46 210, 58 176, 82 178 C 104 180, 118 190, 140 172 C 160 156, 170 132, 192 134 C 210 136, 220 144, 236 132 C 258 118, 270 92, 286 78',
    dotX: 192,
    dotY: 134,
  },
  {
    name: 'May',
    pct: 64,
    path: 'M 22 240 C 46 234, 58 210, 82 206 C 104 202, 118 220, 140 212 C 160 204, 170 176, 192 178 C 210 180, 222 192, 240 184 C 260 174, 272 136, 286 122',
    dotX: 192,
    dotY: 178,
  },
] as const

const GOAL_STEPS = [60, 75, 90, 100] as const

export default function S12SoftDashboard(_: GallerySetProps) {
  const [isFahrenheit, setIsFahrenheit] = useState(false)
  const [waterLiters, setWaterLiters] = useState(1.6)
  const [sessionActive, setSessionActive] = useState(false)
  const [monthIdx, setMonthIdx] = useState(0)
  const [focusDone, setFocusDone] = useState(false)
  const [showSavings, setShowSavings] = useState(false)
  const [litFlames, setLitFlames] = useState(5)
  const [playing, setPlaying] = useState(false)
  const [goalIdx, setGoalIdx] = useState(0)
  const [activeAction, setActiveAction] = useState<string | null>(null)

  const month = MONTHS[monthIdx]
  const goalPct = GOAL_STEPS[goalIdx]
  const ringRadius = 49
  const ringCirc = 2 * Math.PI * ringRadius
  const ringOffset = ringCirc * (1 - goalPct / 100)

  const waterRatio = Math.min(1, Math.max(0.2, waterLiters / 2.5))
  const waterTranslateY = (0.64 - waterRatio) * 34

  const handleWaterClick = () => {
    setWaterLiters((prev) => {
      const next = Math.round((prev + 0.3) * 10) / 10
      return next > 2.5 ? 1.0 : next
    })
  }

  return (
    <div className="s12">
      {/* 01 Weather */}
      <article
        className="s12-card s12-weather"
        style={{ '--n': 0 } as CSSProperties}
        onClick={() => setIsFahrenheit((v) => !v)}
        role="button"
        tabIndex={0}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') setIsFahrenheit((v) => !v)
        }}
        aria-label="Toggle temperature unit"
      >
        <div className="s12-weather-greet">Good morning</div>
        <div className="s12-weather-temp">{isFahrenheit ? '82°' : '28°'}</div>
        <div className="s12-weather-loc">
          <div>Sunny</div>
          <div>San Francisco</div>
        </div>
        <svg className="s12-weather-sun" viewBox="0 0 40 40" width="38" height="38" aria-hidden="true">
          <circle cx="20" cy="20" r="7.5" fill="none" stroke="#ffffff" strokeWidth="1.35" />
          <g stroke="#ffffff" strokeWidth="1.35" strokeLinecap="round">
            <line x1="20" y1="5.5" x2="20" y2="9.5" />
            <line x1="20" y1="30.5" x2="20" y2="34.5" />
            <line x1="5.5" y1="20" x2="9.5" y2="20" />
            <line x1="30.5" y1="20" x2="34.5" y2="20" />
            <line x1="9.7" y1="9.7" x2="12.6" y2="12.6" />
            <line x1="27.4" y1="27.4" x2="30.3" y2="30.3" />
            <line x1="30.3" y1="9.7" x2="27.4" y2="12.6" />
            <line x1="12.6" y1="27.4" x2="9.7" y2="30.3" />
          </g>
        </svg>
      </article>

      {/* 02 Water intake */}
      <article
        className="s12-card s12-water"
        style={{ '--n': 1 } as CSSProperties}
        onClick={handleWaterClick}
        role="button"
        tabIndex={0}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') handleWaterClick()
        }}
        aria-label="Add water intake"
      >
        <div className="s12-label s12-water-title">Water intake</div>
        <div className="s12-water-val">
          <span className="s12-water-num">{waterLiters.toFixed(1)}</span>
          <span className="s12-water-unit">L</span>
        </div>
        <div className="s12-water-sub">of 2.5L goal</div>
        <div className="s12-water-waves" style={{ transform: `translateY(${waterTranslateY.toFixed(1)}px)` }}>
          <svg className="s12-water-svg s12-water-svg--back" viewBox="0 0 302 58" preserveAspectRatio="none" aria-hidden="true">
            <defs>
              <linearGradient id="s12-water-g1" x1="0" y1="0" x2="1" y2="0.6">
                <stop offset="0%" stopColor="#90ceff" stopOpacity="0.85" />
                <stop offset="55%" stopColor="#86c6fd" stopOpacity="0.6" />
                <stop offset="100%" stopColor="#cbe8ff" stopOpacity="0.7" />
              </linearGradient>
            </defs>
            <path
              d="M0 24 C 36 8, 76 14, 114 26 C 150 38, 188 12, 226 20 C 264 28, 286 18, 302 24 L 302 58 L 0 58 Z"
              fill="url(#s12-water-g1)"
            />
          </svg>
          <svg className="s12-water-svg s12-water-svg--front" viewBox="0 0 302 58" preserveAspectRatio="none" aria-hidden="true">
            <defs>
              <linearGradient id="s12-water-g2" x1="0" y1="0" x2="1" y2="0.3">
                <stop offset="0%" stopColor="#6ebcf9" stopOpacity="0.92" />
                <stop offset="52%" stopColor="#80c6fc" stopOpacity="0.82" />
                <stop offset="100%" stopColor="#d2ebff" stopOpacity="0.78" />
              </linearGradient>
            </defs>
            <path
              d="M0 16 C 34 6, 68 18, 102 28 C 138 38, 174 10, 212 18 C 250 26, 276 28, 302 16 L 302 58 L 0 58 Z"
              fill="url(#s12-water-g2)"
            />
          </svg>
        </div>
      </article>

      {/* 03 Mindful Moments */}
      <article className={`s12-card s12-mindful ${sessionActive ? 'is-active' : ''}`} style={{ '--n': 2 } as CSSProperties}>
        <h2 className="s12-mindful-title">
          Mindful
          <br />
          Moments
        </h2>
        <p className="s12-mindful-sub">
          Take a deep breath
          <br />
          and relax your mind
        </p>
        <button
          type="button"
          className="s12-mindful-btn"
          onClick={() => setSessionActive((v) => !v)}
        >
          {sessionActive ? <Pause size={11} fill="currentColor" strokeWidth={0} /> : <Play size={10} fill="currentColor" strokeWidth={0} />}
          <span>{sessionActive ? 'Pause session' : 'Start session'}</span>
        </button>
        <svg className="s12-mindful-waves" viewBox="0 0 268 110" preserveAspectRatio="none" aria-hidden="true">
          <defs>
            <linearGradient id="s12-mw1" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#c7bffd" stopOpacity="0.55" />
              <stop offset="100%" stopColor="#a79cf9" stopOpacity="0.7" />
            </linearGradient>
            <linearGradient id="s12-mw2" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#b9affb" stopOpacity="0.6" />
              <stop offset="100%" stopColor="#a398f8" stopOpacity="0.8" />
            </linearGradient>
          </defs>
          <path
            className="s12-mindful-w1"
            d="M 0 64 C 48 92, 92 78, 134 52 C 176 26, 224 12, 268 30 L 268 110 L 0 110 Z"
            fill="url(#s12-mw1)"
          />
          <path
            className="s12-mindful-w2"
            d="M 0 84 C 42 54, 88 92, 138 66 C 186 42, 226 60, 268 48 L 268 110 L 0 110 Z"
            fill="url(#s12-mw2)"
          />
        </svg>
      </article>

      {/* 04 Monthly progress */}
      <article className="s12-card s12-monthly" style={{ '--n': 3 } as CSSProperties}>
        <div className="s12-monthly-head">
          <span className="s12-label s12-monthly-title">Monthly progress</span>
          <button
            type="button"
            className="s12-monthly-pill"
            onClick={() => setMonthIdx((i) => (i + 1) % MONTHS.length)}
          >
            <span>{month.name}</span>
            <svg width="9" height="9" viewBox="0 0 12 12" aria-hidden="true">
              <path d="M2.5 4.2 6 7.8 9.5 4.2" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          </button>
        </div>
        <div className="s12-monthly-pct">{month.pct}%</div>
        <div className="s12-monthly-sub">Goal completed</div>

        <svg className="s12-monthly-chart" viewBox="0 0 305 280" aria-hidden="true">
          <defs>
            <linearGradient id="s12-mc-area" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#65cbc0" stopOpacity="0.34" />
              <stop offset="85%" stopColor="#9ce3dc" stopOpacity="0.04" />
              <stop offset="100%" stopColor="#9ce3dc" stopOpacity="0" />
            </linearGradient>
          </defs>
          <path d={`${month.path} L 286 266 L 22 266 Z`} fill="url(#s12-mc-area)" />
          <line
            x1={month.dotX}
            y1={month.dotY}
            x2={month.dotX}
            y2={256}
            stroke="rgba(255,255,255,0.55)"
            strokeWidth="1"
          />
          <path
            key={month.name}
            className="s12-monthly-line"
            d={month.path}
            fill="none"
            stroke="#f5fffe"
            strokeWidth="2.1"
            strokeLinecap="round"
          />
          <circle className="s12-monthly-pulse" cx={month.dotX} cy={month.dotY} r="7.5" fill="rgba(78,200,190,0.28)" />
          <circle cx={month.dotX} cy={month.dotY} r="4.3" fill="#4cc6ba" stroke="#ffffff" strokeWidth="1.6" />
        </svg>

        <div className="s12-monthly-weeks">
          <span>Week 1</span>
          <span>Week 2</span>
          <span className="is-highlight">Week 3</span>
          <span>Week 4</span>
        </div>
      </article>

      {/* 05 Today's focus */}
      <article
        className={`s12-card s12-focus ${focusDone ? 'is-done' : ''}`}
        style={{ '--n': 4 } as CSSProperties}
        onClick={() => setFocusDone((v) => !v)}
        role="button"
        tabIndex={0}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') setFocusDone((v) => !v)
        }}
      >
        <div className="s12-focus-glow" aria-hidden="true" />
        <div className="s12-label s12-focus-title">Today&apos;s focus</div>
        <div className="s12-focus-body">
          Design a landing
          <br />
          page for the campaign
        </div>
        <div className="s12-focus-due">
          <Clock size={12} strokeWidth={1.7} />
          <span>{focusDone ? 'Completed just now' : 'Due in 4 hours'}</span>
        </div>
      </article>

      {/* 06 Balance */}
      <article className="s12-card s12-balance" style={{ '--n': 5 } as CSSProperties}>
        <svg className="s12-balance-blob" viewBox="0 0 308 154" preserveAspectRatio="none" aria-hidden="true">
          <defs>
            <linearGradient id="s12-bal-g1" x1="0.2" y1="0" x2="0.8" y2="1">
              <stop offset="0%" stopColor="#6994f8" stopOpacity="0.92" />
              <stop offset="55%" stopColor="#9eb6fa" stopOpacity="0.72" />
              <stop offset="100%" stopColor="#d7d8fa" stopOpacity="0.35" />
            </linearGradient>
            <radialGradient id="s12-bal-g2" cx="72%" cy="80%" r="48%">
              <stop offset="0%" stopColor="#b8c3fa" stopOpacity="0.65" />
              <stop offset="60%" stopColor="#dbd7f8" stopOpacity="0.4" />
              <stop offset="100%" stopColor="#f7f8fa" stopOpacity="0" />
            </radialGradient>
          </defs>
          <rect x="0" y="0" width="308" height="154" fill="url(#s12-bal-g2)" />
          <path
            className="s12-balance-wave"
            d="M 164 154 C 194 134, 212 104, 232 70 C 254 32, 286 24, 308 46 L 308 154 Z"
            fill="url(#s12-bal-g1)"
          />
        </svg>
        <div className="s12-label s12-balance-title">Balance</div>
        <div className="s12-balance-amt">{showSavings ? '$1,840.00' : '$6,240.00'}</div>
        <div className="s12-balance-sub">{showSavings ? 'Monthly savings' : 'Available balance'}</div>
        <button
          type="button"
          className="s12-balance-btn"
          onClick={() => setShowSavings((v) => !v)}
          aria-label="Toggle balance view"
        >
          <ArrowRight size={14} strokeWidth={1.9} />
        </button>
      </article>

      {/* 07 Active streak */}
      <article className="s12-card s12-streak" style={{ '--n': 6 } as CSSProperties}>
        <div className="s12-label s12-streak-title">Active streak</div>
        <div className="s12-streak-main">
          <span className="s12-streak-num">{7 + litFlames}</span>
          <span className="s12-streak-inline">days</span>
        </div>
        <div className="s12-streak-sub">days</div>
        <div className="s12-streak-flames" role="group" aria-label="Streak days">
          {[0, 1, 2, 3, 4, 5].map((idx) => {
            const lit = idx < litFlames
            return (
              <button
                key={idx}
                type="button"
                className={`s12-flame ${lit ? 'is-lit' : ''}`}
                style={{ '--fi': idx } as CSSProperties}
                onClick={() => setLitFlames(idx + 1)}
                aria-label={`Set streak to ${idx + 1} flames`}
              >
                <svg viewBox="0 0 18 22" width="14" height="17" aria-hidden="true">
                  <path
                    d="M9.4 1.4 C 9.8 5.2, 14.5 7.4, 15.2 12.2 C 15.8 16.4, 12.8 19.8, 9 19.8 C 5.1 19.8, 2.5 16.7, 2.8 12.8 C 3.1 9.5, 5.2 7.4, 6.2 5.7 C 6.2 7.5, 7.2 8.4, 7.8 8.3 C 7.1 5.6, 8.1 3.1, 9.4 1.4 Z"
                    fill={lit ? 'url(#s12-flame-grad)' : '#f9e3dc'}
                  />
                  {lit && (
                    <path
                      d="M9.1 10.6 C 10.7 12.4, 11.7 14.1, 11.4 16.2 C 11.1 17.8, 10.1 18.7, 9 18.7 C 7.6 18.7, 6.6 17.6, 6.7 15.8 C 6.8 14.1, 7.9 12.5, 9.1 10.6 Z"
                      fill="#ffd454"
                    />
                  )}
                  <defs>
                    <linearGradient id="s12-flame-grad" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="#ff9f2e" />
                      <stop offset="100%" stopColor="#f26518" />
                    </linearGradient>
                  </defs>
                </svg>
              </button>
            )
          })}
        </div>
      </article>

      {/* 08 Sleep */}
      <article className="s12-card s12-sleep" style={{ '--n': 7 } as CSSProperties}>
        <div className="s12-label s12-sleep-title">Sleep</div>
        <div className="s12-sleep-val">
          7<span className="s12-sleep-u">h</span> 30<span className="s12-sleep-u">m</span>
        </div>
        <div className="s12-sleep-sub">Good sleep</div>
        <svg className="s12-sleep-wave" viewBox="0 0 173 66" preserveAspectRatio="none" aria-hidden="true">
          <defs>
            <linearGradient id="s12-slp-g" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#9d7ff7" stopOpacity="0.62" />
              <stop offset="100%" stopColor="#e5dcfb" stopOpacity="0.06" />
            </linearGradient>
          </defs>
          <path
            d="M 0 54 C 24 26, 56 14, 84 24 C 110 34, 134 38, 173 14 L 173 66 L 0 66 Z"
            fill="url(#s12-slp-g)"
          />
          <path
            d="M 14 42 C 36 22, 60 15, 86 25 C 104 32, 118 35, 134 30"
            fill="none"
            stroke="#7d5ce6"
            strokeWidth="1.6"
            strokeLinecap="round"
          />
        </svg>
        <div className="s12-sleep-badge" aria-hidden="true">
          <svg viewBox="0 0 24 24" width="21" height="21">
            <path
              d="M15.6 15.2A6.5 6.5 0 0 1 8.8 8.4a6.6 6.6 0 0 1 .9-3.3 7.4 7.4 0 1 0 9.2 9.2 6.6 6.6 0 0 1-3.3.9Z"
              fill="#ffffff"
            />
            <circle cx="15.8" cy="7.5" r="1.15" fill="#ffffff" />
          </svg>
        </div>
      </article>

      {/* 09 Heart rate */}
      <article className="s12-card s12-heart" style={{ '--n': 8 } as CSSProperties}>
        <div className="s12-label s12-heart-title">Heart rate</div>
        <div className="s12-heart-badge" aria-hidden="true">
          <svg viewBox="0 0 16 16" width="11" height="11">
            <path
              d="M8 13.7 6.9 12.7C3.4 9.6 1.2 7.6 1.2 5.1 1.2 3.1 2.8 1.6 4.7 1.6c1.1 0 2.2.5 3.3 1.5 1.1-1 2.2-1.5 3.3-1.5 1.9 0 3.5 1.5 3.5 3.5 0 2.5-2.2 4.5-5.7 7.6L8 13.7Z"
              fill="#ffffff"
            />
          </svg>
        </div>
        <div className="s12-heart-val">
          <span className="s12-heart-num">72</span>
          <span className="s12-heart-unit">BPM</span>
        </div>
        <div className="s12-heart-sub">Normal</div>
        <svg className="s12-heart-wave" viewBox="0 0 228 66" preserveAspectRatio="none" aria-hidden="true">
          <defs>
            <linearGradient id="s12-hr-g" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#f29aa5" stopOpacity="0.45" />
              <stop offset="100%" stopColor="#fdf1f3" stopOpacity="0.02" />
            </linearGradient>
          </defs>
          <path
            d="M 28 48 C 42 36, 52 38, 62 46 C 72 54, 80 54, 90 36 C 102 14, 114 14, 126 32 C 134 44, 144 46, 154 34 C 168 16, 182 10, 196 28 C 204 38, 210 44, 214 48 L 214 66 L 28 66 Z"
            fill="url(#s12-hr-g)"
          />
          <path
            d="M 28 48 C 42 36, 52 38, 62 46 C 72 54, 80 54, 90 36 C 102 14, 114 14, 126 32 C 134 44, 144 46, 154 34 C 168 16, 182 10, 196 28 C 204 38, 210 44, 214 48"
            fill="none"
            stroke="#e87a89"
            strokeWidth="1.65"
            strokeLinecap="round"
          />
          <circle className="s12-heart-dot" cx="143" cy="43" r="3.4" fill="#ea7888" stroke="#ffffff" strokeWidth="1.2" />
        </svg>
      </article>

      {/* 10 Playlist */}
      <article className={`s12-card s12-playlist ${playing ? 'is-playing' : ''}`} style={{ '--n': 9 } as CSSProperties}>
        <div className="s12-playlist-kicker">Playlist</div>
        <h3 className="s12-playlist-title">Chill Vibes</h3>
        <div className="s12-playlist-sub">24 songs</div>
        <img className="s12-playlist-3d" src="/gallery/s12/playlist-3d.png" alt="" aria-hidden="true" />
        <button
          type="button"
          className="s12-playlist-play"
          onClick={() => setPlaying((v) => !v)}
          aria-label={playing ? 'Pause playlist' : 'Play playlist'}
        >
          {playing ? <Pause size={13} fill="#ffffff" strokeWidth={0} /> : <Play size={13} fill="#ffffff" strokeWidth={0} style={{ marginLeft: 2 }} />}
        </button>
      </article>

      {/* 11 Upcoming event */}
      <article className="s12-card s12-upcoming" style={{ '--n': 10 } as CSSProperties}>
        <div className="s12-label s12-upcoming-kicker">Upcoming event</div>
        <div className="s12-upcoming-title">
          Product review
          <br />
          meeting
        </div>
        <div className="s12-upcoming-time">
          <Calendar size={12} strokeWidth={1.7} />
          <span>Tomorrow, 10:00 AM</span>
        </div>
        <div className="s12-upcoming-avatars">
          {[1, 2, 3, 4].map((num) => (
            <img
              key={num}
              className="s12-avatar"
              src={`/gallery/s12/avatar-${num}.png`}
              alt={`Attendee ${num}`}
            />
          ))}
          <span className="s12-avatar-more">+3</span>
        </div>
      </article>

      {/* 12 Daily goal */}
      <article
        className="s12-card s12-goal"
        style={{ '--n': 11 } as CSSProperties}
        onClick={() => setGoalIdx((i) => (i + 1) % GOAL_STEPS.length)}
        role="button"
        tabIndex={0}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') setGoalIdx((i) => (i + 1) % GOAL_STEPS.length)
        }}
        aria-label="Advance daily goal progress"
      >
        <div className="s12-goal-ring-wrap">
          <svg className="s12-goal-ring" viewBox="0 0 120 120" width="118" height="118" aria-hidden="true">
            <circle
              cx="60"
              cy="60"
              r={ringRadius}
              fill="none"
              stroke="rgba(53, 131, 238, 0.38)"
              strokeWidth="8.5"
            />
            <circle
              className="s12-goal-arc"
              cx="60"
              cy="60"
              r={ringRadius}
              fill="none"
              stroke="#e8f4ff"
              strokeWidth="8.5"
              strokeLinecap="round"
              strokeDasharray={ringCirc}
              strokeDashoffset={ringOffset}
              transform="rotate(-90 60 60)"
            />
          </svg>
          <div className="s12-goal-pct">
            {goalPct}
            <span>%</span>
          </div>
        </div>
        <div className="s12-goal-foot">
          <div className="s12-goal-label">Daily goal</div>
          <div className="s12-goal-sub">{goalPct >= 100 ? 'Goal reached!' : 'Keep it up!'}</div>
        </div>
      </article>

      {/* 13 Quick actions */}
      <article className="s12-card s12-quick" style={{ '--n': 12 } as CSSProperties}>
        <div className="s12-label s12-quick-title">Quick actions</div>
        <div className="s12-quick-grid">
          {[
            { id: 'Send', Icon: Send },
            { id: 'Scan', Icon: ScanLine },
            { id: 'Pay', Icon: CreditCard },
            { id: 'More', Icon: MoreHorizontal },
          ].map(({ id, Icon }) => (
            <button
              key={id}
              type="button"
              className={`s12-quick-tile ${activeAction === id ? 'is-active' : ''}`}
              onClick={() => setActiveAction((prev) => (prev === id ? null : id))}
            >
              <span className="s12-quick-ico">
                <Icon size={14} strokeWidth={1.85} />
              </span>
              <span className="s12-quick-lbl">{id}</span>
            </button>
          ))}
        </div>
      </article>
    </div>
  )
}
