import { useCallback, useEffect, useRef, useState, type CSSProperties, type PointerEvent as ReactPointerEvent } from 'react'
import type { GallerySetMeta, GallerySetProps } from '../../types'
import './style.css'

export const meta: GallerySetMeta = {
  id: 's14',
  title: '暗色玻璃配置卡 One Config',
  source: '灯野鹿',
  ref: '/gallery/refs/s14.jpg',
  width: 1080,
  height: 1440,
  backdrop: '#000000',
  motion: [
    '入场：暗色玻璃主卡轻柔上浮淡入，底部蓝白辉光渐亮，右侧折线面积图自左向右描边展开。',
    '底缘辉光：卡片底部冰白与皇家蓝光晕缓慢呼吸并微幅横向流动，模拟通电玻璃背光。',
    '折线微光：蓝光收益曲线持续流淌柔和脉冲高光；悬停卡片时微抬 3px，折线与外发光同步增强。',
    'Upload 按钮：表面定时掠过细腻高光；悬停上浮增亮，点击触发上传中与完成态反馈，并联动刷新收益胶囊。',
    '阶梯滑块：支持拖拽或点击轨道、档位标签调节（Basic / Average / High），盾形白滑块平滑跟随并联动曲线幅度。',
  ],
}

type UploadState = 'idle' | 'uploading' | 'done'

const DEFAULT_SLIDER = 84.9

export default function S14ConfigDark({ replay }: GallerySetProps) {
  const [slider, setSlider] = useState(DEFAULT_SLIDER)
  const [dragging, setDragging] = useState(false)
  const [uploadState, setUploadState] = useState<UploadState>('idle')
  const [bonus, setBonus] = useState(0)
  const trackRef = useRef<HTMLDivElement>(null)
  const timersRef = useRef<number[]>([])

  useEffect(() => {
    return () => {
      timersRef.current.forEach((id) => window.clearTimeout(id))
    }
  }, [])

  const updateFromClientX = useCallback((clientX: number) => {
    const el = trackRef.current
    if (!el) return
    const rect = el.getBoundingClientRect()
    if (rect.width <= 0) return
    const ratio = (clientX - rect.left) / rect.width
    const clamped = Math.max(4, Math.min(98, ratio * 100))
    setSlider(Number(clamped.toFixed(1)))
  }, [])

  const onTrackPointerDown = (event: ReactPointerEvent<HTMLDivElement>) => {
    event.currentTarget.setPointerCapture(event.pointerId)
    setDragging(true)
    updateFromClientX(event.clientX)
  }

  const onTrackPointerMove = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (!dragging) return
    updateFromClientX(event.clientX)
  }

  const onTrackPointerUp = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (!dragging) return
    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId)
    }
    setDragging(false)
  }

  const handleUpload = () => {
    if (uploadState === 'uploading') return
    timersRef.current.forEach((id) => window.clearTimeout(id))
    timersRef.current = []
    setUploadState('uploading')
    const t1 = window.setTimeout(() => {
      setUploadState('done')
      setBonus((prev) => prev + 120)
    }, 650)
    const t2 = window.setTimeout(() => {
      setUploadState('idle')
    }, 2200)
    timersRef.current = [t1, t2]
  }

  // Subtle reactive coupling between slider position and displayed pill revenue / chart lift
  const deltaRatio = (slider - DEFAULT_SLIDER) / 100
  const displayedAmount = Math.round(1500 + deltaRatio * 900 + bonus)
  const chartScaleY = (1 + deltaRatio * 0.14).toFixed(3)

  return (
    <div className="s14">
      <div className="s14-band" aria-hidden="true" />

      <article
        key={replay}
        className={`s14-card${uploadState === 'done' ? ' is-uploaded' : ''}`}
        style={{ '--s14-chart-sy': chartScaleY } as CSSProperties}
      >
        {/* Ambient bottom-edge blue & ice-white glow */}
        <div className="s14-glow" aria-hidden="true">
          <div className="s14-glow__left" />
          <div className="s14-glow__right" />
          <div className="s14-glow__rim" />
        </div>

        {/* Header copy */}
        <header className="s14-header">
          <h2 className="s14-title">One config to rule them all</h2>
          <p className="s14-desc">
            Centralized setup for apps and packages — no more duplicate
            <br />
            configs, just clean and consistent tooling across the board.
          </p>
        </header>

        {/* Revenue pill */}
        <div className={`s14-pill${bonus > 0 ? ' is-bumped' : ''}`}>
          +${displayedAmount} in the last 14 days
        </div>

        {/* Dashed gridlines & Y-axis labels */}
        <div className="s14-grid" aria-hidden="true">
          <div className="s14-grid-row s14-grid-row--20k">
            <span className="s14-grid-label">20K</span>
            <span className="s14-grid-dot" />
            <span className="s14-grid-line" />
          </div>
          <div className="s14-grid-row s14-grid-row--15k">
            <span className="s14-grid-label">15K</span>
            <span className="s14-grid-dot" />
            <span className="s14-grid-line" />
          </div>
          <div className="s14-grid-row s14-grid-row--10k">
            <span className="s14-grid-label">10K</span>
            <span className="s14-grid-dot" />
            <span className="s14-grid-line" />
          </div>
        </div>

        {/* Rising dark-blue area chart on the right */}
        <svg
          className="s14-chart"
          viewBox="0 0 632 550"
          width="632"
          height="550"
          aria-hidden="true"
        >
          <defs>
            <linearGradient id="s14-area-fill" x1="0" y1="190" x2="0" y2="395" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#2f49c8" stopOpacity="0.48" />
              <stop offset="55%" stopColor="#1e2d8a" stopOpacity="0.32" />
              <stop offset="100%" stopColor="#141d5c" stopOpacity="0.02" />
            </linearGradient>
            <linearGradient id="s14-line-grad" x1="200" y1="0" x2="632" y2="0" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#2c44c4" stopOpacity="0.18" />
              <stop offset="46%" stopColor="#3555f2" stopOpacity="0.88" />
              <stop offset="72%" stopColor="#4f74ff" stopOpacity="1" />
              <stop offset="92%" stopColor="#3149b8" stopOpacity="0.42" />
              <stop offset="100%" stopColor="#263890" stopOpacity="0.18" />
            </linearGradient>
            <linearGradient id="s14-line-pulse" x1="380" y1="0" x2="620" y2="0" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#8db2ff" stopOpacity="0" />
              <stop offset="50%" stopColor="#9ec5ff" stopOpacity="0.95" />
              <stop offset="100%" stopColor="#8db2ff" stopOpacity="0" />
            </linearGradient>
            <filter id="s14-line-glow" x="-15%" y="-30%" width="130%" height="160%">
              <feGaussianBlur stdDeviation="4" result="blur" />
              <feMerge>
                <feMergeNode in="blur" />
                <feMergeNode in="SourceGraphic" />
              </feMerge>
            </filter>
          </defs>

          <g className="s14-chart-group">
            <path
              className="s14-chart-area"
              d="M 188 352 C 208 326, 228 322, 248 338 C 266 352, 286 352, 304 332 C 322 314, 344 316, 360 338 C 374 352, 390 344, 398 312 C 406 280, 418 265, 434 268 C 446 270, 452 276, 460 272 C 468 266, 476 250, 492 241 C 504 236, 514 237, 524 226 C 534 218, 548 220, 560 230 C 568 236, 576 234, 584 217 C 594 202, 608 196, 634 195 L 634 390 L 188 390 Z"
              fill="url(#s14-area-fill)"
            />
            <path
              className="s14-chart-stroke"
              d="M 188 352 C 208 326, 228 322, 248 338 C 266 352, 286 352, 304 332 C 322 314, 344 316, 360 338 C 374 352, 390 344, 398 312 C 406 280, 418 265, 434 268 C 446 270, 452 276, 460 272 C 468 266, 476 250, 492 241 C 504 236, 514 237, 524 226 C 534 218, 548 220, 560 230 C 568 236, 576 234, 584 217 C 594 202, 608 196, 634 195"
              fill="none"
              stroke="url(#s14-line-grad)"
              strokeWidth="2.4"
              strokeLinecap="round"
              filter="url(#s14-line-glow)"
            />
            <path
              className="s14-chart-shimmer"
              d="M 388 336 C 394 322, 396 318, 398 312 C 406 280, 418 265, 434 268 C 446 270, 452 276, 460 272 C 468 266, 476 250, 492 241 C 504 236, 514 237, 524 226 C 534 218, 548 220, 560 230 C 568 236, 576 234, 584 217 C 594 202, 608 196, 634 195"
              fill="none"
              stroke="url(#s14-line-pulse)"
              strokeWidth="2.2"
              strokeLinecap="round"
            />
          </g>
        </svg>

        {/* Full-width dashed horizon line passing behind Upload button */}
        <div className="s14-horizon" aria-hidden="true" />

        {/* Glowing blue Upload button */}
        <button
          type="button"
          className={`s14-upload s14-upload--${uploadState}`}
          onClick={handleUpload}
          aria-live="polite"
        >
          <span className="s14-upload__shine" aria-hidden="true" />
          {uploadState === 'done' ? (
            <svg className="s14-upload__icon" viewBox="0 0 28 22" width="28" height="22" aria-hidden="true">
              <path
                d="M7 11.5 L12 16.5 L21.5 6"
                fill="none"
                stroke="#e8f3ff"
                strokeWidth="2.6"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
          ) : (
            <svg className="s14-upload__icon" viewBox="0 0 30 23" width="29" height="22" aria-hidden="true">
              <path
                d="M23.5 19.8H8.2C4.7 19.8 2 17.2 2 13.8C2 10.8 4.2 8.4 7.1 7.9C8.1 4.2 11.4 1.5 15.4 1.5C19.8 1.5 23.4 4.8 23.9 9.1C26.5 9.6 28.4 11.8 28.4 14.5C28.4 17.4 26.2 19.8 23.5 19.8Z"
                fill="#c8dcff"
                fillOpacity="0.92"
              />
              <path
                className="s14-upload__arrow"
                d="M15.2 16.2V9.2M15.2 9.2L12.1 12.2M15.2 9.2L18.3 12.2"
                fill="none"
                stroke="#2563eb"
                strokeWidth="2.3"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
          )}
          <span className="s14-upload__label">
            {uploadState === 'uploading' ? 'Uploading…' : uploadState === 'done' ? 'Uploaded' : 'Upload'}
          </span>
        </button>

        {/* Inset glass slider panel */}
        <section className="s14-panel" aria-label="Tier configuration slider">
          <div className="s14-panel-row s14-panel-row--top">
            <button type="button" className="s14-tier-btn" onClick={() => setSlider(12)}>Basic</button>
            <button type="button" className="s14-tier-btn s14-tier-btn--mid" onClick={() => setSlider(50)}>Average</button>
            <button type="button" className="s14-tier-btn s14-tier-btn--right" onClick={() => setSlider(84.9)}>High</button>
          </div>

          <div
            ref={trackRef}
            className={`s14-track${dragging ? ' is-dragging' : ''}`}
            role="slider"
            tabIndex={0}
            aria-label="Config scale"
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={Math.round(slider)}
            onPointerDown={onTrackPointerDown}
            onPointerMove={onTrackPointerMove}
            onPointerUp={onTrackPointerUp}
            onPointerCancel={onTrackPointerUp}
            onKeyDown={(e) => {
              if (e.key === 'ArrowLeft') setSlider((v) => Math.max(4, Number((v - 5).toFixed(1))))
              if (e.key === 'ArrowRight') setSlider((v) => Math.min(98, Number((v + 5).toFixed(1))))
            }}
          >
            <div className="s14-track__base" />
            <div className="s14-track__fill" style={{ width: `${slider}%` }} />
            <div className="s14-thumb" style={{ left: `${slider}%` }}>
              <svg viewBox="0 0 18 28" width="18" height="28" aria-hidden="true">
                <path
                  d="M3.2 0.8 H14.8 C16.2 0.8 17.2 1.8 17.2 3.2 V17.2 C17.2 18.6 16.5 19.9 15.4 20.8 L10.3 26.2 C9.6 27 8.4 27 7.7 26.2 L2.6 20.8 C1.5 19.9 0.8 18.6 0.8 17.2 V3.2 C0.8 1.8 1.8 0.8 3.2 0.8 Z"
                  fill="#f4f7ff"
                />
                <line
                  x1="9"
                  y1="14"
                  x2="9"
                  y2="21.5"
                  stroke="#c5d2ec"
                  strokeWidth="1.2"
                  strokeLinecap="round"
                />
              </svg>
            </div>
          </div>

          <div className="s14-panel-row s14-panel-row--bot">
            <span>1 Lacs</span>
            <span className="s14-panel-val--mid">50 Lacs</span>
            <span className="s14-panel-val--right">1 Cr.</span>
          </div>
        </section>
      </article>
    </div>
  )
}
