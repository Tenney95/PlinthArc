import { useEffect, useState, type CSSProperties } from 'react'
import {
  ArrowUpRight, Bookmark, CalendarMinus2, Check, ChefHat, ChevronRight, CircleUserRound, Clock,
  Copy, Heart, Plus, Search, Share, Star,
} from 'lucide-react'
import type { GallerySetMeta, GallerySetProps } from '../../types'
import './style.css'

export const meta: GallerySetMeta = {
  id: 's01',
  title: '质感小组件 EXPLORE',
  source: '小红书 · 南街柿子「小组件设计」',
  ref: '/gallery/refs/s01.jpg',
  width: 1080,
  height: 1440,
  backdrop: '#f5f6fa',
  motion: [
    '入场：六张卡片按左右列交错上浮淡入（stagger 90ms，弹性缓出）。',
    '底部导航卡：点击五个图标切换选中态（黑色/灰色），New Project 胶囊悬停时加号旋转 90°、按下缩放。',
    '航班卡：航线弧线从起点绘制到中点，白色光点沿弧线循环飞行；点击 QZ 382 复制图标切换为对勾。',
    'Backpacking 卡：33% 从 0 计数上升；左上暖橙光晕缓慢呼吸；两张照片缓慢推拉；底部分页条每 4 秒自动轮播，可点击切换。',
    'Tennis 卡：环形进度弧绘入后轻微摆动（运行时加速旋转），网球轻微漂浮；点击 Start Now 开始 29:00 倒计时（再次点击暂停），底部图标可切换。',
    '卡路里卡：413 计数上升，橙色阶梯折线自左向右绘制，终点圆点脉冲；底部导航可选中，黑色 + 按钮点击旋转 45°。',
    '个人卡：Get in touch 胶囊表面有周期性光泽扫过，书签按钮点击切换填充，头像外圈柔光呼吸。',
    '悬停：所有卡片上浮 4px 并加深阴影；按钮按下缩放 0.96。尊重 prefers-reduced-motion。',
  ],
}

const v = (vars: Record<string, string | number>) => vars as CSSProperties

function useCountUp(target: number, duration: number, delay: number) {
  const [value, setValue] = useState(() =>
    typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches ? target : 0)
  useEffect(() => {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
    let raf = 0
    const start = performance.now() + delay
    const tick = (now: number) => {
      const t = Math.min(1, Math.max(0, (now - start) / duration))
      const eased = 1 - Math.pow(1 - t, 3)
      setValue(Math.round(target * eased))
      if (t < 1) raf = requestAnimationFrame(tick)
    }
    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
  }, [target, duration, delay])
  return value
}

/* ---------- Card 1: tab bar ---------- */
function LibraryIcon() {
  return <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round" strokeLinecap="round">
    <rect x="3.5" y="2.8" width="17" height="18.4" rx="3.2" />
    <path d="M9 2.8v8.4l3-2.2 3 2.2V2.8" />
    <path d="M7.5 16.8h9" />
  </svg>
}
function ChatsIcon() {
  return <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round" strokeLinecap="round">
    <path d="M10.4 18.6A8 8 0 1 1 18 8.3" />
    <path d="M10.4 18.6 4 20l1.2-4.4" />
    <circle cx="15.6" cy="15.2" r="5" />
    <path d="M20.6 15.2v5.2h-5" />
  </svg>
}
const tabs = [
  { label: 'Explore', icon: <Search size={21} strokeWidth={1.7} /> },
  { label: 'Favorites', icon: <Heart size={22} strokeWidth={1.5} /> },
  { label: 'Library', icon: <LibraryIcon /> },
  { label: 'Chats', icon: <ChatsIcon /> },
  { label: 'Account', icon: <CircleUserRound size={22} strokeWidth={1.5} /> },
]

function TabCard() {
  const [active, setActive] = useState(0)
  return <article className="s01-card s01-tabs" style={v({ '--n': 0 })}>
    <div className="s01-tabs-head" />
    <button type="button" className="s01-newproj">
      <span className="s01-newproj-plus"><Plus size={15} strokeWidth={2} /></span>
      <span>New Project</span>
    </button>
    {tabs.map((tab, i) => <button key={tab.label} type="button"
      className={`s01-tab${active === i ? ' is-active' : ''}`} style={v({ left: 11 + i * 62.8 })}
      onClick={() => setActive(i)}>
      <span className="s01-tab-icon">{tab.icon}</span>
      <span className="s01-tab-label">{tab.label}</span>
    </button>)}
  </article>
}

/* ---------- Card 2: flight ticket ---------- */
function AirAsiaMark() {
  return <svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true">
    <defs>
      <radialGradient id="s01-aa" cx="40%" cy="35%" r="70%">
        <stop offset="0" stopColor="#ff4a4a" /><stop offset="1" stopColor="#d9141c" />
      </radialGradient>
    </defs>
    <circle cx="12" cy="12" r="12" fill="url(#s01-aa)" />
    <text x="12" y="13.6" textAnchor="middle" fontSize="6.4" fontStyle="italic" fontWeight="700" fill="#fff"
      fontFamily="'Segoe Script','Segoe UI',cursive">AirAsia</text>
  </svg>
}

function FlightCard() {
  const [copied, setCopied] = useState(false)
  useEffect(() => {
    if (!copied) return
    const t = window.setTimeout(() => setCopied(false), 1600)
    return () => window.clearTimeout(t)
  }, [copied])
  return <article className="s01-card s01-flight" style={v({ '--n': 1 })}>
    <div className="s01-flight-bottom" />
    <span className="s01-fl-code" style={{ left: 23 }}>CGK</span>
    <span className="s01-fl-code" style={{ right: 26 }}>CNX</span>
    <span className="s01-fl-time" style={{ left: 22 }}>10.30</span>
    <span className="s01-fl-time" style={{ right: 26 }}>14.00</span>
    <span className="s01-fl-date" style={{ left: 22 }}>13 Oct ’25</span>
    <span className="s01-fl-date" style={{ right: 26 }}>13 Oct ’25</span>
    <svg className="s01-fl-arc" viewBox="0 0 372 192" width="372" height="192" aria-hidden="true">
      <defs>
        <linearGradient id="s01-arcg" x1="111" y1="0" x2="259" y2="0" gradientUnits="userSpaceOnUse">
          <stop offset="0" stopColor="#5d5e62" />
          <stop offset="0.5" stopColor="#d9d9dc" />
          <stop offset="0.5" stopColor="#77787c" />
          <stop offset="1" stopColor="#4c4d51" />
        </linearGradient>
      </defs>
      <path d="M111 65 Q185 31 259 65" fill="none" stroke="url(#s01-arcg)" strokeWidth="2.2" strokeLinecap="round" />
      <path className="s01-fl-progress" d="M111 65 Q185 31 259 65" fill="none" stroke="#f2f2f4" strokeWidth="2.2"
        strokeLinecap="round" pathLength="100" />
      <circle className="s01-fl-plane" r="2.4" fill="#fff">
        <animateMotion dur="4.2s" begin="1.2s" repeatCount="indefinite" path="M111 65 Q185 31 259 65"
          keyPoints="0;1" keyTimes="0;1" calcMode="spline" keySplines="0.45 0 0.55 1" />
      </circle>
    </svg>
    <span className="s01-fl-dur">3h 30m</span>
    <span className="s01-fl-logo"><AirAsiaMark /></span>
    <span className="s01-fl-air">Air Asia Indonesia</span>
    <span className="s01-fl-no">QZ 382</span>
    <button type="button" className={`s01-fl-copy${copied ? ' is-copied' : ''}`} onClick={() => setCopied(true)}
      aria-label="Copy flight number">
      {copied ? <Check size={15} strokeWidth={2.4} /> : <Copy size={15} strokeWidth={2} />}
    </button>
  </article>
}

/* ---------- Card 3: backpacking ---------- */
function Footprints() {
  return <svg viewBox="0 0 20 20" width="17" height="17" fill="#fff" aria-hidden="true">
    <ellipse cx="7" cy="7.2" rx="2.3" ry="3.6" />
    <ellipse cx="7" cy="13.2" rx="1.6" ry="1.5" />
    <ellipse cx="13" cy="6.6" rx="2.3" ry="3.6" />
    <ellipse cx="13" cy="12.6" rx="1.6" ry="1.5" />
  </svg>
}

function BackpackCard() {
  const pct = useCountUp(33, 1400, 450)
  const [page, setPage] = useState(0)
  return <article className="s01-card s01-bp" style={v({ '--n': 2 })}>
    <div className="s01-bp-glow" />
    <span className="s01-bp-icon"><Footprints /></span>
    <span className="s01-bp-tag">Backpacking</span>
    <button type="button" className="s01-bp-pill">Budget Travel <span className="s01-bp-caret">▾</span></button>
    <button type="button" className="s01-bp-go" aria-label="Open"><ArrowUpRight size={17} strokeWidth={1.4} /></button>
    <span className="s01-bp-num">{pct}%</span>
    <svg className="s01-bp-arrow" viewBox="0 0 14 14" width="14" height="14" aria-hidden="true">
      <path d="M1.5 12.5 12.5 1.5M4.5 1.5h8v8" fill="none" stroke="#fff" strokeWidth="1.4" strokeLinecap="round" />
    </svg>
    <h4 className="s01-bp-h">backpackers visit Southeast Asia</h4>
    <p className="s01-bp-p">every year to explore its rich culture and<br />beautiful landscapes.</p>
    <div className="s01-bp-photo" style={{ left: 29 }}><img src="/gallery/s01/trek-1.jpg" alt="" draggable={false} /></div>
    <div className="s01-bp-photo s01-bp-photo--b" style={{ left: 154 }}><img src="/gallery/s01/trek-2.jpg" alt="" draggable={false} /></div>
    <div className="s01-bp-dots">
      {Array.from({ length: 6 }, (_, i) => <button key={i} type="button" aria-label={`Page ${i + 1}`}
        className={`s01-bp-dot${page === i ? ' is-active' : ''}`}
        onClick={() => setPage(i)} onAnimationEnd={() => setPage((p) => (p === i ? (i + 1) % 6 : p))}><i /></button>)}
    </div>
  </article>
}

/* ---------- Card 4: tennis ---------- */
function HomeFilled({ size = 26, dash = false }: { size?: number; dash?: boolean }) {
  return <svg viewBox="0 0 26 27" width={size} height={size * 27 / 26} aria-hidden="true">
    <path d="M2 11.6c0-1.3.6-2.4 1.6-3.2L10.6 2.6a3.6 3.6 0 0 1 4.8 0l7 5.8c1 .8 1.6 1.9 1.6 3.2V22a4 4 0 0 1-4 4H6a4 4 0 0 1-4-4z" fill="currentColor" />
    <path d={dash ? 'M10.5 18.5h5' : 'M13 16.5v5'} stroke="#fff" strokeWidth="2" strokeLinecap="round" />
  </svg>
}

function AnalyzeIcon() {
  return <svg viewBox="0 0 24 24" width="23" height="23" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
    <rect x="2.8" y="2.8" width="18.4" height="18.4" rx="5" />
    <path d="m7 15 3.2-4.2 2.6 2.6L17 8.5" />
  </svg>
}

function TennisCard() {
  const [running, setRunning] = useState(false)
  const [left, setLeft] = useState(29 * 60)
  const [tab, setTab] = useState(0)
  useEffect(() => {
    if (!running) return
    const t = window.setInterval(() => setLeft((s) => (s > 0 ? s - 1 : 0)), 1000)
    return () => window.clearInterval(t)
  }, [running])
  const mm = String(Math.floor(left / 60)).padStart(2, '0')
  const ss = String(left % 60).padStart(2, '0')
  return <article className="s01-card s01-tn" style={v({ '--n': 3 })}>
    <div className="s01-tn-panel" />
    <span className="s01-tn-kicker">30 DAYS EXPERIMENT</span>
    <span className="s01-tn-title">{running ? `Tennis ${mm}:${ss}` : 'Tennis 29 mins'}</span>
    <p className="s01-tn-p">Improve cardiovascular<br />health and overall fitness.</p>
    <button type="button" className={`s01-tn-start${running ? ' is-running' : ''}`} onClick={() => setRunning((r) => !r)}>
      {running ? 'Pause' : 'Start Now'}
    </button>
    <svg className={`s01-tn-ring${running ? ' is-running' : ''}`} viewBox="0 0 120 120" width="120" height="120" aria-hidden="true">
      <circle cx="60" cy="60" r="53" fill="none" stroke="#ececec" strokeWidth="1" />
      <circle className="s01-tn-arc" cx="60" cy="60" r="53" fill="none" stroke="#1d1d1f" strokeWidth="1.6"
        strokeLinecap="round" pathLength="100" />
    </svg>
    <img className="s01-tn-ball" src="/gallery/s01/tennis-ball.png" alt="" draggable={false} />
    <button type="button" className={`s01-tn-nav${tab === 0 ? ' is-active' : ''}`} style={{ left: 30 }} onClick={() => setTab(0)}
      aria-label="Home"><HomeFilled /></button>
    <button type="button" className={`s01-tn-nav${tab === 1 ? ' is-active' : ''}`} style={{ left: 88 }} onClick={() => setTab(1)}
      aria-label="History"><Clock size={28} strokeWidth={2} /></button>
    <span className="s01-tn-tick" style={{ left: tab === 0 ? 44 : 103 }} />
    <button type="button" className="s01-tn-new">
      <span className="s01-tn-new-plus"><Plus size={15} strokeWidth={1.8} /></span>
      New Workout
    </button>
  </article>
}

/* ---------- Card 5: calories ---------- */
const chartPath = 'M30 143H40L45 150H51L58 159H76L80 157H94L97 153H103L111 162L120 158H141L152 152L162 155L172 164L176 167H183L188 172H201L208 180'

function CalorieCard() {
  const kcal = useCountUp(413, 1300, 500)
  const [nav, setNav] = useState(0)
  const [open, setOpen] = useState(false)
  const items = [
    { label: 'Home', x: 42, icon: <HomeFilled size={24} dash /> },
    { label: 'Analyze', x: 100, icon: <AnalyzeIcon /> },
    { label: 'Food', x: 233, icon: <ChefHat size={23} strokeWidth={1.6} /> },
    { label: 'Plans', x: 292, icon: <CalendarMinus2 size={22} strokeWidth={1.6} /> },
  ]
  return <article className="s01-card s01-cal" style={v({ '--n': 4 })}>
    <span className="s01-cal-date">October 20, 2025</span>
    <span className="s01-cal-hi">Welcome Back, Chloe</span>
    <img className="s01-cal-avatar" src="/gallery/s01/chloe-sm.jpg" alt="" draggable={false} />
    <div className="s01-cal-panel" />
    <span className="s01-cal-goal">Your Goal</span>
    <span className="s01-cal-kcal"><b>{kcal}</b> kcal</span>
    <button type="button" className="s01-cal-more" aria-label="More"><ChevronRight size={16} strokeWidth={2} /></button>
    <svg className="s01-cal-chart" viewBox="0 0 336 310" width="336" height="310" aria-hidden="true">
      <g className="s01-cal-ticks">
        {Array.from({ length: 47 }, (_, i) => <line key={i} x1={31 + i * 6} x2={31 + i * 6} y1="205" y2="210" />)}
      </g>
      <line x1="208" x2="208" y1="184" y2="210" stroke="#d6d6d8" strokeWidth="1" />
      <path className="s01-cal-band" d={chartPath} transform="translate(0 -1)" fill="none" stroke="#f7e0c8" strokeWidth="11"
        strokeLinejoin="round" pathLength="100" />
      <path className="s01-cal-line" d={chartPath} fill="none" stroke="#ec9234" strokeWidth="1.8" strokeLinejoin="round"
        pathLength="100" />
      <circle className="s01-cal-pulse" cx="208" cy="180" r="4" fill="#ef8f2c" />
      <circle className="s01-cal-dot" cx="208" cy="180" r="4" fill="#ef8f2c" />
    </svg>
    <span className="s01-cal-burn">burn 250<br />calorie left.</span>
    <span className="s01-cal-left">163 Kcal</span>
    {items.map((it, i) => <button key={it.label} type="button" className={`s01-cal-nav${nav === i ? ' is-active' : ''}`}
      style={{ left: it.x - 30 }} onClick={() => setNav(i)}>
      <span className="s01-cal-nav-ico">{it.icon}</span>
      <span className="s01-cal-nav-lbl">{it.label}</span>
    </button>)}
    <button type="button" className={`s01-cal-fab${open ? ' is-open' : ''}`} onClick={() => setOpen((o) => !o)} aria-label="Add">
      <Plus size={26} strokeWidth={1.8} />
    </button>
  </article>
}

/* ---------- Card 6: profile ---------- */
function ProfileCard() {
  const [saved, setSaved] = useState(false)
  return <article className="s01-card s01-pf" style={v({ '--n': 5 })}>
    <button type="button" className="s01-pf-share" aria-label="Share"><Share size={23} strokeWidth={1.7} /></button>
    <div className="s01-pf-avatar"><img src="/gallery/s01/chloe.jpg" alt="" draggable={false} /></div>
    <span className="s01-pf-name">Chloe Harrison</span>
    <span className="s01-pf-role">Product designer</span>
    <span className="s01-pf-tag" style={{ left: 31, width: 61 }}>Figma</span>
    <span className="s01-pf-tag" style={{ left: 98, width: 82 }}>UX Design</span>
    <div className="s01-pf-stat" style={{ left: 24 }}>
      <b><Star size={17} fill="#111" strokeWidth={1.2} /> 4.5</b><span>Rating</span>
    </div>
    <i className="s01-pf-div" style={{ left: 130 }} />
    <div className="s01-pf-stat" style={{ left: 137 }}><b>$15K+</b><span>Earned</span></div>
    <i className="s01-pf-div" style={{ left: 238 }} />
    <div className="s01-pf-stat" style={{ left: 242 }}><b>$80/hr</b><span>Rate</span></div>
    <button type="button" className="s01-pf-cta"><span>Get in touch</span></button>
    <button type="button" className={`s01-pf-save${saved ? ' is-saved' : ''}`} onClick={() => setSaved((s) => !s)} aria-label="Save">
      <Bookmark size={26} strokeWidth={1.9} fill={saved ? '#111' : 'none'} />
    </button>
  </article>
}

export default function S01WidgetsExplore(_: GallerySetProps) {
  return <div className="s01">
    <div className="s01-bg" />
    <i className="s01-guide s01-guide--v" style={{ left: 292 }} />
    <i className="s01-guide s01-guide--v" style={{ left: 721 }} />
    <i className="s01-guide s01-guide--h" style={{ top: 1226 }} />
    <TabCard />
    <FlightCard />
    <BackpackCard />
    <TennisCard />
    <CalorieCard />
    <ProfileCard />
  </div>
}
