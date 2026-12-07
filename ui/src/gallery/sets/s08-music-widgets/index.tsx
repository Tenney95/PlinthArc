import { useEffect, useState, type CSSProperties } from 'react'
import type { GallerySetMeta, GallerySetProps } from '../../types'
import './style.css'

export const meta: GallerySetMeta = {
  id: 's08',
  title: '简约不简单的音乐组件',
  source: '酸得溜儿',
  ref: '/gallery/refs/s08.jpg',
  width: 1080,
  height: 1440,
  backdrop: '#000000',
  motion: [
    '入场：10 张音乐与协作卡片按列序交错上浮淡入（stagger 55ms），支持重播。',
    'Emily Carter 播放器：天空云层缓慢漂移；支持点赞、播放/暂停与底部四标签切换。',
    '08 Mar. 音乐语录卡：右上角音符轻盈摆动；点击播放按钮可驱动底部黑胶缩略图旋转。',
    'Kickoff Ongoing 会议卡：Ongoing 徽章柔和脉冲，两位发言人头像角标声波实时跳动；支持点击 Join now 加入/退出。',
    'Charlie Puth 专辑卡：暖色金属边框光泽缓慢扫过，悬停时人像微放大。',
    'Still With You 播放卡：点击 Pause/Play 切换播放状态，播放时音符轻弹。',
    'Today 日程卡：点击日程项切换紫色高亮焦点，底部点阵加号柔和呼吸。',
    'Cool breeze 歌单卡：点击青柠播放键切换播放并激活耳机紫光呼吸，支持收藏心形切换。',
    'Hackney Diamond 黑胶卡：黑胶唱片匀速旋转，点击播放/暂停时唱臂随之抬起/落针，支持切歌。',
    'SPOTIFY > RAP-200A 终端卡：顶部点阵屏微光扫频，左侧金属转盘旋转，右侧紫色进度条与 04:38 计时实时推进且可点击拖动。',
    'Memories 文件夹黑胶卡：顶部黑胶与橙色晶面盘心缓慢旋转，左侧五条声波律动，点击卡片可启停旋转。',
  ],
}

/* 5x7 dot-matrix glyphs for "SPOTIFY > RAP-200A" */
const GLYPHS: Record<string, string[]> = {
  S: ['01110', '10001', '10000', '01110', '00001', '10001', '01110'],
  P: ['11110', '10001', '10001', '11110', '10000', '10000', '10000'],
  O: ['01110', '10001', '10001', '10001', '10001', '10001', '01110'],
  T: ['11111', '00100', '00100', '00100', '00100', '00100', '00100'],
  I: ['01110', '00100', '00100', '00100', '00100', '00100', '01110'],
  F: ['11111', '10000', '10000', '11110', '10000', '10000', '10000'],
  Y: ['10001', '10001', '01010', '00100', '00100', '00100', '00100'],
  '>': ['00000', '01000', '00100', '00010', '00100', '01000', '00000'],
  R: ['11110', '10001', '10001', '11110', '10100', '10010', '10001'],
  A: ['01110', '10001', '10001', '11111', '10001', '10001', '10001'],
  '-': ['00000', '00000', '00000', '11111', '00000', '00000', '00000'],
  '2': ['01110', '10001', '00001', '00110', '01000', '10000', '11111'],
  '0': ['01110', '10011', '10101', '10101', '11001', '10001', '01110'],
  ' ': ['000', '000', '000', '000', '000', '000', '000'],
}

function DotMatrixBanner({ text }: { text: string }) {
  const cols: number[][] = []
  for (let i = 0; i < text.length; i++) {
    const ch = text[i]
    const g = GLYPHS[ch] ?? GLYPHS[' ']
    const w = g[0].length
    for (let x = 0; x < w; x++) {
      const col: number[] = []
      for (let y = 0; y < 7; y++) col.push(g[y][x] === '1' ? 1 : 0)
      cols.push(col)
    }
    if (i < text.length - 1) cols.push([0, 0, 0, 0, 0, 0, 0])
  }
  const pitch = 2.68
  const r = 0.92
  const width = cols.length * pitch
  const height = 7 * pitch

  return (
    <svg
      className="s08-dotmatrix"
      viewBox={`0 0 ${width.toFixed(1)} ${height.toFixed(1)}`}
      aria-label={text}
    >
      {cols.map((col, cx) =>
        col.map((on, cy) => (
          <circle
            key={`${cx}-${cy}`}
            cx={(cx * pitch + pitch / 2).toFixed(2)}
            cy={(cy * pitch + pitch / 2).toFixed(2)}
            r={r}
            className={on ? 's08-dm-on' : 's08-dm-off'}
            style={on ? ({ '--col': cx } as CSSProperties) : undefined}
          />
        )),
      )}
    </svg>
  )
}

function formatTime(sec: number) {
  const m = Math.floor(sec / 60)
  const s = Math.floor(sec % 60)
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`
}

export default function S08MusicWidgets({ replay }: GallerySetProps) {
  /* Card 1: Emily Carter */
  const [emilyLiked, setEmilyLiked] = useState(false)
  const [emilyPlaying, setEmilyPlaying] = useState(true)
  const [emilyTab, setEmilyTab] = useState<'Home' | 'Search' | 'Library' | 'Radio'>('Home')

  /* Card 2: 08 Mar. Quote */
  const [quotePlaying, setQuotePlaying] = useState(false)

  /* Card 3: Kickoff Ongoing */
  const [joined, setJoined] = useState(false)

  /* Card 5: Still With You */
  const [stillPlaying, setStillPlaying] = useState(true)

  /* Card 6: Today */
  const [activeMeeting, setActiveMeeting] = useState<0 | 1>(0)

  /* Card 7: Cool breeze */
  const [coolPlaying, setCoolPlaying] = useState(false)
  const [coolLiked, setCoolLiked] = useState(false)

  /* Card 8: Hackney Diamond Vinyl */
  const [hackneyPlaying, setHackneyPlaying] = useState(true)

  /* Card 9: Spotify RAP-200A */
  const totalSec = 329 // 05:29
  const [spSec, setSpSec] = useState(278) // 04:38
  const [spPlaying, setSpPlaying] = useState(true)

  /* Card 10: Memories */
  const [memoriesPlaying, setMemoriesPlaying] = useState(true)

  useEffect(() => {
    if (!spPlaying) return
    const id = window.setInterval(() => {
      setSpSec((prev) => (prev >= totalSec ? 0 : prev + 1))
    }, 1000)
    return () => window.clearInterval(id)
  }, [spPlaying])

  const spProgress = Math.min(100, Math.max(0, (spSec / totalSec) * 100))

  return (
    <div className="s08" key={replay}>
      {/* 1. Emily Carter sky-blue player */}
      <article className="s08-card s08-emily" style={{ '--n': 0 } as CSSProperties}>
        <div className="s08-emily-sky" aria-hidden="true">
          <div className="s08-cloud s08-cloud--1" />
          <div className="s08-cloud s08-cloud--2" />
        </div>

        <header className="s08-emily-top">
          <button type="button" className="s08-glass-pill s08-emily-back">
            <svg viewBox="0 0 12 12" width="10" height="10" aria-hidden="true">
              <path d="M7.5 2.2 3.8 6l3.7 3.8" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
            <span>Back</span>
          </button>
          <div className="s08-emily-actions">
            <button type="button" className="s08-glass-icon" aria-label="Share">
              <svg viewBox="0 0 18 18" width="14" height="14" aria-hidden="true">
                <path d="M9 11V3.5M9 3.5 6.4 6M9 3.5 11.6 6" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" />
                <path d="M4.5 8.5v5a1.5 1.5 0 0 0 1.5 1.5h6a1.5 1.5 0 0 0 1.5-1.5v-5" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />
              </svg>
            </button>
            <button
              type="button"
              className={`s08-glass-icon${emilyLiked ? ' is-liked' : ''}`}
              aria-label="Favorite"
              onClick={() => setEmilyLiked((v) => !v)}
            >
              <svg viewBox="0 0 18 18" width="14" height="14" aria-hidden="true">
                <path
                  d="M9 14.8s-5.2-3.2-5.2-7a3.1 3.1 0 0 1 5.2-2.2A3.1 3.1 0 0 1 14.2 7.8c0 3.8-5.2 7-5.2 7Z"
                  fill={emilyLiked ? '#ff4d6d' : 'none'}
                  stroke={emilyLiked ? '#ff4d6d' : 'currentColor'}
                  strokeWidth="1.4"
                  strokeLinejoin="round"
                />
              </svg>
            </button>
          </div>
        </header>

        <div className="s08-emily-hero">
          <img className="s08-emily-album" src="/gallery/s08/emily-album.png" alt="Nothing Was The Same" />
          <div className="s08-emily-meta">
            <h3>Emily Carter</h3>
            <p className="s08-emily-desc">
              Just wanted to follow up on the designs we discussed yesterday...
            </p>
            <p className="s08-emily-sub">Album · 2013 · 16 Songs</p>
          </div>
          <button
            type="button"
            className="s08-emily-play"
            aria-label={emilyPlaying ? 'Pause' : 'Play'}
            onClick={() => setEmilyPlaying((v) => !v)}
          >
            {emilyPlaying ? (
              <svg viewBox="0 0 14 14" width="12" height="12" aria-hidden="true">
                <path d="M4.2 2.6 11.4 7l-7.2 4.4V2.6Z" fill="currentColor" />
              </svg>
            ) : (
              <svg viewBox="0 0 14 14" width="12" height="12" aria-hidden="true">
                <rect x="3.5" y="2.8" width="2.4" height="8.4" rx="0.8" fill="currentColor" />
                <rect x="8.1" y="2.8" width="2.4" height="8.4" rx="0.8" fill="currentColor" />
              </svg>
            )}
          </button>
        </div>

        <div className="s08-emily-track">
          <span className="s08-emily-idx">1</span>
          <div className="s08-emily-tinfo">
            <div className="s08-emily-tname">Tuscan Leather</div>
            <div className="s08-emily-tartist">
              <span className="s08-explicit">E</span>
              <span>Drake</span>
            </div>
          </div>
          <span className="s08-emily-plays">127,634,627</span>
          <span className="s08-emily-dur">6:06</span>
        </div>

        <div className="s08-emily-mini">
          <img className="s08-emily-mini-img" src="/gallery/s08/emily-mini.png" alt="Keep the family close" />
          <div className="s08-emily-mini-txt">
            <div className="s08-emily-mini-title">Keep the family close</div>
            <div className="s08-emily-mini-artist">Drake</div>
          </div>
          <button
            type="button"
            className="s08-emily-mini-btn"
            aria-label={emilyPlaying ? 'Pause' : 'Play'}
            onClick={() => setEmilyPlaying((v) => !v)}
          >
            {emilyPlaying ? (
              <svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true">
                <rect x="3.5" y="2.5" width="3.2" height="11" rx="1.2" fill="currentColor" />
                <rect x="9.3" y="2.5" width="3.2" height="11" rx="1.2" fill="currentColor" />
              </svg>
            ) : (
              <svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true">
                <path d="M4.2 2.5 13 8l-8.8 5.5V2.5Z" fill="currentColor" />
              </svg>
            )}
          </button>
          <button type="button" className="s08-emily-mini-btn" aria-label="Next">
            <svg viewBox="0 0 18 16" width="16" height="14" aria-hidden="true">
              <path d="M2.2 3.2 9.4 8l-7.2 4.8V3.2ZM9.4 3.2 16.6 8l-7.2 4.8V3.2Z" fill="currentColor" />
            </svg>
          </button>
        </div>

        <nav className="s08-emily-tabs" aria-label="Navigation">
          {(['Home', 'Search', 'Library', 'Radio'] as const).map((tab) => {
            const active = emilyTab === tab
            return (
              <button
                key={tab}
                type="button"
                className={`s08-emily-tab${active ? ' is-active' : ''}`}
                onClick={() => setEmilyTab(tab)}
              >
                {tab === 'Home' && (
                  <svg viewBox="0 0 20 20" width="18" height="18" aria-hidden="true">
                    <path
                      d="M3.5 9.2 10 3.8l6.5 5.4v6.8a1 1 0 0 1-1 1h-3.6v-4.2H8.1V17H4.5a1 1 0 0 1-1-1V9.2Z"
                      fill={active ? 'currentColor' : 'none'}
                      stroke="currentColor"
                      strokeWidth="1.5"
                      strokeLinejoin="round"
                    />
                  </svg>
                )}
                {tab === 'Search' && (
                  <svg viewBox="0 0 20 20" width="18" height="18" aria-hidden="true">
                    <circle cx="9" cy="9" r="5.5" fill="none" stroke="currentColor" strokeWidth="1.5" />
                    <path d="m13.2 13.2 3.4 3.4" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
                  </svg>
                )}
                {tab === 'Library' && (
                  <svg viewBox="0 0 20 20" width="18" height="18" aria-hidden="true">
                    <rect x="4" y="7.5" width="12" height="9" rx="1.8" fill="none" stroke="currentColor" strokeWidth="1.4" />
                    <path d="M6.2 5.2h7.6M7.8 3h4.4" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />
                  </svg>
                )}
                {tab === 'Radio' && (
                  <svg viewBox="0 0 20 20" width="18" height="18" aria-hidden="true">
                    <rect x="3.5" y="7" width="13" height="9.2" rx="2" fill="none" stroke="currentColor" strokeWidth="1.4" />
                    <path d="m6.5 7 5.5-3.2" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />
                    <circle cx="7.5" cy="11.6" r="1.7" fill="none" stroke="currentColor" strokeWidth="1.3" />
                    <path d="M11.6 10.4h2.6M11.6 12.8h2.6" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" />
                  </svg>
                )}
                <span>{tab}</span>
              </button>
            )
          })}
        </nav>
      </article>

      {/* 2. 08 Mar. Quote card */}
      <article className="s08-card s08-quote" style={{ '--n': 1 } as CSSProperties}>
        <header className="s08-quote-head">
          <div className="s08-quote-date">
            <span className="s08-quote-day">08</span>
            <span className="s08-quote-mon">Mar.</span>
          </div>
          <svg className="s08-quote-note" viewBox="0 0 36 36" width="32" height="32" aria-hidden="true">
            <path
              d="M20.5 7.5v15.2a6.4 6.4 0 1 1-4-5.9V5.8l11.5 2.7v4.2l-7.5-1.8Z"
              fill="none"
              stroke="#e42964"
              strokeWidth="4.2"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
        </header>

        <div className="s08-quote-body">
          <span className="s08-quote-mark" aria-hidden="true">“</span>
          <p>
            A rolling stone gathers no moss, yet it can roll for sixty years and still hold its head high.
          </p>
        </div>

        <footer className="s08-quote-foot">
          <img
            className={`s08-quote-disc${quotePlaying ? ' is-spinning' : ''}`}
            src="/gallery/s08/quote-disc.png"
            alt="Hackney Diamonds"
          />
          <span className="s08-quote-song">Hackney Diamond...</span>
          <button
            type="button"
            className="s08-quote-play"
            aria-label={quotePlaying ? 'Pause' : 'Play'}
            onClick={() => setQuotePlaying((v) => !v)}
          >
            {quotePlaying ? (
              <svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true">
                <rect x="3" y="2.5" width="3.5" height="11" rx="1" fill="currentColor" />
                <rect x="9.5" y="2.5" width="3.5" height="11" rx="1" fill="currentColor" />
              </svg>
            ) : (
              <svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true">
                <path d="M3.5 2.2 13.8 8 3.5 13.8V2.2Z" fill="currentColor" />
              </svg>
            )}
          </button>
        </footer>
      </article>

      {/* 3. Kickoff Ongoing */}
      <article className="s08-card s08-kickoff" style={{ '--n': 2 } as CSSProperties}>
        <header className="s08-kickoff-head">
          <span className="s08-kickoff-title">Kickoff</span>
          <span className="s08-kickoff-badge">Ongoing</span>
        </header>

        <div className="s08-kickoff-grid">
          <div className="s08-av-wrap">
            <img className="s08-av" src="/gallery/s08/kickoff-av1.png" alt="Participant 1" />
          </div>
          <div className="s08-av-wrap">
            <img className="s08-av" src="/gallery/s08/kickoff-av2.png" alt="Participant 2" />
            <span className="s08-mic-badge" aria-label="Speaking">
              <i /><i /><i /><i /><i />
            </span>
          </div>
          <div className="s08-av-wrap">
            <img className="s08-av" src="/gallery/s08/kickoff-av3.png" alt="Participant 3" />
            <span className="s08-mic-badge s08-mic-badge--alt" aria-label="Speaking">
              <i /><i /><i /><i /><i />
            </span>
          </div>
          <div className="s08-av-wrap">
            <img className="s08-av" src="/gallery/s08/kickoff-av4.png" alt="Participant 4" />
          </div>
        </div>

        <button
          type="button"
          className={`s08-kickoff-btn${joined ? ' is-joined' : ''}`}
          onClick={() => setJoined((v) => !v)}
        >
          {joined ? 'Joined ✓' : 'Join now'}
        </button>
      </article>

      {/* 4. Charlie Puth - How Long */}
      <article className="s08-card s08-charlie" style={{ '--n': 3 } as CSSProperties}>
        <div className="s08-charlie-frame">
          <img className="s08-charlie-img" src="/gallery/s08/charlie-cover.png" alt="Charlie Puth Voicenotes" />
        </div>
        <div className="s08-charlie-copy">
          <h3>Charlie Puth</h3>
          <p>How Long</p>
        </div>
      </article>

      {/* 5. NOW PLAYING Still With You */}
      <article className={`s08-card s08-still${stillPlaying ? ' is-playing' : ''}`} style={{ '--n': 4 } as CSSProperties}>
        <img className="s08-still-cover" src="/gallery/s08/still-cover.png" alt="Still With You" />
        <svg className="s08-still-note" viewBox="0 0 24 24" width="20" height="20" aria-hidden="true">
          <path
            d="M9 18a2.5 2.5 0 1 1-2-2.45V6.5l11-2.2v9.2a2.5 2.5 0 1 1-2-2.45V7.1L9 8.5V18Z"
            fill="currentColor"
          />
        </svg>
        <div className="s08-still-info">
          <div className="s08-still-eyebrow">NOW PLAYING</div>
          <div className="s08-still-title">
            Still With You <span className="s08-still-star">★</span>
          </div>
          <div className="s08-still-artist">Jung Kook</div>
          <button
            type="button"
            className="s08-still-btn"
            onClick={() => setStillPlaying((v) => !v)}
          >
            {stillPlaying ? (
              <>
                <svg viewBox="0 0 12 12" width="10" height="10" aria-hidden="true">
                  <rect x="2" y="1.5" width="2.8" height="9" rx="0.8" fill="currentColor" />
                  <rect x="7.2" y="1.5" width="2.8" height="9" rx="0.8" fill="currentColor" />
                </svg>
                <span>Pause</span>
              </>
            ) : (
              <>
                <svg viewBox="0 0 12 12" width="10" height="10" aria-hidden="true">
                  <path d="M2.5 1.5 10.5 6 2.5 10.5V1.5Z" fill="currentColor" />
                </svg>
                <span>Play</span>
              </>
            )}
          </button>
        </div>
      </article>

      {/* 6. Today 2 meetings */}
      <article className="s08-card s08-today" style={{ '--n': 5 } as CSSProperties}>
        <header className="s08-today-head">
          <span className="s08-today-title">Today</span>
          <span className="s08-today-count">2</span>
        </header>

        <button
          type="button"
          className={`s08-today-row${activeMeeting === 0 ? ' is-purple' : ''}`}
          onClick={() => setActiveMeeting(0)}
        >
          <div className="s08-today-left">
            <div className="s08-today-name">Kickoff</div>
            <div className="s08-today-time">12:30 - 12:50</div>
          </div>
          <div className="s08-today-avs">
            <img src="/gallery/s08/today-av1.png" alt="" />
            <img src="/gallery/s08/kickoff-av2.png" alt="" />
            <span className="s08-today-more">+2</span>
          </div>
        </button>

        <button
          type="button"
          className={`s08-today-row${activeMeeting === 1 ? ' is-purple' : ''}`}
          onClick={() => setActiveMeeting(1)}
        >
          <div className="s08-today-left">
            <div className="s08-today-name">Review of n...</div>
            <div className="s08-today-time">14:00 - 15:00</div>
          </div>
          <div className="s08-today-avs">
            <img src="/gallery/s08/kickoff-av3.png" alt="" />
            <img src="/gallery/s08/kickoff-av1.png" alt="" />
            <span className="s08-today-more">+8</span>
          </div>
        </button>

        <div className="s08-today-plus" aria-hidden="true">
          <svg viewBox="0 0 25 25" width="25" height="25">
            {[
              [10, 0], [10, 5], [10, 10], [10, 15], [10, 20],
              [0, 10], [5, 10], [15, 10], [20, 10],
            ].map(([x, y], i) => (
              <rect key={i} x={x} y={y} width="3.6" height="3.6" rx="0.8" fill="#8b83df" />
            ))}
          </svg>
        </div>
      </article>

      {/* 7. Cool breeze */}
      <article className={`s08-card s08-cool${coolPlaying ? ' is-playing' : ''}`} style={{ '--n': 6 } as CSSProperties}>
        <div className="s08-cool-copy">
          <h3>Cool breeze</h3>
          <p>The best slow instrumental songs around the globe</p>
          <div className="s08-cool-controls">
            <button
              type="button"
              className="s08-cool-play"
              aria-label={coolPlaying ? 'Pause' : 'Play'}
              onClick={() => setCoolPlaying((v) => !v)}
            >
              {coolPlaying ? (
                <svg viewBox="0 0 14 14" width="12" height="12" aria-hidden="true">
                  <rect x="3" y="2.4" width="2.8" height="9.2" rx="0.7" fill="#181c16" />
                  <rect x="8.2" y="2.4" width="2.8" height="9.2" rx="0.7" fill="#181c16" />
                </svg>
              ) : (
                <svg viewBox="0 0 14 14" width="12" height="12" aria-hidden="true">
                  <path d="M3.6 2.2 11.4 7l-7.8 4.8V2.2Z" fill="#181c16" />
                </svg>
              )}
            </button>
            <button
              type="button"
              className={`s08-cool-icon${coolLiked ? ' is-liked' : ''}`}
              aria-label="Like"
              onClick={() => setCoolLiked((v) => !v)}
            >
              <svg viewBox="0 0 18 18" width="15" height="15" aria-hidden="true">
                <path
                  d="M9 14.8s-5.2-3.2-5.2-7a3.1 3.1 0 0 1 5.2-2.2A3.1 3.1 0 0 1 14.2 7.8c0 3.8-5.2 7-5.2 7Z"
                  fill={coolLiked ? '#c7d96b' : 'none'}
                  stroke={coolLiked ? '#c7d96b' : 'currentColor'}
                  strokeWidth="1.5"
                  strokeLinejoin="round"
                />
              </svg>
            </button>
            <button type="button" className="s08-cool-icon" aria-label="Download">
              <svg viewBox="0 0 18 18" width="15" height="15" aria-hidden="true">
                <circle cx="9" cy="9" r="7" fill="none" stroke="currentColor" strokeWidth="1.4" />
                <path d="M9 5.5v6.5M6.6 9.8 9 12.2l2.4-2.4" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
            </button>
            <button type="button" className="s08-cool-icon" aria-label="More">
              <svg viewBox="0 0 18 18" width="15" height="15" aria-hidden="true">
                <circle cx="4.5" cy="9" r="1.2" fill="currentColor" />
                <circle cx="9" cy="9" r="1.2" fill="currentColor" />
                <circle cx="13.5" cy="9" r="1.2" fill="currentColor" />
              </svg>
            </button>
          </div>
        </div>
        <div className="s08-cool-glow" aria-hidden="true" />
        <img className="s08-cool-portrait" src="/gallery/s08/cool-portrait.png" alt="Cool breeze listener" />
      </article>

      {/* 8. Hackney Diamond Vinyl */}
      <article className={`s08-card s08-hackney${hackneyPlaying ? ' is-playing' : ''}`} style={{ '--n': 7 } as CSSProperties}>
        <div className="s08-hackney-vinyl">
          <div className="s08-hackney-grooves" />
          <img className="s08-hackney-label" src="/gallery/s08/hackney-label.png" alt="Hackney Diamonds" />
        </div>

        <svg className="s08-hackney-arm" viewBox="0 0 90 100" width="90" height="100" aria-hidden="true">
          <circle cx="16" cy="16" r="8.5" fill="#232328" />
          <circle cx="16" cy="16" r="4.2" fill="#f2f3f5" />
          <path d="M16 18 L27 56 L58 80" fill="none" stroke="#f2f3f5" strokeWidth="3.2" strokeLinecap="round" strokeLinejoin="round" />
          <rect x="52" y="73" width="11" height="7" rx="1.5" transform="rotate(36 57 76)" fill="#e8eaee" />
        </svg>

        <div className="s08-hackney-sleeve">
          <div className="s08-hackney-controls">
            <button type="button" className="s08-hackney-btn" aria-label="Previous">
              <svg viewBox="0 0 22 22" width="20" height="20" aria-hidden="true">
                <rect x="2.5" y="4" width="2.2" height="14" rx="1" fill="currentColor" />
                <path d="M17.5 4.2 6.8 11l10.7 6.8V4.2Z" fill="currentColor" />
              </svg>
            </button>
            <button
              type="button"
              className="s08-hackney-btn"
              aria-label={hackneyPlaying ? 'Pause' : 'Play'}
              onClick={() => setHackneyPlaying((v) => !v)}
            >
              {hackneyPlaying ? (
                <svg viewBox="0 0 22 22" width="22" height="22" aria-hidden="true">
                  <rect x="4" y="3.2" width="5" height="15.6" rx="1.5" fill="currentColor" />
                  <rect x="13" y="3.2" width="5" height="15.6" rx="1.5" fill="currentColor" />
                </svg>
              ) : (
                <svg viewBox="0 0 22 22" width="22" height="22" aria-hidden="true">
                  <path d="M5 3.2 18.5 11 5 18.8V3.2Z" fill="currentColor" />
                </svg>
              )}
            </button>
            <button type="button" className="s08-hackney-btn" aria-label="Next">
              <svg viewBox="0 0 22 22" width="20" height="20" aria-hidden="true">
                <path d="M4.5 4.2 15.2 11 4.5 17.8V4.2Z" fill="currentColor" />
                <rect x="17.3" y="4" width="2.2" height="14" rx="1" fill="currentColor" />
              </svg>
            </button>
          </div>
          <h3 className="s08-hackney-title">Hackney Diamond...</h3>
          <p className="s08-hackney-artist">The Rolling Stones</p>
        </div>
      </article>

      {/* 9. SPOTIFY > RAP-200A */}
      <article className={`s08-card s08-spotify${spPlaying ? ' is-playing' : ''}`} style={{ '--n': 8 } as CSSProperties}>
        <div className="s08-spotify-header">
          <DotMatrixBanner text="SPOTIFY > RAP-200A" />
        </div>

        <div className="s08-spotify-body">
          <button
            type="button"
            className="s08-spotify-knob-box"
            aria-label={spPlaying ? 'Pause' : 'Play'}
            onClick={() => setSpPlaying((v) => !v)}
          >
            <img className="s08-spotify-knob" src="/gallery/s08/spotify-knob.png" alt="Turntable knob" />
          </button>

          <div className="s08-spotify-panel">
            <div className="s08-sp-top">
              <img className="s08-sp-cover" src="/gallery/s08/spotify-cover.png" alt="Purple Hearts" />
              <div className="s08-sp-meta">
                <div className="s08-sp-title">Purple Hearts</div>
                <div className="s08-sp-artist">Kendrick Lamar, Summer Walk...</div>
              </div>
            </div>

            <div
              className="s08-sp-bar"
              role="slider"
              aria-label="Track progress"
              aria-valuemin={0}
              aria-valuemax={totalSec}
              aria-valuenow={spSec}
              tabIndex={0}
              onClick={(e) => {
                const rect = e.currentTarget.getBoundingClientRect()
                const ratio = Math.min(1, Math.max(0, (e.clientX - rect.left) / rect.width))
                setSpSec(Math.round(ratio * totalSec))
              }}
            >
              <div className="s08-sp-fill" style={{ width: `${spProgress}%` }} />
            </div>

            <div className="s08-sp-foot">
              <div className="s08-sp-times">
                <span className="s08-sp-cur">{formatTime(spSec)}</span>
                <span className="s08-sp-tot">05:29</span>
              </div>
              <span className="s08-sp-logo" aria-hidden="true">
                <svg viewBox="0 0 20 20" width="16" height="16">
                  <circle cx="10" cy="10" r="9.5" fill="#e5e3fc" />
                  <path d="M5.2 7.8c3-1 6.8-.8 9.6.7" fill="none" stroke="#7d72e8" strokeWidth="1.5" strokeLinecap="round" />
                  <path d="M5.8 10.6c2.5-.8 5.6-.6 8 .6" fill="none" stroke="#7d72e8" strokeWidth="1.35" strokeLinecap="round" />
                  <path d="M6.5 13.2c2-.6 4.4-.4 6.3.5" fill="none" stroke="#7d72e8" strokeWidth="1.2" strokeLinecap="round" />
                </svg>
              </span>
            </div>
          </div>
        </div>
      </article>

      {/* 10. Memories Robbie Williams */}
      <article
        className={`s08-card s08-memories${memoriesPlaying ? ' is-playing' : ''}`}
        style={{ '--n': 9 } as CSSProperties}
        onClick={() => setMemoriesPlaying((v) => !v)}
      >
        <div className="s08-mem-vinyl">
          <div className="s08-mem-grooves" />
          <img className="s08-mem-label" src="/gallery/s08/memories-label.png" alt="Memories label" />
        </div>

        <div className="s08-mem-folder">
          <div className="s08-mem-wave" aria-hidden="true">
            <i /><i /><i /><i /><i />
          </div>
          <h3 className="s08-mem-title">Memories</h3>
          <p className="s08-mem-artist">Robbie Williams</p>
        </div>
      </article>
    </div>
  )
}
