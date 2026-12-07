import { useEffect, useRef, useState, type CSSProperties, type PointerEvent as ReactPointerEvent } from 'react'
import { Download, Pause, Play, SkipBack, SkipForward, Upload, Volume2, VolumeX } from 'lucide-react'
import { runImage, runSize, runTitle, runVideo, type Run } from '../types'

const DOT_GLYPHS: Record<string, string[]> = {
  A: ['01110', '10001', '10001', '11111', '10001', '10001', '10001'],
  U: ['10001', '10001', '10001', '10001', '10001', '10001', '01110'],
  D: ['11110', '10001', '10001', '10001', '10001', '10001', '11110'],
  I: ['01110', '00100', '00100', '00100', '00100', '00100', '01110'],
  O: ['01110', '10001', '10001', '10001', '10001', '10001', '01110'],
  V: ['10001', '10001', '10001', '10001', '10001', '01010', '00100'],
  N: ['10001', '11001', '10101', '10011', '10001', '10001', '10001'],
  P: ['11110', '10001', '10001', '11110', '10000', '10000', '10000'],
  '>': ['00000', '01000', '00100', '00010', '00100', '01000', '00000'],
  E: ['11111', '10000', '10000', '11110', '10000', '10000', '11111'],
  C: ['01110', '10001', '10000', '10000', '10000', '10001', '01110'],
  K: ['10001', '10010', '10100', '11000', '10100', '10010', '10001'],
  '-': ['00000', '00000', '00000', '11111', '00000', '00000', '00000'],
  '2': ['01110', '10001', '00001', '00110', '01000', '10000', '11111'],
  '3': ['11110', '00001', '00001', '01110', '00001', '00001', '11110'],
  '4': ['00010', '00110', '01010', '10010', '11111', '00010', '00010'],
  ' ': ['000', '000', '000', '000', '000', '000', '000'],
}

function DotMatrixBanner({ text, className }: { text: string; className?: string }) {
  const cols: number[][] = []
  for (let i = 0; i < text.length; i++) {
    const g = DOT_GLYPHS[text[i]] ?? DOT_GLYPHS[' ']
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
    <svg className={className ? `widget-s08-dm ${className}` : 'widget-s08-dm'} viewBox={`0 0 ${width.toFixed(1)} ${height.toFixed(1)}`} aria-label={text}>
      {cols.map((col, cx) =>
        col.map((on, cy) => (
          <circle
            key={`${cx}-${cy}`}
            cx={(cx * pitch + pitch / 2).toFixed(2)}
            cy={(cy * pitch + pitch / 2).toFixed(2)}
            r={r}
            className={on ? 'widget-s08-dm__on' : 'widget-s08-dm__off'}
            style={on ? ({ '--col': cx } as CSSProperties) : undefined}
          />
        )),
      )}
    </svg>
  )
}

function formatTime(sec: number): string {
  if (!Number.isFinite(sec) || sec < 0) return '00:00'
  const total = Math.floor(sec)
  const mins = Math.floor(total / 60)
  const rem = total % 60
  return `${String(mins).padStart(2, '0')}:${String(rem).padStart(2, '0')}`
}

function useLocalObjectUrl() {
  const [local, setLocal] = useState<{ url: string; name: string } | null>(null)
  useEffect(() => () => { if (local?.url) URL.revokeObjectURL(local.url) }, [local])
  function pick(file: File | undefined) {
    if (!file) return
    setLocal((prev) => {
      if (prev?.url) URL.revokeObjectURL(prev.url)
      return { url: URL.createObjectURL(file), name: file.name }
    })
  }
  return { local, pick }
}

/* ============================================================================
   1. Image Preview — Lifted from s08 Charlie Puth Full-Bleed Rim-Lit Photo Card
   ============================================================================ */
export function ImagePreviewWidgetNode({
  upstreamRun, linkedLabel, onOpenHistory,
}: {
  upstreamRun?: Run
  linkedLabel?: string
  onOpenHistory?(runId: string): void
}) {
  const inputRef = useRef<HTMLInputElement>(null)
  const { local, pick } = useLocalObjectUrl()
  const hasUpstream = upstreamRun?.status === 'succeeded'
  const src = hasUpstream ? runImage(upstreamRun) : local?.url
  const caption = hasUpstream ? runTitle(upstreamRun) : local?.name || linkedLabel || '连接图像生成或拖入本地图片'
  const badge = hasUpstream ? (runSize(upstreamRun) || 'PNG') : local ? 'LOCAL' : 'GALLERY'

  return <article className="workflow-node-content widget-card widget-s08-photo">
    <div className="widget-s08-photo__stage" data-workflow-drag-handle>
      {src ? (
        <img className="widget-s08-photo__img" src={src} alt={caption} draggable={false} />
      ) : (
        <div className="widget-s08-photo__placeholder" aria-hidden="true">
          <span className="widget-s08-photo__sun" />
          <span className="widget-s08-photo__hint">Drop or link an image</span>
        </div>
      )}

      <div className="widget-preview-overlay">
        <span className="widget-glass-chip">{badge}</span>
        <div className="widget-preview-overlay__actions" data-workflow-interactive>
          <input ref={inputRef} type="file" accept="image/*" hidden onChange={(e) => {
            pick(e.currentTarget.files?.[0])
            e.currentTarget.value = ''
          }} />
          <button type="button" className="widget-glass-icon" title="选择本地图片" aria-label="选择本地图片"
            onClick={() => inputRef.current?.click()}><Upload size={13} aria-hidden="true" /></button>
          {src && <a className="widget-glass-icon" href={src} download={hasUpstream ? 'PlinthArc.png' : (local?.name || 'preview.png')}
            title="下载图片" aria-label="下载图片"><Download size={13} aria-hidden="true" /></a>}
        </div>
      </div>

      <div className="widget-s08-photo__scrim" data-workflow-interactive>
        <div className="widget-s08-photo__copy">
          <h2 className="widget-s08-photo__title">图片预览</h2>
          <p className="widget-s08-photo__sub" title={caption}>{caption}</p>
        </div>
        {hasUpstream && onOpenHistory && (
          <button type="button" className="widget-s08-photo__btn" onClick={() => onOpenHistory(upstreamRun.id)}>
            查看详情
          </button>
        )}
      </div>
    </div>
  </article>
}

/* ============================================================================
   2. Video Preview — Stacked 35mm Film Projector (16:9 Adaptive) + Shuttle Deck (Progress)
   ============================================================================ */
export function VideoPreviewWidgetNode({
  upstreamRun, linkedLabel,
}: {
  upstreamRun?: Run
  linkedLabel?: string
}) {
  const videoRef = useRef<HTMLVideoElement>(null)
  const inputRef = useRef<HTMLInputElement>(null)
  const { local, pick } = useLocalObjectUrl()
  const [playing, setPlaying] = useState(false)
  const [muted, setMuted] = useState(false)
  const [time, setTime] = useState({ cur: 0, dur: 0 })
  const [scrubRatio, setScrubRatio] = useState(0)
  const [dims, setDims] = useState<{ w: number; h: number } | null>(null)

  const hasUpstream = upstreamRun?.status === 'succeeded'
  const src = hasUpstream ? runVideo(upstreamRun) : local?.url
  const title = hasUpstream
    ? runTitle(upstreamRun)
    : local?.name
      ? local.name.replace(/\.[^.]+$/, '')
      : '视频播映'
  const sub = hasUpstream
    ? 'H3 · 24FPS 音视频流'
    : local
      ? '本地视频素材'
      : linkedLabel || '连接 H3 视频节点或选择本地视频'

  useEffect(() => {
    setDims(null)
  }, [src])

  function togglePlay() {
    const v = videoRef.current
    if (!v || !src) {
      setPlaying((prev) => !prev)
      return
    }
    if (v.paused) { void v.play(); setPlaying(true) }
    else { v.pause(); setPlaying(false) }
  }

  function toggleMute() {
    const v = videoRef.current
    if (v && src) {
      v.muted = !v.muted
      setMuted(v.muted)
    } else {
      setMuted((prev) => !prev)
    }
  }

  function seekBy(delta: number) {
    const v = videoRef.current
    if (v && src && Number.isFinite(v.duration) && v.duration > 0) {
      v.currentTime = Math.max(0, Math.min(v.duration, v.currentTime + delta))
      return
    }
    setScrubRatio((prev) => Math.max(0, Math.min(1, prev + (delta > 0 ? 0.1 : -0.1))))
  }

  function seekToClientX(bar: HTMLDivElement, clientX: number) {
    const rect = bar.getBoundingClientRect()
    const ratio = Math.min(1, Math.max(0, (clientX - rect.left) / Math.max(1, rect.width)))
    const v = videoRef.current
    if (v && src && Number.isFinite(v.duration) && v.duration > 0) {
      v.currentTime = ratio * v.duration
      setTime({ cur: v.currentTime, dur: v.duration })
    } else {
      setScrubRatio(ratio)
    }
  }

  function onBarPointerDown(e: ReactPointerEvent<HTMLDivElement>) {
    e.stopPropagation()
    const bar = e.currentTarget
    bar.setPointerCapture(e.pointerId)
    seekToClientX(bar, e.clientX)
  }

  function onBarPointerMove(e: ReactPointerEvent<HTMLDivElement>) {
    if (!e.currentTarget.hasPointerCapture(e.pointerId)) return
    e.stopPropagation()
    seekToClientX(e.currentTarget, e.clientX)
  }

  const hasDuration = Boolean(src && time.dur > 0)
  const pct = hasDuration ? Math.min(100, (time.cur / time.dur) * 100) : Math.round(scrubRatio * 100)
  const displayCur = hasDuration ? formatTime(time.cur) : formatTime(scrubRatio * 8)
  const displayDur = hasDuration ? formatTime(time.dur) : '00:08'

  const rawRatio = dims && dims.w > 0 && dims.h > 0 ? dims.w / dims.h : 16 / 9
  const clampedRatio = Math.min(21 / 9, Math.max(9 / 16, rawRatio))
  const ratioBadge = dims ? `${dims.w}×${dims.h}` : '16:9'

  return <div className={`workflow-node-content widget-cine-stack${playing ? ' is-playing' : ''}`}>
    <input ref={inputRef} type="file" accept="video/*" hidden onChange={(e) => {
      setPlaying(false)
      setScrubRatio(0)
      setDims(null)
      pick(e.currentTarget.files?.[0])
      e.currentTarget.value = ''
    }} />

    {/* Top Card: 35mm Filmstrip & Projector Screen (16:9 default, adapts to video aspect) */}
    <article className="widget-cine-projector">
      <div className="widget-cine-sprockets widget-cine-sprockets--top" data-workflow-drag-handle aria-hidden="true">
        <span className="widget-cine-sprockets__holes" />
      </div>

      <div
        className="widget-cine-screen"
        style={{ aspectRatio: String(clampedRatio) }}
        data-workflow-drag-handle
      >
        {src ? (
          <video
            ref={videoRef}
            className="widget-cine-screen__video"
            src={src}
            playsInline
            loop
            onTimeUpdate={(e) => setTime({ cur: e.currentTarget.currentTime, dur: e.currentTarget.duration || 0 })}
            onLoadedMetadata={(e) => {
              const v = e.currentTarget
              setTime({ cur: 0, dur: v.duration || 0 })
              if (v.videoWidth > 0 && v.videoHeight > 0) {
                setDims({ w: v.videoWidth, h: v.videoHeight })
              }
            }}
            onPlay={() => setPlaying(true)}
            onPause={() => setPlaying(false)}
          />
        ) : (
          <div className="widget-cine-screen__idle" aria-hidden="true">
            <span className="widget-cine-screen__beam" />
            <div className="widget-cine-gate">
              <span className="widget-cine-gate__corner widget-cine-gate__corner--tl" />
              <span className="widget-cine-gate__corner widget-cine-gate__corner--tr" />
              <span className="widget-cine-gate__corner widget-cine-gate__corner--bl" />
              <span className="widget-cine-gate__corner widget-cine-gate__corner--br" />
              <span className="widget-cine-gate__cross" />
              <span className="widget-cine-gate__label">35MM FILM GATE · 16:9</span>
            </div>
          </div>
        )}

        <div className="widget-preview-overlay">
          <span className="widget-cine-pill">
            <i className={playing ? 'is-live' : ''} />
            {hasUpstream ? `H3 · ${ratioBadge}` : local ? `MP4 · ${ratioBadge}` : '35MM · 16:9'}
          </span>
          <div className="widget-preview-overlay__actions" data-workflow-interactive>
            <button type="button" className="widget-glass-icon" title="选择本地视频" aria-label="选择本地视频"
              onClick={() => inputRef.current?.click()}><Upload size={13} aria-hidden="true" /></button>
            {src && <a className="widget-glass-icon" href={src} download={hasUpstream ? 'PlinthArc.mp4' : (local?.name || 'preview.mp4')}
              title="下载视频" aria-label="下载视频"><Download size={13} aria-hidden="true" /></a>}
          </div>
        </div>
      </div>

      <div className="widget-cine-sprockets widget-cine-sprockets--bot" aria-hidden="true">
        <span className="widget-cine-sprockets__holes" />
      </div>

      <div className="widget-cine-projector__bar" data-workflow-interactive>
        <div className="widget-cine-projector__controls">
          <button type="button" className="widget-cine-btn" onClick={() => seekBy(-2)} aria-label="后退 2 秒">
            <SkipBack size={15} fill="currentColor" aria-hidden="true" />
          </button>
          <button type="button" className="widget-cine-btn widget-cine-btn--main" onClick={togglePlay}
            aria-label={playing ? '暂停视频' : '播放视频'}>
            {playing ? <Pause size={16} fill="currentColor" aria-hidden="true" /> : <Play size={16} fill="currentColor" aria-hidden="true" />}
          </button>
          <button type="button" className="widget-cine-btn" onClick={() => seekBy(2)} aria-label="前进 2 秒">
            <SkipForward size={15} fill="currentColor" aria-hidden="true" />
          </button>
        </div>

        <div className="widget-cine-projector__copy">
          <h2 className="widget-cine-projector__title" title={title}>{title}</h2>
          <p className="widget-cine-projector__sub" title={sub}>{sub}</p>
        </div>

        <button type="button" className="widget-cine-btn widget-cine-btn--mute" onClick={toggleMute}
          aria-label={muted ? '取消静音' : '静音'}>
          {muted ? <VolumeX size={15} aria-hidden="true" /> : <Volume2 size={15} aria-hidden="true" />}
        </button>
      </div>
    </article>

    {/* Bottom Card: Film-Reel Timecode Shuttle Deck — Progress Control */}
    <article className="widget-cine-deck">
      <div className="widget-cine-deck__head" data-workflow-drag-handle>
        <DotMatrixBanner text="VIDEO > CINE-24P" className="widget-cine-dm" />
      </div>

      <div className="widget-cine-deck__body" data-workflow-interactive>
        <button type="button" className="widget-cine-reel-box" onClick={togglePlay}
          aria-label={playing ? '暂停视频' : '播放视频'}>
          <svg className="widget-cine-reel" viewBox="0 0 76 76" width="74" height="74" aria-hidden="true">
            <defs>
              <radialGradient id="cineReelMetal" cx="35%" cy="30%" r="70%">
                <stop offset="0%" stopColor="#4b5563" />
                <stop offset="55%" stopColor="#262b36" />
                <stop offset="100%" stopColor="#14171f" />
              </radialGradient>
            </defs>
            <circle cx="38" cy="38" r="35" fill="url(#cineReelMetal)" stroke="rgba(255,255,255,0.18)" strokeWidth="1.5" />
            <circle cx="38" cy="38" r="29" fill="none" stroke="rgba(56,189,248,0.22)" strokeWidth="1" strokeDasharray="3 3" />
            <circle cx="38" cy="17" r="6.8" fill="#101218" stroke="rgba(255,255,255,0.12)" strokeWidth="1" />
            <circle cx="56.2" cy="27.5" r="6.8" fill="#101218" stroke="rgba(255,255,255,0.12)" strokeWidth="1" />
            <circle cx="56.2" cy="48.5" r="6.8" fill="#101218" stroke="rgba(255,255,255,0.12)" strokeWidth="1" />
            <circle cx="38" cy="59" r="6.8" fill="#101218" stroke="rgba(255,255,255,0.12)" strokeWidth="1" />
            <circle cx="19.8" cy="48.5" r="6.8" fill="#101218" stroke="rgba(255,255,255,0.12)" strokeWidth="1" />
            <circle cx="19.8" cy="27.5" r="6.8" fill="#101218" stroke="rgba(255,255,255,0.12)" strokeWidth="1" />
            <circle cx="38" cy="38" r="9.5" fill="#1c202a" stroke="#38bdf8" strokeWidth="1.6" />
            <circle cx="38" cy="38" r="3.2" fill="#f59e0b" />
          </svg>
        </button>

        <div className="widget-cine-deck__panel">
          <div className="widget-cine-deck__top">
            <span className="widget-cine-deck__filmchip" aria-hidden="true">24P</span>
            <div className="widget-cine-deck__meta">
              <div className="widget-cine-deck__title" title={title}>{title}</div>
              <div className="widget-cine-deck__sub" title={sub}>{sub}</div>
            </div>
          </div>

          <div
            className="widget-cine-deck__bar"
            role="slider"
            aria-label="视频播放进度"
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={Math.round(pct)}
            tabIndex={0}
            onPointerDown={onBarPointerDown}
            onPointerMove={onBarPointerMove}
            onKeyDown={(e) => {
              if (e.key === 'ArrowLeft') { e.preventDefault(); seekBy(-2) }
              if (e.key === 'ArrowRight') { e.preventDefault(); seekBy(2) }
            }}
          >
            <div className="widget-cine-deck__fill" style={{ width: `${pct}%` }} />
          </div>

          <div className="widget-cine-deck__foot">
            <div className="widget-cine-deck__times">
              <span className="widget-cine-deck__cur">{displayCur}</span>
              <span className="widget-cine-deck__tot">{displayDur}</span>
            </div>
            <span className="widget-cine-deck__badge" aria-hidden="true">
              <svg viewBox="0 0 20 20" width="16" height="16">
                <circle cx="10" cy="10" r="9.2" fill="rgba(8,23,38,0.16)" />
                <polygon points="8,6.2 14.5,10 8,13.8" fill="#081726" />
              </svg>
            </span>
          </div>
        </div>
      </div>
    </article>
  </div>
}

/* ============================================================================
   3. Audio Preview — Stacked s08 Hackney Diamond Vinyl (Playback) + Retro Deck (Progress)
   ============================================================================ */
export function AudioPreviewWidgetNode({
  upstreamRun, linkedLabel,
}: {
  upstreamRun?: Run
  linkedLabel?: string
}) {
  const audioRef = useRef<HTMLAudioElement>(null)
  const inputRef = useRef<HTMLInputElement>(null)
  const { local, pick } = useLocalObjectUrl()
  const [playing, setPlaying] = useState(false)
  const [time, setTime] = useState({ cur: 0, dur: 0 })
  const [scrubRatio, setScrubRatio] = useState(0)

  const hasUpstream = upstreamRun?.status === 'succeeded'
  const src = hasUpstream ? runVideo(upstreamRun) : local?.url
  const trackTitle = hasUpstream
    ? runTitle(upstreamRun)
    : local?.name
      ? local.name.replace(/\.[^.]+$/, '')
      : '音频播报'
  const trackSub = hasUpstream
    ? 'H3 · 32kHz 神经音频'
    : local
      ? '本地音频轨道'
      : linkedLabel || '连接 H3 音视频或选择本地音频'

  function togglePlay() {
    const a = audioRef.current
    if (!a || !src) {
      setPlaying((v) => !v)
      return
    }
    if (a.paused) { void a.play(); setPlaying(true) }
    else { a.pause(); setPlaying(false) }
  }

  function seekBy(delta: number) {
    const a = audioRef.current
    if (a && src && Number.isFinite(a.duration) && a.duration > 0) {
      a.currentTime = Math.max(0, Math.min(a.duration, a.currentTime + delta))
      return
    }
    setScrubRatio((prev) => Math.max(0, Math.min(1, prev + (delta > 0 ? 0.08 : -0.08))))
  }

  function seekToClientX(bar: HTMLDivElement, clientX: number) {
    const rect = bar.getBoundingClientRect()
    const ratio = Math.min(1, Math.max(0, (clientX - rect.left) / Math.max(1, rect.width)))
    const a = audioRef.current
    if (a && src && Number.isFinite(a.duration) && a.duration > 0) {
      a.currentTime = ratio * a.duration
      setTime({ cur: a.currentTime, dur: a.duration })
    } else {
      setScrubRatio(ratio)
    }
  }

  function onBarPointerDown(e: ReactPointerEvent<HTMLDivElement>) {
    e.stopPropagation()
    const bar = e.currentTarget
    bar.setPointerCapture(e.pointerId)
    seekToClientX(bar, e.clientX)
  }

  function onBarPointerMove(e: ReactPointerEvent<HTMLDivElement>) {
    if (!e.currentTarget.hasPointerCapture(e.pointerId)) return
    e.stopPropagation()
    seekToClientX(e.currentTarget, e.clientX)
  }

  const hasDuration = Boolean(src && time.dur > 0)
  const pct = hasDuration ? Math.min(100, (time.cur / time.dur) * 100) : Math.round(scrubRatio * 100)
  const displayCur = hasDuration ? formatTime(time.cur) : formatTime(scrubRatio * 329)
  const displayDur = hasDuration ? formatTime(time.dur) : '05:29'

  return <div className={`workflow-node-content widget-s08-audio-stack${playing ? ' is-playing' : ''}`}>
    {src && <audio ref={audioRef} src={src}
      onTimeUpdate={(e) => setTime({ cur: e.currentTarget.currentTime, dur: e.currentTarget.duration || 0 })}
      onLoadedMetadata={(e) => setTime({ cur: 0, dur: e.currentTarget.duration || 0 })}
      onPlay={() => setPlaying(true)} onPause={() => setPlaying(false)} onEnded={() => setPlaying(false)} />}

    <input ref={inputRef} type="file" accept="audio/*,video/*" hidden onChange={(e) => {
      setPlaying(false)
      setScrubRatio(0)
      pick(e.currentTarget.files?.[0])
      e.currentTarget.value = ''
    }} />

    {/* Top Card: s08 Hackney Diamond Vinyl — Playback Controls */}
    <article className="widget-s08-hackney">
      <div className="widget-s08-hackney__stage" data-workflow-drag-handle>
        <div className={`widget-s08-hackney__vinyl${playing ? ' is-spinning' : ''}`} aria-hidden="true">
          <div className="widget-s08-hackney__grooves" />
          <img className="widget-s08-hackney__label" src="/gallery/s08/hackney-label.png" alt="" draggable={false} />
        </div>

        <svg className={`widget-s08-hackney__arm${playing ? ' is-engaged' : ''}`} viewBox="0 0 90 100" width="88" height="98" aria-hidden="true">
          <circle cx="16" cy="16" r="8.5" fill="#232328" />
          <circle cx="16" cy="16" r="4.2" fill="#f2f3f5" />
          <path d="M16 18 L27 56 L58 80" fill="none" stroke="#f2f3f5" strokeWidth="3.2" strokeLinecap="round" strokeLinejoin="round" />
          <rect x="52" y="73" width="11" height="7" rx="1.5" transform="rotate(36 57 76)" fill="#e8eaee" />
        </svg>

        <div className="widget-s08-hackney__tools" data-workflow-interactive>
          <button type="button" className="widget-glass-icon" title="选择本地音频" aria-label="选择本地音频"
            onClick={() => inputRef.current?.click()}><Upload size={13} aria-hidden="true" /></button>
          {src && <a className="widget-glass-icon" href={src} download={hasUpstream ? 'PlinthArc-audio.mp4' : (local?.name || 'audio')}
            title="下载音频" aria-label="下载音频"><Download size={13} aria-hidden="true" /></a>}
        </div>
      </div>

      <div className="widget-s08-hackney__sleeve" data-workflow-interactive>
        <div className="widget-s08-hackney__controls">
          <button type="button" className="widget-s08-hackney__btn" onClick={() => seekBy(-5)} aria-label="后退 5 秒">
            <SkipBack size={18} fill="currentColor" aria-hidden="true" />
          </button>
          <button type="button" className="widget-s08-hackney__btn widget-s08-hackney__btn--main" onClick={togglePlay}
            aria-label={playing ? '暂停音频' : '播放音频'}>
            {playing ? <Pause size={20} fill="currentColor" aria-hidden="true" /> : <Play size={20} fill="currentColor" aria-hidden="true" />}
          </button>
          <button type="button" className="widget-s08-hackney__btn" onClick={() => seekBy(5)} aria-label="前进 5 秒">
            <SkipForward size={18} fill="currentColor" aria-hidden="true" />
          </button>
        </div>
        <h2 className="widget-s08-hackney__title" title={trackTitle}>{trackTitle}</h2>
        <p className="widget-s08-hackney__artist" title={trackSub}>{trackSub}</p>
      </div>
    </article>

    {/* Bottom Card: s08 Retro Dot-Matrix Deck — Progress Bar Control */}
    <article className="widget-s08-deck">
      <div className="widget-s08-deck__head" data-workflow-drag-handle>
        <DotMatrixBanner text="AUDIO > DECK-32K" />
      </div>

      <div className="widget-s08-deck__body" data-workflow-interactive>
        <button type="button" className="widget-s08-deck__knob-box" onClick={togglePlay}
          aria-label={playing ? '暂停音频' : '播放音频'}>
          <img className="widget-s08-deck__knob" src="/gallery/s08/spotify-knob.png" alt="" draggable={false} />
        </button>

        <div className="widget-s08-deck__panel">
          <div className="widget-s08-deck__top">
            <img className="widget-s08-deck__cover" src="/gallery/s08/spotify-cover.png" alt="" draggable={false} />
            <div className="widget-s08-deck__meta">
              <div className="widget-s08-deck__title" title={trackTitle}>{trackTitle}</div>
              <div className="widget-s08-deck__sub" title={trackSub}>{trackSub}</div>
            </div>
          </div>

          <div
            className="widget-s08-deck__bar"
            role="slider"
            aria-label="播放进度"
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={Math.round(pct)}
            tabIndex={0}
            onPointerDown={onBarPointerDown}
            onPointerMove={onBarPointerMove}
            onKeyDown={(e) => {
              if (e.key === 'ArrowLeft') { e.preventDefault(); seekBy(-5) }
              if (e.key === 'ArrowRight') { e.preventDefault(); seekBy(5) }
            }}
          >
            <div className="widget-s08-deck__fill" style={{ width: `${pct}%` }} />
          </div>

          <div className="widget-s08-deck__foot">
            <div className="widget-s08-deck__times">
              <span className="widget-s08-deck__cur">{displayCur}</span>
              <span className="widget-s08-deck__tot">{displayDur}</span>
            </div>
            <span className="widget-s08-deck__badge" aria-hidden="true">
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
  </div>
}
