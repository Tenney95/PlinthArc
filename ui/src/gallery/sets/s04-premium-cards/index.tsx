import { useEffect, useState } from 'react'
import type { CSSProperties } from 'react'
import {
  ALargeSmall, ArrowDown, ArrowUp, ChevronLeft, CircleArrowDown, Clock, Disc3, Ellipsis, Heart,
  Image as ImageIcon, Info, MapPin, MessageSquareMore, Mic, Pause, Play, Plus, Route, Send, SquarePlay,
  Star, Utensils, Droplets,
} from 'lucide-react'
import type { GallerySetMeta, GallerySetProps } from '../../types'
import './style.css'

export const meta: GallerySetMeta = {
  id: 's04',
  title: '高级卡片合集（钱包 / 早午餐 / 路线 / 音乐 / 社群）',
  source: '小红书 @苏火火《UI 设计 - 卡片设计》',
  ref: '/gallery/refs/s04.jpg',
  width: 1080,
  height: 1406,
  backdrop: '#181818',
  motion: [
    '入场：三列卡片按列/行交错上浮淡入（stagger 70ms，弹性缓出）。',
    '钱包卡：余额从 0 数字滚动到 $16,106.90；紫色面板顶部高光缓慢呼吸，头像悬停上浮；Receive/Send 按压缩放。',
    'Morning Brunch：食物插图轻微上下漂浮，悬停时整体放大一点。',
    '照片编辑卡：文字逐字打出，光标闪烁；Image / Video 分段可点击切换；发送按钮按压反馈。',
    'Montana 路线卡：路线草图描线绘制，终点圆点脉冲；难度进度条生长；心形收藏可切换。',
    'Where time softens：进度条与百分比从 0 增长到 70%，背景花朵缓慢旋转呼吸。',
    'Code Collective：心形可收藏，Join 点击切换为 Joined；成员胶囊悬停展开头像。',
    'Visual Designer：在线状态绿点脉冲，Get in Touch 悬停反色发光。',
    'Discover weekly：播放/暂停切换，播放时人像缓慢推近并出现均衡器律动；心形可点亮。',
    'Azure Coast Escape：海滩照片缓慢 Ken Burns 推移，悬停卡片抬升。',
    '红色播放器 Sailing：播放后唱片滑出并旋转，计时 0:01 → 0:15 循环推进；快进/后退可调整时间。',
    'Nelly 语音卡：点击播放后波形播放头前进、已播放波段着色，未播放波段轻微闪烁。',
    '悬停：卡片上浮 3px 并加深阴影；按钮按下 scale(0.96)；遵循 prefers-reduced-motion。',
  ],
}

const fmtMoney = (v: number) => v.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })

function useCountUp(target: number, duration: number, delay: number) {
  const [value, setValue] = useState(target)
  useEffect(() => {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) { setValue(target); return }
    let raf = 0
    const start = performance.now() + delay
    setValue(0)
    const tick = (now: number) => {
      const t = Math.min(1, Math.max(0, (now - start) / duration))
      setValue(target * (1 - Math.pow(1 - t, 3)))
      if (t < 1) raf = requestAnimationFrame(tick)
    }
    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
  }, [target, duration, delay])
  return value
}

const n = (i: number) => ({ '--n': i } as CSSProperties)

/* ---------------- Wallet ---------------- */
function Wallet() {
  const amount = useCountUp(16106.9, 1600, 350)
  return <article className="s04-card s04-wallet" style={n(0)}>
    <div className="s04-wallet-panel">
      <span className="s04-wallet-glow" />
      <img className="s04-wallet-aline" src="/gallery/s04/aline.jpg" alt="" />
      <span className="s04-wallet-name">Aline</span>
      <span className="s04-wallet-info"><Info size={9} strokeWidth={2} /></span>
      <span className="s04-wallet-pill">Recent Activity</span>
      <div className="s04-wallet-amount">$ {fmtMoney(amount)}</div>
    </div>
    {[0, 1, 2, 3].map((i) => <img key={i} className="s04-wallet-av" src={`/gallery/s04/wa-${i}.jpg`} alt="" style={{ left: [53, 88, 124, 159][i] } as CSSProperties} />)}
    <div className="s04-wallet-tx">
      <span className="s04-wallet-txlabel">Last transaction</span>
      <span className="s04-wallet-viewall">View all</span>
      <span className="s04-wallet-spot">
        <svg viewBox="0 0 24 24" width="12" height="12" aria-hidden="true">
          <path d="M5 6.5h14v3.2c0 4.6-3.1 8.3-7 8.3s-7-3.7-7-8.3z" fill="#e66aa8" />
          <path d="M8.2 9.6c2.4-.7 5.2-.5 7.6.6M8.8 12c2-.5 4.3-.3 6.3.5" stroke="#1a0c14" strokeWidth="1.3" fill="none" strokeLinecap="round" />
        </svg>
      </span>
      <span className="s04-wallet-txname">Spotify Premium</span>
      <span className="s04-wallet-txdate">Jan 17 · 20:12</span>
      <span className="s04-wallet-txamt">$90.00</span>
    </div>
    <button type="button" className="s04-wallet-btn s04-wallet-btn--recv">Receive <ArrowDown size={10} strokeWidth={2} /></button>
    <button type="button" className="s04-wallet-btn s04-wallet-btn--send">Send <ArrowUp size={10} strokeWidth={2} /></button>
  </article>
}

/* ---------------- Montana route ---------------- */
function Montana() {
  const [fav, setFav] = useState(false)
  return <article className="s04-card s04-mont" style={n(3)}>
    <div className="s04-mont-photo">
      <img src="/gallery/s04/montana.jpg" alt="" />
      <span className="s04-mont-shade" />
      <span className="s04-mont-popular">Popular</span>
      <button type="button" className={`s04-mont-fav${fav ? ' is-on' : ''}`} onClick={() => setFav(!fav)} aria-label="favourite">
        <Heart size={8} strokeWidth={2.2} />
      </button>
      <span className="s04-mont-title">Montana Tafada</span>
      <span className="s04-mont-loc"><MapPin size={6.5} strokeWidth={2} />Tenerife, Spain</span>
      <button type="button" className="s04-mont-start">Start Route <Send size={8} strokeWidth={1.8} /></button>
    </div>
    <div className="s04-mont-stat" style={{ left: 12 }}><b>3.9 km</b><span>Distance</span></div>
    <div className="s04-mont-stat" style={{ left: 52 }}><b>280 m</b><span>Elevation</span></div>
    <div className="s04-mont-stat" style={{ left: 91 }}><b>2h 15 m</b><span>Duration</span></div>
    <div className="s04-mont-bar"><i /></div>
    <span className="s04-mont-lvl">Easy Level</span>
    <div className="s04-mont-rate"><b>5.0 <Star size={7} fill="#f6c343" stroke="#f6c343" /></b><span>Rating</span></div>
    <div className="s04-mont-route">
      <svg viewBox="0 0 89 61" width="89" height="61" aria-hidden="true">
        <path className="s04-mont-path" pathLength={1}
          d="M14 54 L19 53 L18 46 L16 36 L17 28 L20 27 L22 29 L21 33 L20 38 L22 41 L26 39 L30 38 L33 36 L37 35 L40 32 L44 31 L47 28 L51 27 L54 25 L58 23 L61 22 L64 19 L67 18 L70 14 L72 13" />
        <circle cx="14" cy="54" r="2.2" fill="#1d1d1d" />
        <circle className="s04-mont-end" cx="72" cy="13" r="2.2" fill="#1d1d1d" />
      </svg>
    </div>
  </article>
}

/* ---------------- Visual Designer ---------------- */
function Designer() {
  return <article className="s04-card s04-des" style={n(6)}>
    <img className="s04-des-banner" src="/gallery/s04/designer-banner.jpg" alt="" />
    <img className="s04-des-avatar" src="/gallery/s04/designer-avatar.jpg" alt="" />
    <span className="s04-des-title">Visual Designer</span>
    <span className="s04-des-online"><i />Online</span>
    <span className="s04-des-desc">Crafting refined and timeless visual experiences</span>
    <div className="s04-des-stats">
      <div><b>4.9</b><span>raiting</span></div>
      <div><b>$12k</b><span>earned</span></div>
      <div><b>$35/hr</b><span>rate</span></div>
    </div>
    <button type="button" className="s04-des-btn">Get in Touch</button>
  </article>
}

/* ---------------- Morning Brunch ---------------- */
function Brunch() {
  return <article className="s04-card s04-brunch" style={n(1)}>
    <span className="s04-brunch-ago"><Clock size={11} strokeWidth={1.6} />1 day ago</span>
    <span className="s04-brunch-count"><Utensils size={10} strokeWidth={1.8} />21</span>
    <h3 className="s04-brunch-title">Morning Brunch</h3>
    <p className="s04-brunch-sub">A quiet start with simple pleasures.</p>
    <img className="s04-brunch-food" src="/gallery/s04/brunch-food.jpg" alt="" />
  </article>
}

/* ---------------- Lime progress ---------------- */
function Lime() {
  const pct = useCountUp(70, 1500, 700)
  return <article className="s04-card s04-lime" style={n(4)}>
    <svg className="s04-lime-flower" viewBox="-100 -100 200 200" width="230" height="230" aria-hidden="true">
      {[0, 1, 2, 3, 4, 5].map((i) => <ellipse key={i} cx="0" cy="-52" rx="30" ry="52" transform={`rotate(${i * 60 + 8})`} />)}
      <circle r="40" />
    </svg>
    <img className="s04-lime-avatars" src="/gallery/s04/lime-avatars.jpg" alt="" />
    <span className="s04-lime-pill">Freconce</span>
    <h3 className="s04-lime-title">Where time softens<br />and everything<br />feels lighter</h3>
    <span className="s04-lime-due">Due: 25 Oct</span>
    <span className="s04-lime-pct">{Math.round(pct)}%</span>
    <div className="s04-lime-bar"><i style={{ width: `${pct}%` }} /></div>
  </article>
}

/* ---------------- Discover weekly ---------------- */
function Discover() {
  const [playing, setPlaying] = useState(false)
  const [liked, setLiked] = useState(false)
  return <article className={`s04-card s04-disc${playing ? ' is-playing' : ''}`} style={n(7)}>
    <img className="s04-disc-photo" src="/gallery/s04/discover.jpg" alt="" />
    <h3 className="s04-disc-title">Discover weekly</h3>
    <p className="s04-disc-desc">The original slow instrumental<br />best palylists.</p>
    <button type="button" className="s04-disc-play" onClick={() => setPlaying(!playing)} aria-label="play">
      {playing ? <Pause size={17} fill="#0c6c9f" stroke="#0c6c9f" /> : <Play size={17} fill="#0c6c9f" stroke="#0c6c9f" />}
    </button>
    <button type="button" className={`s04-disc-ic${liked ? ' is-on' : ''}`} style={{ left: 95 }} onClick={() => setLiked(!liked)} aria-label="like">
      <Heart size={17} strokeWidth={1.8} />
    </button>
    <button type="button" className="s04-disc-ic" style={{ left: 139 }} aria-label="download"><CircleArrowDown size={17} strokeWidth={1.8} /></button>
    <button type="button" className="s04-disc-ic" style={{ left: 185 }} aria-label="more"><Ellipsis size={17} strokeWidth={2.6} /></button>
    <div className="s04-disc-eq" aria-hidden="true">{[0, 1, 2, 3].map((i) => <i key={i} style={{ '--i': i } as CSSProperties} />)}</div>
  </article>
}

/* ---------------- Red player ---------------- */
function RedPlayer() {
  const [playing, setPlaying] = useState(false)
  const [sec, setSec] = useState(1)
  useEffect(() => {
    if (!playing) return
    const id = window.setInterval(() => setSec((s) => (s >= 15 ? 0 : s + 1)), 1000)
    return () => window.clearInterval(id)
  }, [playing])
  return <article className={`s04-card s04-red${playing ? ' is-playing' : ''}`} style={n(10)}>
    <span className="s04-red-pill s04-red-back"><ChevronLeft size={9} strokeWidth={2} />Back</span>
    <span className="s04-red-pill s04-red-aa">A<small>a</small></span>
    <div className="s04-red-vinyl"><i /></div>
    <img className="s04-red-album" src="/gallery/s04/album.jpg" alt="" />
    <span className="s04-red-artist">Christopher Cross</span>
    <span className="s04-red-song">Sailing</span>
    <span className="s04-red-time">0:{String(sec).padStart(2, '0')} / 0:15</span>
    <div className="s04-red-ctrl">
      <button type="button" className="s04-red-skip is-dim" onClick={() => setSec((s) => Math.max(0, s - 5))} aria-label="rewind">
        <svg viewBox="0 0 16 10" width="13" height="8"><path d="M8 0v10L1 5zM15 0v10L8 5z" /></svg>
      </button>
      <button type="button" className="s04-red-pp" onClick={() => setPlaying(!playing)} aria-label="play">
        {playing
          ? <svg viewBox="0 0 10 12" width="10" height="12"><path d="M1 0h3v12H1zM6 0h3v12H6z" /></svg>
          : <svg viewBox="0 0 10 12" width="10" height="12"><path d="M0 0l10 6-10 6z" /></svg>}
      </button>
      <button type="button" className="s04-red-skip" onClick={() => setSec((s) => Math.min(15, s + 5))} aria-label="forward">
        <svg viewBox="0 0 16 10" width="13" height="8"><path d="M1 0v10l7-5zM8 0v10l7-5z" /></svg>
      </button>
    </div>
  </article>
}

/* ---------------- Composer ---------------- */
const COMPOSER_TEXT = 'Sun on my skin, breeze in my hair, just letting the world slow\ndown for a while...'
function Composer() {
  const [len, setLen] = useState(COMPOSER_TEXT.length)
  const [tab, setTab] = useState<'image' | 'video'>('video')
  useEffect(() => {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
    let i = 0
    setLen(0)
    let id = 0
    const t = window.setTimeout(() => {
      id = window.setInterval(() => { i += 1; setLen(i); if (i >= COMPOSER_TEXT.length) window.clearInterval(id) }, 28)
    }, 600)
    return () => { window.clearTimeout(t); window.clearInterval(id) }
  }, [])
  const [l1, l2] = COMPOSER_TEXT.slice(0, len).split('\n')
  return <article className="s04-card s04-comp" style={n(2)}>
    {[1, 2, 3].map((i) => <img key={i} className="s04-comp-photo" src={`/gallery/s04/comp-${i}.jpg`} alt="" style={{ left: [16, 90, 164][i - 1], '--k': i } as CSSProperties} />)}
    <p className="s04-comp-text">{l1}{l2 !== undefined && <><br />{l2}</>}<span className="s04-comp-caret" /></p>
    <div className="s04-comp-bar">
      <button type="button" className="s04-comp-btn" style={{ left: 7 }} aria-label="add"><Plus size={11} strokeWidth={2} /></button>
      <button type="button" className="s04-comp-btn" style={{ left: 42 }} aria-label="font"><ALargeSmall size={12} strokeWidth={1.8} /></button>
      <div className="s04-comp-seg">
        <i className={`s04-comp-thumb${tab === 'image' ? ' is-left' : ''}`} />
        <button type="button" className={tab === 'image' ? 'is-on' : ''} onClick={() => setTab('image')}><ImageIcon size={9} strokeWidth={1.8} />Image</button>
        <button type="button" className={tab === 'video' ? 'is-on' : ''} onClick={() => setTab('video')}><SquarePlay size={9} strokeWidth={1.8} />Video</button>
      </div>
      <span className="s04-comp-mic"><Mic size={12} strokeWidth={1.8} /></span>
      <button type="button" className="s04-comp-send" aria-label="send"><Send size={11} strokeWidth={1.8} /></button>
    </div>
  </article>
}

/* ---------------- Code Collective ---------------- */
function CodeCollective() {
  const [joined, setJoined] = useState(false)
  const [fav, setFav] = useState(false)
  return <article className="s04-card s04-code" style={n(5)}>
    <img className="s04-code-avatar" src="/gallery/s04/code-avatar.jpg" alt="" />
    <div className="s04-code-members">
      <img src="/gallery/s04/code-members.jpg" alt="" />
      <span>3.40 members</span>
    </div>
    <h3 className="s04-code-title">Code Collective</h3>
    <p className="s04-code-desc">Where developers connect, refine their craft, and<br />prepare for meaningful opportunities.</p>
    <button type="button" className={`s04-code-heart${fav ? ' is-on' : ''}`} onClick={() => setFav(!fav)} aria-label="favourite"><Heart size={14} strokeWidth={1.7} /></button>
    <button type="button" className="s04-code-explore">Explore</button>
    <button type="button" className={`s04-code-join${joined ? ' is-on' : ''}`} onClick={() => setJoined(!joined)}>{joined ? 'Joined ✓' : 'Join'}</button>
  </article>
}

/* ---------------- Azure ---------------- */
function Azure() {
  return <article className="s04-card s04-az" style={n(8)}>
    <div className="s04-az-photo"><img src="/gallery/s04/azure.jpg" alt="" /></div>
    <h3 className="s04-az-title">Azure Coast Escape</h3>
    <p className="s04-az-sub">Maldives, Indian Ocean</p>
    <img className="s04-az-avatars" src="/gallery/s04/azure-avatars.jpg" alt="" />
    <div className="s04-az-chips">
      <span><Route size={7} strokeWidth={2} />12 km coastal route</span>
      <i />
      <span><Droplets size={7} strokeWidth={2} />78% humidity</span>
    </div>
  </article>
}

/* ---------------- Nelly voice ---------------- */
const BARS = Array.from({ length: 76 }, (_, i) => {
  const s = Math.sin(i * 12.9898) * 43758.5453
  const r = s - Math.floor(s)
  const base = i % 4 === 1 ? 0.95 : i % 3 === 0 ? 0.35 : 0.6
  return Math.round(7 + (base * 0.7 + r * 0.3) * 19)
})
const PLAYED_AT = 24
function Nelly() {
  const [playing, setPlaying] = useState(false)
  const [pos, setPos] = useState(PLAYED_AT)
  useEffect(() => {
    if (!playing) return
    const id = window.setInterval(() => setPos((p) => (p >= BARS.length ? 0 : p + 1)), 110)
    return () => window.clearInterval(id)
  }, [playing])
  return <article className={`s04-card s04-nelly${playing ? ' is-playing' : ''}`} style={n(11)}>
    <img className="s04-nelly-avatar" src="/gallery/s04/nelly.jpg" alt="" />
    <span className="s04-nelly-name">Nelly</span>
    <span className="s04-nelly-ago">1hr ago</span>
    <span className="s04-nelly-more"><Ellipsis size={16} strokeWidth={3} /></span>
    <button type="button" className="s04-nelly-play" onClick={() => setPlaying(!playing)} aria-label="play">
      {playing ? <Pause size={10} strokeWidth={2} /> : <Play size={10} strokeWidth={1.8} />}
    </button>
    <svg className="s04-nelly-wave" viewBox="0 0 250 36" width="250" height="36" aria-hidden="true">
      {BARS.map((h, i) => <rect key={i} x={i * 3.22} y={18 - h / 2} width="1.25" height={h} rx="0.6"
        className={i < pos ? 'is-played' : ''} style={{ '--i': i } as CSSProperties} />)}
      <rect className="s04-nelly-head" x={pos * 3.22 - 1.6} y="1" width="1.6" height="34" rx="0.8" />
    </svg>
    <span className="s04-nelly-stat" style={{ left: 20 }}><MessageSquareMore size={14} strokeWidth={1.5} /><b>50.1k</b></span>
    <span className="s04-nelly-stat" style={{ left: 107 }}><Heart size={14} strokeWidth={1.5} /><b>24.1k</b></span>
    <span className="s04-nelly-stat" style={{ left: 192 }}><Disc3 size={14} strokeWidth={1.5} /><b>8.6k</b></span>
  </article>
}

export default function S04PremiumCards(_: GallerySetProps) {
  return <div className="s04">
    <Wallet />
    <Montana />
    <Designer />
    <Brunch />
    <Lime />
    <Discover />
    <RedPlayer />
    <Composer />
    <CodeCollective />
    <Azure />
    <Nelly />
  </div>
}
