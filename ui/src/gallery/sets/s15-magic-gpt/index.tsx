import { useState, type CSSProperties, type FormEvent } from 'react'
import type { GallerySetMeta, GallerySetProps } from '../../types'
import './style.css'

export const meta: GallerySetMeta = {
  id: 's15',
  title: 'Magic GPT 浅色新拟态 AI 助手卡片',
  source: '偷懒UI研究所',
  ref: '/gallery/refs/s15.jpg',
  width: 1080,
  height: 1424,
  backdrop: '#e9eaec',
  motion: [
    '入场：主卡片轻柔上浮淡入，随后顶栏、紫色星光、问候语、三张渐变功能卡与底部输入框按序错峰显现。',
    '紫色星光：主星与三颗辅星相位错开缓慢呼吸闪烁，微幅上下漂浮，营造 AI 灵感待命感。',
    '问候语：挥手表情周期性轻摆，悬停时触发一次轻快挥手。',
    '三张渐变功能卡：3D 插画微幅漂浮，悬停时卡片上浮、插画轻度放大并点亮渐变光晕；点击可选中并自动填充对应提示词。',
    '输入框与发送键：紫色渐变发送键具备柔和光晕呼吸，点击后箭头上跃触发发送脉冲；点击麦克风切换录音呼吸态，点击右上角「+」重置对话。',
  ],
}

type ActionTile = {
  id: string
  lines: [string, string]
  art: string
  prompt: string
  className: string
}

const ACTION_TILES: ActionTile[] = [
  {
    id: 'ui-kit',
    lines: ['Design', 'UI Kit'],
    art: '/gallery/s15/tile-ui.png',
    prompt: 'Design a light neumorphic UI kit for an AI assistant...',
    className: 's15-tile--lavender',
  },
  {
    id: 'music',
    lines: ['Generate', 'Music'],
    art: '/gallery/s15/tile-music.png',
    prompt: 'Generate an ambient lo-fi synth melody at 92 BPM...',
    className: 's15-tile--blue',
  },
  {
    id: 'story',
    lines: ['Write', 'Story'],
    art: '/gallery/s15/tile-story.png',
    prompt: 'Write a short magical realism story set in a glass library...',
    className: 's15-tile--peach',
  },
]

export default function S15MagicGpt({ replay }: GallerySetProps) {
  const [selectedTile, setSelectedTile] = useState<string | null>(null)
  const [prompt, setPrompt] = useState('')
  const [menuOpen, setMenuOpen] = useState(false)
  const [listening, setListening] = useState(false)
  const [sentPulse, setSentPulse] = useState(0)
  const [resetSpin, setResetSpin] = useState(0)

  const handleTileClick = (tile: ActionTile) => {
    if (selectedTile === tile.id) {
      setSelectedTile(null)
      setPrompt('')
    } else {
      setSelectedTile(tile.id)
      setPrompt(tile.prompt)
    }
  }

  const handleNewChat = () => {
    setSelectedTile(null)
    setPrompt('')
    setListening(false)
    setResetSpin((n) => n + 1)
  }

  const handleSend = (e?: FormEvent) => {
    e?.preventDefault()
    setSentPulse((n) => n + 1)
    if (prompt.trim()) {
      setPrompt('')
      setSelectedTile(null)
    }
  }

  return (
    <div className="s15" key={replay}>
      <section className="s15-card" aria-label="Magic GPT Assistant">
        {/* Header */}
        <header className="s15-header s15-reveal" style={{ '--n': 1 } as CSSProperties}>
          <button
            type="button"
            className={`s15-menu-btn${menuOpen ? ' is-open' : ''}`}
            aria-label="Toggle menu"
            aria-pressed={menuOpen}
            onClick={() => setMenuOpen((v) => !v)}
          >
            <svg viewBox="0 0 36 22" width="36" height="22" aria-hidden="true">
              <line className="s15-menu-line s15-menu-line--top" x1="2.5" y1="4.5" x2="33.5" y2="4.5" />
              <line className="s15-menu-line s15-menu-line--bot" x1="2.5" y1="17.5" x2="33.5" y2="17.5" />
            </svg>
          </button>

          <span className="s15-brand">Magic GPT</span>

          <button
            type="button"
            className="s15-plus-btn"
            aria-label="New conversation"
            onClick={handleNewChat}
          >
            <svg
              key={resetSpin}
              className={resetSpin > 0 ? 's15-plus-svg is-spun' : 's15-plus-svg'}
              viewBox="0 0 28 28"
              width="28"
              height="28"
              aria-hidden="true"
            >
              <line x1="14" y1="2.5" x2="14" y2="25.5" />
              <line x1="2.5" y1="14" x2="25.5" y2="14" />
            </svg>
          </button>

          <div className="s15-avatar" title="Alex">
            <img src="/gallery/s15/avatar.png" alt="Alex" draggable={false} />
          </div>
        </header>

        {/* Hero Sparkles */}
        <div className="s15-sparkles s15-reveal" style={{ '--n': 2 } as CSSProperties} aria-hidden="true">
          <svg viewBox="0 0 82 68" width="82" height="68" className="s15-sparkles-svg">
            <defs>
              <linearGradient id="s15-spark-main" x1="15%" y1="5%" x2="85%" y2="95%">
                <stop offset="0%" stopColor="#c5c1fb" />
                <stop offset="48%" stopColor="#8b8ff6" />
                <stop offset="100%" stopColor="#7b7ff0" />
              </linearGradient>
              <linearGradient id="s15-spark-sub" x1="0%" y1="0%" x2="100%" y2="100%">
                <stop offset="0%" stopColor="#b0acf4" />
                <stop offset="100%" stopColor="#8184e6" />
              </linearGradient>
            </defs>
            {/* Large left star */}
            <path
              className="s15-star s15-star--1"
              d="M27.5 3 C29.2 19.5 34.5 29.8 53 33.5 C34.5 37.2 29.2 47.5 27.5 64 C25.8 47.5 20.5 37.2 2 33.5 C20.5 29.8 25.8 19.5 27.5 3 Z"
              fill="url(#s15-spark-main)"
            />
            {/* Top-middle small star */}
            <path
              className="s15-star s15-star--2"
              d="M47 6 C47.7 10.6 49.4 12.8 54 13.5 C49.4 14.2 47.7 16.4 47 21 C46.3 16.4 44.6 14.2 40 13.5 C44.6 12.8 46.3 10.6 47 6 Z"
              fill="url(#s15-spark-sub)"
            />
            {/* Right medium star */}
            <path
              className="s15-star s15-star--3"
              d="M71 17 C71.9 23.2 74.1 25.8 80 26.8 C74.1 27.8 71.9 30.4 71 36.6 C70.1 30.4 67.9 27.8 62 26.8 C67.9 25.8 70.1 23.2 71 17 Z"
              fill="url(#s15-spark-sub)"
            />
            {/* Bottom-right medium star */}
            <path
              className="s15-star s15-star--4"
              d="M54.5 41 C55.5 47.6 57.9 50.6 64 51.6 C57.9 52.6 55.5 55.6 54.5 62.2 C53.5 55.6 51.1 52.6 45 51.6 C51.1 50.6 53.5 47.6 54.5 41 Z"
              fill="url(#s15-spark-sub)"
            />
          </svg>
        </div>

        {/* Greeting */}
        <div className="s15-greeting s15-reveal" style={{ '--n': 3 } as CSSProperties}>
          <h2 className="s15-hello">
            Hello, Alex <span className="s15-wave" role="img" aria-label="waving hand">👋</span>
          </h2>
          <p className="s15-sub">How can I help you today?</p>
        </div>

        {/* Three Gradient Action Tiles */}
        <div className="s15-tiles">
          {ACTION_TILES.map((tile, idx) => {
            const active = selectedTile === tile.id
            return (
              <button
                key={tile.id}
                type="button"
                className={`s15-tile ${tile.className} s15-reveal${active ? ' is-selected' : ''}`}
                style={{ '--n': 4 + idx, '--tile-idx': idx } as CSSProperties}
                aria-pressed={active}
                onClick={() => handleTileClick(tile)}
              >
                <span className="s15-tile-label">
                  {tile.lines[0]}
                  <br />
                  {tile.lines[1]}
                </span>
                <img
                  className="s15-tile-art"
                  src={tile.art}
                  alt=""
                  aria-hidden="true"
                  draggable={false}
                />
              </button>
            )
          })}
        </div>

        {/* Prompt Input Card */}
        <form
          className="s15-input-card s15-reveal"
          style={{ '--n': 7 } as CSSProperties}
          onSubmit={handleSend}
        >
          <div className="s15-input-top">
            <svg className="s15-input-spark" viewBox="0 0 28 28" width="27" height="27" aria-hidden="true">
              <path
                d="M11 3 C11.8 9.2 13.8 11.6 20 12.6 C13.8 13.6 11.8 16 11 22.2 C10.2 16 8.2 13.6 2 12.6 C8.2 11.6 10.2 9.2 11 3 Z"
                fill="#a4a0bf"
              />
              <path
                d="M21.5 3.5 C21.9 5.9 22.7 6.8 25 7.2 C22.7 7.6 21.9 8.5 21.5 10.9 C21.1 8.5 20.3 7.6 18 7.2 C20.3 6.8 21.1 5.9 21.5 3.5 Z"
                fill="#b1adc9"
              />
              <path
                d="M22.5 16.5 C22.9 19.1 23.8 20.1 26.2 20.5 C23.8 20.9 22.9 21.9 22.5 24.5 C22.1 21.9 21.2 20.9 18.8 20.5 C21.2 20.1 22.1 19.1 22.5 16.5 Z"
                fill="#b1adc9"
              />
            </svg>
            <input
              type="text"
              className="s15-input-field"
              value={prompt}
              onChange={(e) => setPrompt(e.target.value)}
              placeholder="Ask me anything..."
              aria-label="Ask me anything"
            />
          </div>

          <div className="s15-input-tools">
            {/* Image icon */}
            <button
              type="button"
              className="s15-tool-btn s15-tool-btn--img"
              aria-label="Attach image"
              onClick={() => setPrompt((p) => p || 'Analyze this UI screenshot...')}
            >
              <svg viewBox="0 0 32 32" width="31" height="31" aria-hidden="true">
                <rect x="2.5" y="3.5" width="27" height="25" rx="6.5" />
                <circle cx="10.8" cy="11.2" r="2.6" />
                <path d="M4.5 24.8 L16.2 14.5 C17.6 13.3 19.6 13.3 21 14.5 L28.5 21.4" />
              </svg>
            </button>

            {/* Paperclip icon */}
            <button
              type="button"
              className="s15-tool-btn s15-tool-btn--clip"
              aria-label="Attach file"
              onClick={() => setPrompt((p) => p || 'Summarize the attached document...')}
            >
              <svg viewBox="0 0 32 32" width="31" height="31" aria-hidden="true">
                <path d="M27.2 15.6 L15.4 27.4 C12.2 30.6 7.0 30.6 3.8 27.4 C0.6 24.2 0.6 19.0 3.8 15.8 L15.8 3.8 C18.0 1.6 21.6 1.6 23.8 3.8 C26.0 6.0 26.0 9.6 23.8 11.8 L12.4 23.2 C11.2 24.4 9.2 24.4 8.0 23.2 C6.8 22.0 6.8 20.0 8.0 18.8 L18.2 8.6" />
              </svg>
            </button>

            {/* Mic icon */}
            <button
              type="button"
              className={`s15-tool-btn s15-tool-btn--mic${listening ? ' is-listening' : ''}`}
              aria-label="Voice input"
              aria-pressed={listening}
              onClick={() => setListening((v) => !v)}
            >
              <svg viewBox="0 0 28 34" width="27" height="33" aria-hidden="true">
                <rect x="8.5" y="2.5" width="11" height="17" rx="5.5" />
                <path d="M3 16.5 C3 22.6 7.9 27.2 14 27.2 C20.1 27.2 25 22.6 25 16.5" />
                <line x1="14" y1="27.2" x2="14" y2="32" />
              </svg>
            </button>
          </div>

          {/* Send Button */}
          <button
            type="submit"
            className="s15-send-btn"
            aria-label="Send message"
          >
            <svg
              key={sentPulse}
              className={sentPulse > 0 ? 's15-send-arrow is-launched' : 's15-send-arrow'}
              viewBox="0 0 28 28"
              width="28"
              height="28"
              aria-hidden="true"
            >
              <line x1="14" y1="24" x2="14" y2="5" />
              <polyline points="6.5 12.5 14 5 21.5 12.5" />
            </svg>
          </button>
        </form>
      </section>
    </div>
  )
}
