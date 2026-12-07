import { useState, type CSSProperties } from 'react'
import { Share } from 'lucide-react'
import type { GallerySetMeta, GallerySetProps } from '../../types'
import './style.css'

export const meta: GallerySetMeta = {
  id: 's11',
  title: '卡片区 UI 设计九宫格',
  source: '居7s（UI设计）',
  ref: '/gallery/refs/s11.jpg',
  width: 1080,
  height: 1440,
  backdrop: '#f6f6f6',
  motion: [
    '入场：9 张卡片按列错峰轻盈上浮淡入（stagger 55ms，弹性缓出）。',
    'Bank Balance：Active 状态呼吸微光；点击两张紫色 VISA 卡可切换焦点并联动余额。',
    'Premium Banking：亮绿玻璃波浪表面周期性扫过光泽；右下角开关可点击切换隐私遮罩。',
    'Crypto Wallet：顶部四枚币种微幅浮动与光泽扫过，点击 Swap 旋转切换资产展示，点击 Send 反馈脉冲。',
    'The Lotus Reading Club：失焦古塔背景缓慢呼吸漂移；点击 Join the club 切换已加入状态，分享按钮可点击反馈。',
    'Taxi!：右侧招手小人手臂轻快摆动；点击 Taxi! 按钮切换叫车派单状态。',
    'Apple 职位卡：高光立体 Apply now 按钮周期扫光，点击切换已投递状态。',
    'Dune Messiah：顶部琥珀暖光呼吸，进度条金色光标闪烁；点击分段进度条可切换阅读进度与剩余页数。',
    'Photolab 信封：悬停或点击时信纸与两张冲洗照片自信封口优雅扇形滑出。',
    'NASA Apollo 11：登月画面缓慢推拉（Ken Burns），点击 Learn more 切换登月坐标与时间。',
  ],
}

const BANK_CARDS = [
  { id: '5432', whole: '$22,677', cents: '.45' },
  { id: '8774', whole: '$14,820', cents: '.90' },
] as const

const CRYPTO_ASSETS = [
  { whole: '$12,000', cents: '.00', delta: '+ $45.32' },
  { whole: '$12,045', cents: '.32', delta: '+ $90.64' },
  { whole: '$11,984', cents: '.10', delta: '+ $29.42' },
] as const

const DUNE_SEGMENTS = [24, 15, 25, 24, 13, 13, 25]

export default function S11CardZone({ replay }: GallerySetProps) {
  const [bankActive, setBankActive] = useState<0 | 1>(0)
  const [premPrivate, setPremPrivate] = useState(false)
  const [cryptoIdx, setCryptoIdx] = useState(0)
  const [cryptoSent, setCryptoSent] = useState(false)
  const [lotusJoined, setLotusJoined] = useState(false)
  const [lotusShared, setLotusShared] = useState(false)
  const [taxiBooked, setTaxiBooked] = useState(false)
  const [appleApplied, setAppleApplied] = useState(false)
  const [duneFilled, setDuneFilled] = useState(3)
  const [mailOpen, setMailOpen] = useState(false)
  const [nasaDetail, setNasaDetail] = useState(false)

  const bank = BANK_CARDS[bankActive]
  const crypto = CRYPTO_ASSETS[cryptoIdx]
  const duneLeft = Math.max(0, 740 - duneFilled * 73 - (duneFilled === 3 ? 1 : 0))

  return (
    <div className="s11" key={replay}>
      {/* 1. Bank Balance */}
      <article className="s11-card s11-bank" style={{ '--n': 0 } as CSSProperties}>
        <div className="s11-bank-head">
          <span className="s11-bank-label">Bank Balance</span>
          <span className="s11-bank-active">Active</span>
        </div>
        <div className="s11-bank-amount">
          <span>{bank.whole}</span>
          <span className="s11-bank-cents">{bank.cents}</span>
        </div>
        <div className="s11-bank-stack">
          <button
            type="button"
            className={`s11-visa s11-visa--top ${bankActive === 0 ? 'is-selected' : ''}`}
            onClick={() => setBankActive(0)}
            aria-label="Select card ending in 5432"
          >
            <span className="s11-visa-num">**** 5432</span>
            <span className="s11-visa-mark">VISA</span>
          </button>
          <button
            type="button"
            className={`s11-visa s11-visa--bot ${bankActive === 1 ? 'is-selected' : ''}`}
            onClick={() => setBankActive(1)}
            aria-label="Select card ending in 8774"
          >
            <span className="s11-visa-num">**** 8774</span>
            <span className="s11-visa-mark">VISA</span>
          </button>
        </div>
      </article>

      {/* 4. Premium Banking */}
      <article className="s11-card s11-premium" style={{ '--n': 1 } as CSSProperties}>
        <svg className="s11-prem-wave" viewBox="0 0 279 215" width="279" height="215" aria-hidden="true">
          <defs>
            <linearGradient id="s11-prem-grad" x1="0%" y1="0%" x2="100%" y2="85%">
              <stop offset="0%" stopColor="#65c422" />
              <stop offset="18%" stopColor="#b9ee38" />
              <stop offset="48%" stopColor="#8ed414" />
              <stop offset="78%" stopColor="#4aa114" />
              <stop offset="100%" stopColor="#266a0f" />
            </linearGradient>
            <linearGradient id="s11-prem-sheen" x1="15%" y1="0%" x2="55%" y2="100%">
              <stop offset="0%" stopColor="#ffffff" stopOpacity="0" />
              <stop offset="32%" stopColor="#f5ffd4" stopOpacity="0.58" />
              <stop offset="52%" stopColor="#ffffff" stopOpacity="0.16" />
              <stop offset="100%" stopColor="#ffffff" stopOpacity="0" />
            </linearGradient>
            <linearGradient id="s11-prem-ribbon" x1="0%" y1="0%" x2="100%" y2="0%">
              <stop offset="0%" stopColor="#84cf28" />
              <stop offset="50%" stopColor="#a0df30" />
              <stop offset="100%" stopColor="#77c324" />
            </linearGradient>
            <clipPath id="s11-prem-clip">
              <path d="M 32 7 H 247 A 25 25 0 0 1 272 32 V 78 A 28 28 0 0 1 244 106 H 158 C 138 106 128 77 104 77 H 35 A 28 28 0 0 1 7 49 V 32 A 25 25 0 0 1 32 7 Z" />
            </clipPath>
          </defs>
          <path
            d="M 32 7 H 247 A 25 25 0 0 1 272 32 V 78 A 28 28 0 0 1 244 106 H 158 C 138 106 128 77 104 77 H 35 A 28 28 0 0 1 7 49 V 32 A 25 25 0 0 1 32 7 Z"
            fill="url(#s11-prem-grad)"
          />
          <g clipPath="url(#s11-prem-clip)">
            <polygon points="10,-10 74,-10 128,125 60,125" fill="url(#s11-prem-sheen)" />
            <rect className="s11-prem-glint" x="-90" y="-10" width="76" height="140" fill="url(#s11-prem-sheen)" />
          </g>
          {/* Bottom lime-green curved ribbon */}
          <path
            d="M 0 162 C 2 184 18 197 42 197 H 237 C 261 197 277 184 279 162 V 172 C 276 194 259 205 237 205 H 42 C 20 205 3 194 0 172 Z"
            fill="url(#s11-prem-ribbon)"
          />
        </svg>

        <div className="s11-prem-circles" aria-hidden="true">
          <span className="s11-prem-c1" />
          <span className="s11-prem-c2" />
        </div>

        <div className="s11-prem-balance">
          <div className="s11-prem-amount">{premPrivate ? '$••.•••' : '$80.600'}</div>
          <div className="s11-prem-sub">TOTAL BALANCE</div>
        </div>

        <div className="s11-prem-copy">
          <h3>Premium Banking</h3>
          <p>For Exclusive Clients</p>
        </div>

        <button
          type="button"
          className={`s11-prem-toggle ${premPrivate ? 'is-off' : 'is-on'}`}
          onClick={() => setPremPrivate((v) => !v)}
          aria-pressed={!premPrivate}
          aria-label="Toggle balance visibility"
        >
          <span className="s11-prem-knob" />
        </button>
      </article>

      {/* 7. Crypto Wallet */}
      <article className="s11-card s11-crypto" style={{ '--n': 2 } as CSSProperties}>
        <div className="s11-crypto-screen">
          <span className="s11-crypto-dot s11-crypto-dot--tl" />
          <span className="s11-crypto-dot s11-crypto-dot--tr" />
          <span className="s11-crypto-dot s11-crypto-dot--bl" />
          <span className="s11-crypto-dot s11-crypto-dot--br" />

          <div className="s11-crypto-coins" aria-hidden="true">
            {/* BTC */}
            <span className="s11-coin s11-coin--btc" style={{ '--ci': 0 } as CSSProperties}>
              <svg viewBox="0 0 24 24" width="18" height="18">
                <text x="12" y="17.5" textAnchor="middle" fill="#fff" fontSize="16" fontWeight="800" transform="rotate(10 12 12)">₿</text>
              </svg>
            </span>
            {/* BNB */}
            <span className="s11-coin s11-coin--bnb" style={{ '--ci': 1 } as CSSProperties}>
              <svg viewBox="0 0 24 24" width="18" height="18" fill="#fff">
                <path d="M12 4.5 15.2 7.7 13.7 9.2 12 7.5 10.3 9.2 8.8 7.7 12 4.5Zm0 15-3.2-3.2 1.5-1.5 1.7 1.7 1.7-1.7 1.5 1.5L12 19.5ZM4.5 12l3.2-3.2 1.5 1.5L7.5 12l1.7 1.7-1.5 1.5L4.5 12Zm15 0-3.2 3.2-1.5-1.5 1.7-1.7-1.7-1.7 1.5-1.5 3.2 3.2ZM12 10.1 13.9 12 12 13.9 10.1 12 12 10.1Z" />
              </svg>
            </span>
            {/* USDC */}
            <span className="s11-coin s11-coin--usdc" style={{ '--ci': 2 } as CSSProperties}>
              <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="#fff" strokeWidth="1.6" strokeLinecap="round">
                <path d="M8.5 5.4A7.5 7.5 0 0 0 8.5 18.6" />
                <path d="M15.5 5.4A7.5 7.5 0 0 1 15.5 18.6" />
                <text x="12" y="16" textAnchor="middle" fill="#fff" stroke="none" fontSize="12" fontWeight="700">$</text>
              </svg>
            </span>
            {/* ETH */}
            <span className="s11-coin s11-coin--eth" style={{ '--ci': 3 } as CSSProperties}>
              <svg viewBox="0 0 24 24" width="18" height="18">
                <polygon points="12,3.5 6.8,12.2 12,15.2 17.2,12.2" fill="#fff" />
                <polygon points="12,16.4 6.8,13.4 12,20.5 17.2,13.4" fill="#d9deee" />
              </svg>
            </span>
          </div>

          <div className="s11-crypto-bal">
            <span className="s11-crypto-whole">{crypto.whole}</span>
            <span className="s11-crypto-cents">{crypto.cents}</span>
          </div>
          <div className="s11-crypto-delta">{cryptoSent ? 'Sent $250.00 ✓' : crypto.delta}</div>
        </div>

        <div className="s11-crypto-dock">
          <button
            type="button"
            className="s11-crypto-btn"
            onClick={() => {
              setCryptoSent(false)
              setCryptoIdx((i) => (i + 1) % CRYPTO_ASSETS.length)
            }}
          >
            <svg className="s11-crypto-swap-ico" viewBox="0 0 24 24" width="21" height="21" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
              <path d="M17 4v4h-4" />
              <path d="M4.6 10.5A7.5 7.5 0 0 1 16.5 6.8L17 8" />
              <path d="M7 20v-4h4" />
              <path d="M19.4 13.5A7.5 7.5 0 0 1 7.5 17.2L7 16" />
            </svg>
            <span>Swap</span>
          </button>
          <span className="s11-crypto-sep" aria-hidden="true" />
          <button
            type="button"
            className="s11-crypto-btn"
            onClick={() => setCryptoSent((v) => !v)}
          >
            <svg viewBox="0 0 24 24" width="21" height="21" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
              <path d="M12 16V5" />
              <path d="m7.5 9.5 4.5-4.5 4.5 4.5" />
              <path d="M6 19.5h12" />
            </svg>
            <span>Send</span>
          </button>
        </div>
      </article>

      {/* 2. The Lotus Reading Club */}
      <article className="s11-card s11-lotus" style={{ '--n': 3 } as CSSProperties}>
        <img className="s11-lotus-bg" src="/gallery/s11/lotus-bg.jpg" alt="" aria-hidden="true" />

        <div className="s11-lotus-date">
          <span className="s11-lotus-mon">NOV</span>
          <span className="s11-lotus-day">12</span>
          <span className="s11-lotus-wk">Wed</span>
        </div>

        <button
          type="button"
          className={`s11-lotus-share ${lotusShared ? 'is-shared' : ''}`}
          onClick={() => setLotusShared((v) => !v)}
          aria-label="Share reading club"
          title={lotusShared ? 'Link copied' : 'Share'}
        >
          <Share size={17} strokeWidth={1.9} />
        </button>

        <div className="s11-lotus-content">
          <h3>
            The Lotus
            <br />
            Reading Club
          </h3>
          <p>
            This month&apos;s pick: Klara and the Sun
            <br />
            by Kazuo Ishiguro
          </p>
        </div>

        <button
          type="button"
          className={`s11-lotus-cta ${lotusJoined ? 'is-joined' : ''}`}
          onClick={() => setLotusJoined((v) => !v)}
        >
          {lotusJoined ? 'Joined the club ✓' : 'Join the club'}
        </button>
      </article>

      {/* 5. Taxi! */}
      <article className="s11-card s11-taxi" style={{ '--n': 4 } as CSSProperties}>
        <div className="s11-taxi-cur">
          <span className="s11-taxi-nav" aria-hidden="true">
            <svg viewBox="0 0 16 16" width="11" height="11" fill="#ffcd02">
              <path d="M13.5 2.5 2.5 7.2l4.7 1.6 1.6 4.7 4.7-11Z" />
            </svg>
          </span>
          <span>Currently:</span>
        </div>

        <address className="s11-taxi-addr">
          111 Fifth Ave
          <br />
          New York,
          <br />
          NY 10003
        </address>

        <svg className="s11-taxi-man" viewBox="0 0 64 114" width="60" height="106" aria-hidden="true">
          <circle cx="38" cy="17" r="11" fill="#241e00" />
          {/* Raised waving arm */}
          <path
            className="s11-taxi-arm"
            d="M 28 38 L 15 29 C 12 27 11 24 11 19 V 8"
            fill="none"
            stroke="#241e00"
            strokeWidth="9"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          {/* Torso + right hanging arm + legs */}
          <path
            d="M 26 35 H 44 C 52 35 56 41 56 49 V 71"
            fill="none"
            stroke="#241e00"
            strokeWidth="9"
            strokeLinecap="round"
          />
          <rect x="26" y="34" width="23" height="39" rx="7" fill="#241e00" />
          <line x1="31" y1="68" x2="31" y2="105" stroke="#241e00" strokeWidth="9.5" strokeLinecap="round" />
          <line x1="44" y1="68" x2="44" y2="105" stroke="#241e00" strokeWidth="9.5" strokeLinecap="round" />
        </svg>

        <button
          type="button"
          className={`s11-taxi-btn ${taxiBooked ? 'is-booked' : ''}`}
          onClick={() => setTaxiBooked((v) => !v)}
        >
          {taxiBooked ? <span className="s11-taxi-eta">2 min away</span> : 'Taxi!'}
        </button>
      </article>

      {/* 8. Apple Job Card */}
      <article className="s11-card s11-apple" style={{ '--n': 5 } as CSSProperties}>
        <div className="s11-apple-top">
          <div className="s11-apple-logo" aria-hidden="true">
            <svg viewBox="0 0 24 24" width="20" height="20" fill="#f3f3f5">
              <path d="M16.37 12.68c-.02-2.16 1.76-3.2 1.84-3.25-1-1.46-2.56-1.66-3.11-1.68-1.32-.14-2.58.78-3.25.78-.67 0-1.71-.76-2.81-.74-1.45.02-2.79.84-3.53 2.14-1.51 2.62-.39 6.5 1.08 8.63.72 1.04 1.58 2.21 2.71 2.17 1.09-.04 1.5-.7 2.82-.7 1.32 0 1.69.7 2.84.68 1.17-.02 1.91-1.06 2.63-2.11.83-1.21 1.17-2.38 1.19-2.44-.03-.01-2.39-.92-2.41-3.48ZM14.24 6.26c.6-.72 1-1.73.89-2.74-.86.03-1.91.57-2.53 1.3-.55.64-1.04 1.67-.91 2.65.96.08 1.95-.49 2.55-1.21Z" />
            </svg>
          </div>
          <div className="s11-apple-cal">
            <span className="s11-apple-mon">JAN</span>
            <span className="s11-apple-day">14</span>
            <span className="s11-apple-wk">Mon</span>
          </div>
        </div>

        <div className="s11-apple-org">
          <strong>Apple</strong>
          <span>7 days ago</span>
        </div>
        <h3 className="s11-apple-role">Senior Design Engineer</h3>
        <div className="s11-apple-tags">
          <span>Full-time</span>
          <span>Hybrid mode</span>
        </div>

        <div className="s11-apple-meta">
          <div className="s11-apple-pay">
            <strong>$480k</strong>
            <span>/year</span>
          </div>
          <div className="s11-apple-loc">Bay area, CA</div>
        </div>

        <div className="s11-apple-div" />

        <button
          type="button"
          className={`s11-apple-apply ${appleApplied ? 'is-applied' : ''}`}
          onClick={() => setAppleApplied((v) => !v)}
        >
          <span>{appleApplied ? 'Applied ✓' : 'Apply now'}</span>
        </button>
      </article>

      {/* 3. Dune Messiah */}
      <article className="s11-card s11-dune" style={{ '--n': 6 } as CSSProperties}>
        <div className="s11-dune-badge" aria-hidden="true">
          <svg viewBox="0 0 18 18" width="12" height="12" fill="#f3f3f3">
            <rect x="2.5" y="3" width="2.8" height="12" rx="0.6" />
            <rect x="6.5" y="4.5" width="2.8" height="10.5" rx="0.6" />
            <rect x="11" y="3.2" width="2.8" height="11.8" rx="0.6" transform="rotate(-11 12.4 9)" />
          </svg>
        </div>

        <img className="s11-dune-cover" src="/gallery/s11/dune-cover.jpg" alt="Dune Messiah cover" />

        <div className="s11-dune-info">
          <h3>Dune Messiah</h3>
          <p>Frank Herbert • Science fiction • 1987</p>
        </div>

        <div className="s11-dune-bar" role="group" aria-label="Reading progress">
          <div className="s11-dune-segs">
            {DUNE_SEGMENTS.map((flex, idx) => {
              const filled = idx < duneFilled
              const isCursor = idx === duneFilled - 1
              return (
                <button
                  key={idx}
                  type="button"
                  className={`s11-dune-seg ${filled ? 'is-filled' : ''} ${isCursor ? 'is-cursor' : ''}`}
                  style={{ flexGrow: flex }}
                  onClick={() => setDuneFilled(idx + 1)}
                  aria-label={`Chapter ${idx + 1}`}
                />
              )
            })}
          </div>
          <span className="s11-dune-left">{duneLeft} left</span>
        </div>
      </article>

      {/* 6. Mail / Photolab */}
      <article
        className={`s11-card s11-mail ${mailOpen ? 'is-open' : ''}`}
        style={{ '--n': 7 } as CSSProperties}
        onClick={() => setMailOpen((v) => !v)}
      >
        <div className="s11-mail-pocket" />

        {/* Fanned photos & letter inside envelope */}
        <div className="s11-mail-inserts">
          <div className="s11-mail-photo s11-mail-photo--2">
            <img src="/gallery/s11/mail-photo2.jpg" alt="Photo scan 2" />
          </div>
          <div className="s11-mail-photo s11-mail-photo--1">
            <img src="/gallery/s11/mail-photo1.jpg" alt="Photo scan 1" />
          </div>
          <div className="s11-mail-letter">
            <div className="s11-mail-from">From:</div>
            <div className="s11-mail-sender">Photolab</div>
            <div className="s11-mail-subj">Re: Your scans</div>
            <div className="s11-mail-count">
              <svg viewBox="0 0 24 22" width="19" height="17" fill="none" stroke="#c3c4c7" strokeWidth="1.7" strokeLinejoin="round">
                <rect x="2" y="3" width="13" height="11" rx="2" transform="rotate(-8 8 8)" />
                <rect x="6" y="6" width="15" height="12" rx="2" fill="#fff" />
                <circle cx="11" cy="10.5" r="1.4" fill="#c3c4c7" stroke="none" />
                <path d="M8.5 16 12 12.5 14.5 15 17 13 19.5 16" fill="none" />
              </svg>
              <span>36</span>
            </div>
          </div>
        </div>

        {/* Front envelope flaps */}
        <svg className="s11-mail-env" viewBox="0 0 229 156" width="229" height="156" aria-hidden="true">
          <defs>
            <linearGradient id="s11-env-r" x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#ececed" />
              <stop offset="100%" stopColor="#d9dadc" />
            </linearGradient>
            <linearGradient id="s11-env-l" x1="0%" y1="0%" x2="80%" y2="100%">
              <stop offset="0%" stopColor="#f5f5f6" />
              <stop offset="55%" stopColor="#ececed" />
              <stop offset="100%" stopColor="#d8d9db" />
            </linearGradient>
            <clipPath id="s11-env-clip">
              <path d="M 0 18 C 0 8 8 3 16 8 L 114.5 67 L 213 8 C 221 3 229 8 229 18 V 131 A 25 25 0 0 1 204 156 H 25 A 25 25 0 0 1 0 131 Z" />
            </clipPath>
          </defs>
          <g clipPath="url(#s11-env-clip)">
            {/* Right flap base */}
            <path d="M 114.5 67 L 229 0 V 156 H 0 V 130 Z" fill="url(#s11-env-r)" />
            {/* Left overlapping flap */}
            <path d="M 0 0 L 166 98 L 229 156 H 0 Z" fill="url(#s11-env-l)" />
            {/* Crease lines */}
            <path d="M 114.5 67 L 229 0" stroke="#c3c5c8" strokeWidth="1.2" fill="none" />
            <path d="M 0 0 L 160 95" stroke="#c7c9cc" strokeWidth="1.2" fill="none" />
          </g>
        </svg>

        <div className="s11-mail-meta">
          <div className="s11-mail-time">Today, 3:45 pm</div>
          <div className="s11-mail-addr">arkady@icloud.com</div>
        </div>
      </article>

      {/* 9. NASA Apollo 11 */}
      <article className="s11-card s11-nasa" style={{ '--n': 8 } as CSSProperties}>
        <img className="s11-nasa-bg" src="/gallery/s11/nasa-apollo.jpg" alt="Apollo 11 lunar surface" />

        <div className="s11-nasa-top">
          {/* NASA worm wordmark */}
          <svg className="s11-nasa-worm" viewBox="0 0 82 22" width="46" height="12" fill="none" stroke="#ffffff" strokeWidth="3.2" strokeLinecap="round" strokeLinejoin="round" aria-label="NASA">
            <path d="M 3 19 V 5 C 3 3 5.5 3 6.5 4.8 L 15.5 17.5 C 16.5 19 19 18.8 19 17 V 3" />
            <path d="M 24 19 L 31 4 C 31.8 2.5 33.2 2.5 34 4 L 41 19" />
            <path d="M 59 5.5 C 58 3.5 55.5 3 52 3 C 48 3 45.5 4.8 45.5 7.2 C 45.5 9.6 48 10.6 52.5 11.2 C 57 11.8 59.5 12.8 59.5 15.5 C 59.5 18 56.5 19.2 52 19.2 C 48 19.2 45.5 18 44.8 16.5" />
            <path d="M 63 19 L 70 4 C 70.8 2.5 72.2 2.5 73 4 L 80 19" />
          </svg>
          <span className="s11-nasa-date">July 20, 1969</span>
        </div>

        <div className="s11-nasa-foot">
          <div className="s11-nasa-copy">
            <h3>Apollo 11</h3>
            <p>
              {nasaDetail ? (
                <>
                  Sea of Tranquility · 0°40&apos;N 23°28&apos;E
                  <br />
                  Lunar Module Eagle · 20:17 UTC
                </>
              ) : (
                <>
                  One small step for man, one giant
                  <br />
                  leap for mankind.
                </>
              )}
            </p>
          </div>
          <button
            type="button"
            className="s11-nasa-more"
            onClick={() => setNasaDetail((v) => !v)}
          >
            {nasaDetail ? 'Quote' : 'Learn more'}
          </button>
        </div>
      </article>
    </div>
  )
}
