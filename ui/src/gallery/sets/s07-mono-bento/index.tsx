import { useEffect, useState, type CSSProperties } from 'react'
import { Bell, BookOpen, Bus, Flame, Heart, LampDesk, Languages, Package, Sprout, Thermometer, Timer } from 'lucide-react'
import type { GallerySetMeta, GallerySetProps } from '../../types'
import './style.css'

export const meta: GallerySetMeta = {
  id: 's07',
  title: '单色高密度 Bento 仪表盘（29 卡片）',
  source: '参考图 s07（移除视频播放三角遮罩）',
  ref: '/gallery/refs/s07.png',
  width: 888,
  height: 519,
  backdrop: '#ebece7',
  motion: [
    '入场：29 张卡片按网格顺序依次上浮淡入（stagger 24ms）。',
    'Rain next hour：蓝色降水点阵随时间轴轻微闪烁呼吸。',
    'EN → PT：点击卡片切换常用葡语问候短语。',
    'Steps today：悬停或点击星期列切换查看当日步数。',
    'Timer：蓝色圆环与 04:10 倒计时实时递减，点击可暂停/继续。',
    'EUR → USD：底部汇率柱状波形呈现柔和流动微光。',
    'Living room：点击底部 5 段亮度条实时调节 20%–100% 亮度。',
    'Heart：蓝色心形按约 74 bpm 节律跳动，ECG 曲线循环扫描描边。',
    'Pomodoro：点击圆点可切换已完成番茄钟数量（1–4）。',
    'NRD · Nordic Index：折线入场描边，末端状态点周期性呼吸。',
    'Launch in：底部时分秒倒计时实时走字。',
    'This week：点击任意方块可切换完成状态（灰/黑/蓝）。',
    'Heating：点击 − / + 按钮以 0.5° 步进调节设定温度。',
    'Sleep & Noise：睡眠高光柱缓慢呼吸；分贝柱模拟环境音轻量起伏。',
    'Order #4821：当前“On the way”节点向外扩散脉冲光环。',
    'Call Ines：顶部通知铃铛周期性轻摆提醒。',
    'Everyday 银行卡：右上角开关可切换隐藏/显示余额。',
    'Map route：虚线导航路径沿途流动，终点蓝标向外扩散定位涟漪。',
  ],
}

// 9x5 bento grid exact pixel tracks
const COL_X = [18, 108, 198, 289, 379, 469, 559, 650, 740] as const
const ROW_Y = [50, 141, 231, 321, 411] as const

function box(col: number, row: number, colSpan = 1, rowSpan = 1, n = 0): CSSProperties {
  const x0 = COL_X[col]
  const y0 = ROW_Y[row]
  const w = colSpan === 1 ? 82 : COL_X[col + colSpan - 1] + 82 - x0
  const h = rowSpan === 1 ? 82 : ROW_Y[row + rowSpan - 1] + 82 - y0
  return { left: x0, top: y0, width: w, height: h, '--n': n } as CSSProperties
}

// Rain chart: 28 columns, height 0..6 in blue dots
const RAIN_HEIGHTS = [
  0, 0, 0, 0, 0, 0, 0, 0,
  1, 2, 2, 2, 1, 1, 3, 5,
  6, 5, 2, 1, 2, 3, 5, 5,
  3, 1, 1, 1,
]

// Steps today: 7 days, dot count (out of 10) + actual steps
const STEPS_DATA = [
  { day: 'M', dots: 5, steps: 5140, delta: '-4%' },
  { day: 'T', dots: 7, steps: 7210, delta: '+6%' },
  { day: 'W', dots: 4, steps: 4320, delta: '-11%' },
  { day: 'T', dots: 8, steps: 8190, delta: '+9%' },
  { day: 'F', dots: 6, steps: 6450, delta: '+2%' },
  { day: 'S', dots: 9, steps: 8286, delta: '+12%' },
  { day: 'S', dots: 7, steps: 7040, delta: '+5%' },
]

// EUR -> USD 32 bars (height 15%..100%)
const FX_BARS = [
  32, 42, 56, 68, 72, 62, 54, 46,
  32, 20, 14, 14, 18, 28, 44, 58,
  72, 82, 86, 80, 68, 56, 42, 34,
  30, 34, 42, 52, 62, 72, 82, 92,
]

// Focus hours 12x6 heatmap (0=empty, 1=light, 2=mid, 3=deep blue)
const FOCUS_GRID = [
  2, 2, 0, 1, 2, 0, 3, 3, 1, 3, 1, 0,
  3, 3, 0, 2, 0, 1, 2, 2, 1, 3, 3, 1,
  2, 1, 0, 3, 2, 1, 2, 2, 0, 2, 1, 2,
  1, 1, 0, 3, 2, 2, 3, 2, 1, 2, 0, 0,
  3, 1, 0, 1, 0, 1, 3, 2, 2, 3, 1, 1,
  2, 1, 2, 3, 2, 2, 2, 0, 1, 1, 0, 3,
]

// Sleep 22 bars: [heightPct, isRem]
const SLEEP_BARS: [number, boolean][] = [
  [18, false], [42, false], [66, false], [66, false], [42, false], [92, true],
  [66, false], [42, false], [42, false], [66, false], [92, true], [66, false],
  [42, false], [18, false], [42, false], [66, false], [66, false], [42, false],
  [92, true], [66, false], [42, false], [18, false],
]

// Noise 16 ascending bars
const NOISE_BARS = [24, 29, 34, 39, 44, 49, 54, 59, 64, 69, 74, 79, 84, 89, 94, 100]

// Screen time 7 bars
const SCREEN_BARS = [42, 84, 52, 36, 94, 58, 76]

// EN -> PT phrases
const PHRASES = [
  { en: 'Good morning', pt: 'Bom dia', phon: '/bõ ˈdʒi.ɐ/' },
  { en: 'Thank you', pt: 'Obrigado', phon: '/obɾiˈɡadu/' },
  { en: 'Good night', pt: 'Boa noite', phon: '/ˈbo.ɐ ˈnoj.tʃi/' },
]

// Initial 3x10 "This week" states: 0=gray, 1=dark, 2=blue
const INITIAL_WEEK: number[] = [
  1, 0, 1, 1, 1, 0, 1, 1, 1, 0,
  1, 2, 0, 1, 1, 2, 0, 2, 0, 0,
  0, 1, 1, 0, 1, 1, 1, 0, 1, 1,
]

function pad2(n: number) {
  return String(n).padStart(2, '0')
}

export default function S07MonoBento({ replay }: GallerySetProps) {
  const [phraseIdx, setPhraseIdx] = useState(0)
  const [activeStepDay, setActiveStepDay] = useState(5) // Saturday = 8,286
  const [timerSecs, setTimerSecs] = useState(250) // 04:10
  const [timerRunning, setTimerRunning] = useState(true)
  const [livingLevel, setLivingLevel] = useState(3) // 60%
  const [pomoDone, setPomoDone] = useState(3)
  const [launchSecs, setLaunchSecs] = useState(4 * 3600 + 12 * 60 + 8)
  const [weekCells, setWeekCells] = useState<number[]>(INITIAL_WEEK)
  const [heatTemp, setHeatTemp] = useState(21.5)
  const [showBalance, setShowBalance] = useState(true)

  useEffect(() => {
    const id = window.setInterval(() => {
      setLaunchSecs((s) => (s > 0 ? s - 1 : 4 * 3600 + 12 * 60 + 8))
      if (timerRunning) {
        setTimerSecs((s) => (s > 0 ? s - 1 : 250))
      }
    }, 1000)
    return () => window.clearInterval(id)
  }, [timerRunning])

  const phrase = PHRASES[phraseIdx]
  const stepInfo = STEPS_DATA[activeStepDay]
  const timerRatio = timerSecs / 320

  const lHours = Math.floor(launchSecs / 3600)
  const lMins = Math.floor((launchSecs % 3600) / 60)
  const lSecs = launchSecs % 60

  return (
    <div className="s07" key={replay}>
      {/* 1. Word of the day: Hygge */}
      <article className="s07-card" style={box(0, 0, 1, 1, 0)}>
        <div className="s07-label">Word of the day</div>
        <div>
          <div className="s07-hygge-word">Hygge</div>
          <div className="s07-hygge-phon">/ˈhʊɡə/ · noun</div>
        </div>
        <div className="s07-hygge-desc">A quiet, cosy feeling of contentment.</div>
      </article>

      {/* 2. Rain next hour */}
      <article className="s07-card" style={box(1, 0, 2, 1, 1)}>
        <div className="s07-top">
          <span className="s07-label">Rain next hour</span>
          <span className="s07-label">1.2 mm</span>
        </div>
        <div className="s07-rain-title">Rain in 18 min</div>
        <svg className="s07-rain-chart" viewBox="0 0 150 28" aria-hidden="true">
          <line x1="12" y1="2" x2="12" y2="26" stroke="#d9dbe0" strokeWidth="1" />
          {RAIN_HEIGHTS.map((h, c) =>
            Array.from({ length: 6 }, (_, r) => {
              const rowFromBottom = 5 - r
              const active = rowFromBottom < h
              return (
                <circle
                  key={`${c}-${r}`}
                  cx={3 + c * 5.3}
                  cy={3.5 + r * 4.2}
                  r={active ? 1.55 : 1.15}
                  fill={active ? '#1944c8' : '#e4e6ea'}
                  className={active ? 's07-rain-dot-active' : undefined}
                  style={active ? ({ '--c': c } as CSSProperties) : undefined}
                />
              )
            })
          )}
        </svg>
        <div className="s07-rain-axis">
          <span>Now</span>
          <span>+20</span>
          <span>+40</span>
          <span>+60</span>
        </div>
      </article>

      {/* 3. EN -> PT: Bom dia */}
      <article
        className="s07-card s07-card--dark s07-card--interactive"
        style={box(3, 0, 1, 1, 2)}
        onClick={() => setPhraseIdx((i) => (i + 1) % PHRASES.length)}
        title="点击切换葡语短语"
      >
        <div className="s07-top">
          <span className="s07-label">EN → PT</span>
          <Languages size={9} strokeWidth={1.8} color="#8c8e94" />
        </div>
        <div>
          <div className="s07-trans-sub">{phrase.en}</div>
          <div className="s07-trans-main">{phrase.pt}</div>
          <div className="s07-trans-phon">{phrase.phon}</div>
        </div>
      </article>

      {/* 4. Steps today (2x2) */}
      <article className="s07-card s07-steps" style={box(4, 0, 2, 2, 3)}>
        <div className="s07-top">
          <span className="s07-label">Steps today</span>
          <span className="s07-steps-delta s07-num">{stepInfo.delta}</span>
        </div>
        <div>
          <div className="s07-steps-val s07-num">{stepInfo.steps.toLocaleString()}</div>
          <div className="s07-steps-goal">of 10,000 goal</div>
        </div>
        <div className="s07-steps-cols">
          {STEPS_DATA.map((d, idx) => {
            const isSelected = idx === activeStepDay
            return (
              <div
                key={idx}
                className="s07-steps-col"
                onClick={() => setActiveStepDay(idx)}
                onMouseEnter={() => setActiveStepDay(idx)}
              >
                {Array.from({ length: 10 }, (_, r) => {
                  const rowFromBottom = 9 - r
                  const on = rowFromBottom < d.dots
                  return (
                    <span
                      key={r}
                      className={`s07-steps-dot ${
                        on ? (isSelected ? 's07-steps-dot--blue' : 's07-steps-dot--on') : ''
                      }`}
                    />
                  )
                })}
                <span className={`s07-steps-day ${isSelected ? 's07-steps-day--active' : ''}`}>
                  {d.day}
                </span>
              </div>
            )
          })}
        </div>
      </article>

      {/* 5. Timer */}
      <article
        className="s07-card s07-card--interactive"
        style={box(6, 0, 1, 1, 4)}
        onClick={() => setTimerRunning((r) => !r)}
        title={timerRunning ? '点击暂停计时' : '点击继续计时'}
      >
        <div className="s07-label">Timer</div>
        <div className="s07-timer-wrap">
          <svg className="s07-timer-svg" viewBox="0 0 54 54" aria-hidden="true">
            <circle cx="27" cy="27" r="23" fill="none" stroke="#eceef1" strokeWidth="2.8" />
            <circle
              cx="27"
              cy="27"
              r="23"
              fill="none"
              stroke="#245efe"
              strokeWidth="2.8"
              strokeLinecap="round"
              strokeDasharray={2 * Math.PI * 23}
              strokeDashoffset={2 * Math.PI * 23 * (1 - timerRatio)}
              className="s07-timer-arc"
            />
          </svg>
          <span className="s07-timer-text s07-num">
            {pad2(Math.floor(timerSecs / 60))}:{pad2(timerSecs % 60)}
          </span>
        </div>
      </article>

      {/* 6. EUR -> USD */}
      <article className="s07-card s07-card--dark" style={box(7, 0, 2, 1, 5)}>
        <div className="s07-top">
          <span className="s07-label">EUR → USD</span>
          <span className="s07-label">Updated now</span>
        </div>
        <div className="s07-fx-row">
          <span className="s07-fx-val s07-num">1.0842</span>
          <span className="s07-fx-chg s07-num">+0.12%</span>
        </div>
        <div className="s07-fx-bars">
          {FX_BARS.map((h, i) => (
            <span
              key={i}
              className={`s07-fx-bar ${i === FX_BARS.length - 1 ? 's07-fx-bar--last' : ''}`}
              style={{ height: `${h}%`, '--i': i } as CSSProperties}
            />
          ))}
        </div>
      </article>

      {/* 7. Living room */}
      <article className="s07-card" style={box(0, 1, 1, 1, 6)}>
        <div className="s07-top">
          <LampDesk size={10} strokeWidth={2.2} color="#111111" />
          <span className="s07-label">Living room</span>
        </div>
        <div className="s07-living-val s07-num">
          {livingLevel * 20}
          <span className="s07-living-pct">%</span>
        </div>
        <div className="s07-living-segs">
          {[1, 2, 3, 4, 5].map((lvl) => (
            <button
              key={lvl}
              type="button"
              aria-label={`Set living room brightness to ${lvl * 20}%`}
              className={`s07-living-seg ${lvl <= livingLevel ? 's07-living-seg--on' : ''}`}
              onClick={() => setLivingLevel(lvl)}
            />
          ))}
        </div>
      </article>

      {/* 8. Focus hours (2x2) */}
      <article className="s07-card s07-focus" style={box(1, 1, 2, 2, 7)}>
        <div className="s07-top">
          <span className="s07-focus-title">Focus hours</span>
          <span className="s07-label">Last 12 weeks</span>
        </div>
        <div className="s07-focus-row">
          <span className="s07-focus-val s07-num">146 h</span>
          <span className="s07-focus-sub">+18 vs last period</span>
        </div>
        <div className="s07-focus-grid">
          {FOCUS_GRID.map((lvl, i) => (
            <span key={i} className={`s07-focus-cell s07-focus-l${lvl}`} />
          ))}
        </div>
        <div className="s07-focus-legend">
          <span>Less</span>
          <span className="s07-focus-swatch s07-focus-l0" />
          <span className="s07-focus-swatch s07-focus-l1" />
          <span className="s07-focus-swatch s07-focus-l2" />
          <span className="s07-focus-swatch s07-focus-l3" />
          <span>More</span>
        </div>
      </article>

      {/* 9. Heart */}
      <article className="s07-card s07-heart-card" style={box(3, 1, 1, 1, 8)}>
        <div className="s07-top">
          <span className="s07-label">Heart</span>
          <Heart size={9} fill="#245efe" color="#245efe" className="s07-heart-icon" />
        </div>
        <div className="s07-heart-val s07-num">
          74<span className="s07-heart-unit">bpm</span>
        </div>
        <svg className="s07-ecg" viewBox="0 0 84 26" aria-hidden="true">
          <path
            d="M 0 15 L 4 15 L 6 5 L 8 22 L 10 15 L 15 15 L 17 12 L 19 15 L 44 15 L 46 5 L 48 22 L 50 15 L 55 15 L 57 12 L 59 15 L 84 15"
            fill="none"
            stroke="#141416"
            strokeWidth="1.2"
            strokeLinejoin="round"
            className="s07-ecg-path"
          />
        </svg>
      </article>

      {/* 10. Pomodoro */}
      <article className="s07-card s07-card--dark" style={box(6, 1, 1, 1, 9)}>
        <div className="s07-top">
          <span className="s07-label">Pomodoro</span>
          <Timer size={9} strokeWidth={2} color="#8c8e94" />
        </div>
        <div className="s07-pomo-val s07-num">{pomoDone} of 4</div>
        <div className="s07-pomo-dots">
          {[1, 2, 3, 4].map((idx) => (
            <button
              key={idx}
              type="button"
              aria-label={`Pomodoro ${idx} of 4`}
              className={`s07-pomo-dot ${idx <= pomoDone ? 's07-pomo-dot--done' : ''}`}
              onClick={() => setPomoDone(idx)}
            />
          ))}
        </div>
        <div className="s07-pomo-sub s07-num">Break in 06:10</div>
      </article>

      {/* 11. NRD · Nordic Index */}
      <article className="s07-card" style={box(7, 1, 2, 1, 10)}>
        <div className="s07-top">
          <div>
            <div className="s07-label">NRD · Nordic Index</div>
            <div className="s07-nrd-val s07-num">2,419.28</div>
          </div>
          <span className="s07-nrd-pill s07-num">+1.8%</span>
        </div>
        <svg className="s07-nrd-svg" viewBox="0 0 152 24" aria-hidden="true">
          <polyline
            points="2,20 12,18 22,21 34,16 46,18 58,13 72,16 84,11 98,14 112,8 124,11 136,7 148,9"
            fill="none"
            stroke="#141416"
            strokeWidth="1.25"
            strokeLinecap="round"
            strokeLinejoin="round"
            className="s07-nrd-line"
          />
          <circle cx="150" cy="7" r="1.8" fill="#2c9b66" className="s07-nrd-dot" />
        </svg>
      </article>

      {/* 12. Launch in */}
      <article className="s07-card s07-card--dark" style={box(0, 2, 1, 1, 11)}>
        <div className="s07-label">Launch in</div>
        <div>
          <div className="s07-launch-val s07-num">
            23<span className="s07-launch-unit">days</span>
          </div>
          <div className="s07-launch-clock s07-num">
            {pad2(lHours)} : {pad2(lMins)} : {pad2(lSecs)}
          </div>
        </div>
      </article>

      {/* 13. Monstera */}
      <article className="s07-card" style={box(3, 2, 1, 1, 12)}>
        <div className="s07-top">
          <Sprout size={10} strokeWidth={2.2} color="#2c9d68" />
          <span className="s07-label">Monstera</span>
        </div>
        <div className="s07-plant-text">
          Water in
          <br />2 days
        </div>
        <div className="s07-plant-bars">
          {Array.from({ length: 7 }, (_, i) => (
            <span key={i} className={`s07-plant-bar ${i < 5 ? 's07-plant-bar--on' : ''}`} />
          ))}
        </div>
      </article>

      {/* 14. This week (reconstructed cleanly without play overlay) */}
      <article className="s07-card" style={box(4, 2, 2, 1, 13)}>
        <div className="s07-top">
          <span />
          <span className="s07-label">This week</span>
        </div>
        <div className="s07-week-grid">
          {weekCells.map((state, idx) => (
            <button
              key={idx}
              type="button"
              aria-label={`Toggle habit cell ${idx + 1}`}
              className={`s07-week-cell ${
                state === 1 ? 's07-week-cell--dark' : state === 2 ? 's07-week-cell--blue' : ''
              }`}
              onClick={() =>
                setWeekCells((prev) => prev.map((v, i) => (i === idx ? (v + 1) % 3 : v)))
              }
            />
          ))}
        </div>
      </article>

      {/* 15. Heating */}
      <article className="s07-card" style={box(6, 2, 1, 1, 14)}>
        <div className="s07-top">
          <Thermometer size={10} strokeWidth={2.2} color="#111111" />
          <span className="s07-label">Heating</span>
        </div>
        <div className="s07-heat-val s07-num">{heatTemp.toFixed(1)}°</div>
        <div className="s07-heat-btns">
          <button
            type="button"
            className="s07-heat-btn s07-heat-btn--minus"
            onClick={() => setHeatTemp((t) => Math.max(15, +(t - 0.5).toFixed(1)))}
            aria-label="Decrease temperature"
          >
            −
          </button>
          <button
            type="button"
            className="s07-heat-btn s07-heat-btn--plus"
            onClick={() => setHeatTemp((t) => Math.min(30, +(t + 0.5).toFixed(1)))}
            aria-label="Increase temperature"
          >
            +
          </button>
        </div>
      </article>

      {/* 16. Budget left · December */}
      <article className="s07-card" style={box(7, 2, 2, 1, 15)}>
        <div className="s07-top">
          <span className="s07-label">Budget left · December</span>
          <span className="s07-budget-amt s07-num">
            <strong>$220</strong> of $500
          </span>
        </div>
        <div className="s07-budget-status">On track</div>
        <div className="s07-budget-ruler">
          <span className="s07-budget-ptr" />
          {Array.from({ length: 46 }, (_, i) => {
            const major = i % 9 === 0
            return (
              <span
                key={i}
                className={`s07-budget-tick ${i <= 26 ? 's07-budget-tick--on' : ''}`}
                style={{ height: major ? 12.5 : 8 }}
              />
            )
          })}
        </div>
        <div className="s07-budget-axis">
          <span>1 Dec</span>
          <span>31 Dec</span>
        </div>
      </article>

      {/* 17. Sleep */}
      <article className="s07-card s07-card--dark" style={box(0, 3, 2, 1, 16)}>
        <div className="s07-top">
          <span className="s07-label">Sleep</span>
          <span className="s07-label s07-num">23:40 – 07:04</span>
        </div>
        <div className="s07-sleep-val s07-num">7h 24m</div>
        <div className="s07-sleep-bars">
          {SLEEP_BARS.map(([h, rem], i) => (
            <span
              key={i}
              className={`s07-sleep-bar ${rem ? 's07-sleep-bar--rem' : ''}`}
              style={{ height: `${h}%`, '--i': i } as CSSProperties}
            />
          ))}
        </div>
      </article>

      {/* 18. Noise */}
      <article className="s07-card s07-card--dark" style={box(2, 3, 1, 1, 17)}>
        <div className="s07-label">Noise</div>
        <div>
          <div className="s07-noise-val s07-num">
            48<span className="s07-noise-unit">dB</span>
          </div>
          <div className="s07-muted">Quiet room</div>
        </div>
        <div className="s07-noise-bars">
          {NOISE_BARS.map((h, i) => (
            <span
              key={i}
              className={`s07-noise-bar ${i < 8 ? 's07-noise-bar--on' : ''}`}
              style={{ height: `${h}%`, '--i': i } as CSSProperties}
            />
          ))}
        </div>
      </article>

      {/* 19. Air quality */}
      <article className="s07-card" style={box(3, 3, 1, 1, 18)}>
        <div className="s07-label">Air quality</div>
        <div>
          <div className="s07-air-val s07-num">32</div>
          <div className="s07-air-status">Good</div>
        </div>
        <div className="s07-air-bars">
          {Array.from({ length: 10 }, (_, i) => (
            <span
              key={i}
              className={`s07-air-bar ${
                i < 3 ? 's07-air-bar--soft' : i === 3 ? 's07-air-bar--peak' : ''
              }`}
            />
          ))}
        </div>
      </article>

      {/* 20. Order #4821 */}
      <article className="s07-card" style={box(4, 3, 2, 1, 19)}>
        <div className="s07-top">
          <span className="s07-label" style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
            <Package size={9} strokeWidth={2.2} color="#111111" />
            Order #4821
          </span>
          <span className="s07-order-pill">Out for delivery</span>
        </div>
        <div className="s07-order-title s07-num">Arriving 16:40</div>
        <div>
          <div className="s07-order-track">
            <span className="s07-order-line-bg" />
            <span className="s07-order-line-fg" />
            <span className="s07-order-node" />
            <span className="s07-order-node" />
            <span className="s07-order-node s07-order-node--pulse" />
            <span className="s07-order-node s07-order-node--pending" />
          </div>
          <div className="s07-order-labels">
            <span>Ordered</span>
            <span>Packed</span>
            <span>On the way</span>
            <span>Delivered</span>
          </div>
        </div>
      </article>

      {/* 21. Spanish streak (blue tile) */}
      <article className="s07-card s07-card--blue" style={box(6, 3, 1, 1, 20)}>
        <div className="s07-top">
          <Flame size={10} fill="#ffffff" color="#ffffff" />
          <span className="s07-label">Spanish</span>
        </div>
        <div>
          <div className="s07-streak-val s07-num">45</div>
          <div className="s07-streak-sub">day streak</div>
          <div className="s07-streak-days">
            {Array.from({ length: 7 }, (_, i) => (
              <span key={i} className={`s07-streak-day ${i < 6 ? 's07-streak-day--on' : ''}`} />
            ))}
          </div>
        </div>
      </article>

      {/* 22. Storage */}
      <article className="s07-card" style={box(7, 3, 2, 1, 21)}>
        <div className="s07-top">
          <span className="s07-label">Storage</span>
          <span className="s07-budget-amt s07-num">
            <strong>168</strong> of 200 GB
          </span>
        </div>
        <div className="s07-storage-bar">
          <span className="s07-storage-seg" style={{ width: '34%', background: '#111111' }} />
          <span className="s07-storage-seg" style={{ width: '24%', background: '#245efe' }} />
          <span className="s07-storage-seg" style={{ width: '16%', background: '#94979e' }} />
          <span className="s07-storage-seg" style={{ width: '10%', background: '#cfd1d6' }} />
        </div>
        <div className="s07-storage-legend">
          <span className="s07-storage-item">
            <span className="s07-storage-dot" style={{ background: '#111111' }} />
            Photos
          </span>
          <span className="s07-storage-item">
            <span className="s07-storage-dot" style={{ background: '#245efe' }} />
            Videos
          </span>
          <span className="s07-storage-item">
            <span className="s07-storage-dot" style={{ background: '#94979e' }} />
            Apps
          </span>
          <span className="s07-storage-item">
            <span className="s07-storage-dot" style={{ background: '#cfd1d6' }} />
            Other
          </span>
        </div>
      </article>

      {/* 23. Bus 28 */}
      <article className="s07-card" style={box(0, 4, 1, 1, 22)}>
        <div className="s07-top">
          <Bus size={10} strokeWidth={2.2} color="#111111" />
          <span className="s07-bus-badge s07-num">28</span>
        </div>
        <div>
          <div className="s07-bus-val s07-num">
            3<span className="s07-bus-unit">min</span>
          </div>
          <div className="s07-bus-next">Next bus in 18 min</div>
        </div>
      </article>

      {/* 24. Call Ines */}
      <article className="s07-card s07-card--dark" style={box(1, 4, 1, 1, 23)}>
        <div className="s07-top">
          <Bell size={10} fill="#7d97f8" color="#7d97f8" className="s07-call-bell" />
        </div>
        <div>
          <div className="s07-call-title">Call Ines</div>
          <div className="s07-call-sub s07-num">15:30 · in 2h</div>
        </div>
      </article>

      {/* 25. Moon */}
      <article className="s07-card" style={box(2, 4, 1, 1, 24)}>
        <div className="s07-label">Moon</div>
        <div className="s07-moon-wrap">
          <svg width="36" height="36" viewBox="0 0 36 36" aria-hidden="true">
            <circle cx="18" cy="18" r="16.5" fill="#eceef0" />
            <path
              d="M 18 1.5 A 16.5 16.5 0 0 1 18 34.5 A 9.5 16.5 0 0 1 18 1.5 Z"
              fill="#111111"
            />
          </svg>
        </div>
        <div className="s07-moon-sub s07-num">Waxing · 62%</div>
      </article>

      {/* 26. Screen time */}
      <article className="s07-card" style={box(3, 4, 1, 1, 25)}>
        <div className="s07-label">Screen time</div>
        <div className="s07-screen-val s07-num">3h 12m</div>
        <div className="s07-screen-bars">
          {SCREEN_BARS.map((h, i) => (
            <span
              key={i}
              className={`s07-screen-bar ${i === SCREEN_BARS.length - 1 ? 's07-screen-bar--today' : ''}`}
              style={{ height: `${h}%` }}
            />
          ))}
        </div>
      </article>

      {/* 27. Card balance ($4,820.16) */}
      <article className="s07-card s07-card--dark" style={box(4, 4, 2, 1, 26)}>
        <div className="s07-top">
          <span className="s07-label s07-num">Everyday · ···· 2209</span>
          <button
            type="button"
            role="switch"
            aria-checked={showBalance}
            aria-label="Toggle balance visibility"
            className={`s07-toggle ${showBalance ? '' : 's07-toggle--off'}`}
            onClick={() => setShowBalance((v) => !v)}
          >
            <span className="s07-toggle-knob" />
          </button>
        </div>
        <div>
          <div className="s07-bal-val s07-num">{showBalance ? '$4,820.16' : '$••••••'}</div>
          <div className="s07-bal-last s07-num">Last: Coffee Lab -$4.80</div>
        </div>
      </article>

      {/* 28. Book: The Long Field */}
      <article className="s07-card s07-card--dark" style={box(6, 4, 1, 1, 27)}>
        <div className="s07-top">
          <BookOpen size={9.5} strokeWidth={2.1} color="#ffffff" />
          <span className="s07-label">Ch. 7</span>
        </div>
        <div>
          <div className="s07-book-title">The Long Field</div>
          <div className="s07-book-author">Anne Sørli</div>
          <div className="s07-book-meta s07-num">
            <span>22%</span>
            <span>2h left</span>
          </div>
          <div className="s07-book-ticks">
            {Array.from({ length: 18 }, (_, i) => (
              <span key={i} className={`s07-book-tick ${i < 4 ? 's07-book-tick--on' : ''}`} />
            ))}
          </div>
        </div>
      </article>

      {/* 29. Map route */}
      <article className="s07-card s07-map" style={box(7, 4, 2, 1, 28)}>
        <svg className="s07-map-svg" viewBox="0 0 173 82" aria-hidden="true">
          {/* Subtle map roads */}
          <path d="M 0 24 L 173 16" stroke="#f0f1f3" strokeWidth="4" fill="none" />
          <path d="M 52 0 L 66 82" stroke="#f0f1f3" strokeWidth="4" fill="none" />
          <path d="M 118 0 L 130 82" stroke="#f0f1f3" strokeWidth="3.5" fill="none" />
          <path d="M 0 60 L 173 56" stroke="#f0f1f3" strokeWidth="3.5" fill="none" />
          {/* Curved dashed route */}
          <path
            d="M 32 58 C 56 58, 62 34, 92 32 C 114 31, 124 28, 140 27"
            fill="none"
            stroke="#9a9da5"
            strokeWidth="1.8"
            strokeLinecap="round"
            className="s07-map-route"
          />
          {/* Origin dot */}
          <circle cx="32" cy="58" r="3" fill="#b4b7be" stroke="#ffffff" strokeWidth="1.5" />
          {/* Destination pin + halo */}
          <circle cx="140" cy="27" r="11" fill="rgb(68 118 250 / 16%)" className="s07-map-halo" />
          <circle cx="140" cy="27" r="6" fill="rgb(68 118 250 / 26%)" />
          <path
            d="M 140 16 C 136.5 16 134 18.6 134 21.8 C 134 25.8 140 31 140 31 C 140 31 146 25.8 146 21.8 C 146 18.6 143.5 16 140 16 Z"
            fill="#4777fa"
          />
          <circle cx="140" cy="21.6" r="2.2" fill="#ffffff" />
        </svg>
        <span className="s07-map-label">Home in 12 min</span>
      </article>
    </div>
  )
}
