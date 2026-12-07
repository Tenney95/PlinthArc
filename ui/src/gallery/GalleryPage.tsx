import { useEffect, useMemo, useRef, useState, type CSSProperties } from 'react'
import { ArrowLeft, Columns2, Eye, Layers, RotateCcw, Square } from 'lucide-react'
import type { GallerySetModule } from './types'
import './gallery.css'

const modules = import.meta.glob<GallerySetModule>('./sets/*/index.tsx', { eager: true })
const sets = Object.values(modules)
  .filter((mod) => mod?.meta && mod.default)
  .sort((a, b) => a.meta.id.localeCompare(b.meta.id))

type CompareMode = 'replica' | 'split' | 'overlay' | 'reference'

function useStageScale(width: number, height: number, padding = 48) {
  const host = useRef<HTMLDivElement>(null)
  const [scale, setScale] = useState(1)
  useEffect(() => {
    const element = host.current
    if (!element) return
    const update = () => {
      const { clientWidth, clientHeight } = element
      setScale(Math.max(0.1, Math.min((clientWidth - padding) / width, (clientHeight - padding) / height)))
    }
    update()
    const observer = new ResizeObserver(update)
    observer.observe(element)
    return () => observer.disconnect()
  }, [width, height, padding])
  return { host, scale }
}

function currentSetId() {
  const match = /^#\/gallery\/?([^/?]*)/.exec(window.location.hash)
  return match?.[1] || sets[0]?.meta.id || ''
}

export function GalleryPage() {
  const [activeId, setActiveId] = useState(currentSetId)
  const [mode, setMode] = useState<CompareMode>('replica')
  const [opacity, setOpacity] = useState(50)
  const [replay, setReplay] = useState(0)
  const active = useMemo(() => sets.find((set) => set.meta.id === activeId) ?? sets[0], [activeId])

  useEffect(() => {
    const sync = () => setActiveId(currentSetId())
    window.addEventListener('hashchange', sync)
    return () => window.removeEventListener('hashchange', sync)
  }, [])

  useEffect(() => {
    document.documentElement.dataset.gallery = 'true'
    return () => { delete document.documentElement.dataset.gallery }
  }, [])

  const width = active?.meta.width ?? 1080
  const height = active?.meta.height ?? 1440
  const split = mode === 'split'
  const contentWidth = split ? width * 2 + 40 : width
  const { host, scale } = useStageScale(contentWidth, height)

  function choose(id: string) {
    window.location.hash = `#/gallery/${id}`
    setReplay((value) => value + 1)
  }

  if (!active) {
    return <main className="gallery-page gallery-page--empty">
      <p>还没有参考卡片集。在 <code>src/gallery/sets/</code> 下添加后会自动出现。</p>
      <a href="#/">返回画布</a>
    </main>
  }

  const Replica = active.default
  const stageStyle = { width, height, background: active.meta.backdrop } as CSSProperties

  return <main className="gallery-page">
    <aside className="gallery-sidebar" aria-label="参考模板">
      <header className="gallery-sidebar__head">
        <a className="gallery-back" href="#/"><ArrowLeft size={15} aria-hidden="true" />返回画布</a>
        <h1>参考模板</h1>
        <p>{sets.length} 组卡片 · 1:1 复刻与动效推演</p>
      </header>
      <nav className="gallery-sidebar__list">
        {sets.map(({ meta }) => <button key={meta.id} type="button"
          className={`gallery-set-item${meta.id === active.meta.id ? ' is-active' : ''}`}
          aria-current={meta.id === active.meta.id || undefined} onClick={() => choose(meta.id)}>
          <img src={meta.ref} alt="" loading="lazy" />
          <span><strong>{meta.title}</strong><small>{meta.id.toUpperCase()} · {meta.source}</small></span>
        </button>)}
      </nav>
      {active.meta.motion?.length ? <section className="gallery-motion">
        <h2>推测动效</h2>
        <ul>{active.meta.motion.map((line) => <li key={line}>{line}</li>)}</ul>
      </section> : null}
    </aside>

    <section className="gallery-main">
      <header className="gallery-toolbar">
        <div className="gallery-toolbar__title">
          <strong>{active.meta.title}</strong>
          <span>{active.meta.source} · {width}×{height}</span>
        </div>
        <div className="gallery-segmented" role="radiogroup" aria-label="对照方式">
          {([
            ['replica', '复刻', Square],
            ['split', '并排', Columns2],
            ['overlay', '叠加', Layers],
            ['reference', '原图', Eye],
          ] as const).map(([value, label, Icon]) => <button key={value} type="button" role="radio"
            aria-checked={mode === value} onClick={() => setMode(value)}>
            <Icon size={14} aria-hidden="true" />{label}
          </button>)}
        </div>
        {mode === 'overlay' && <label className="gallery-opacity">
          原图透明度
          <input type="range" min={0} max={100} value={opacity} onChange={(event) => setOpacity(Number(event.target.value))} />
          <output>{opacity}%</output>
        </label>}
        <button type="button" className="gallery-replay" onClick={() => setReplay((value) => value + 1)}>
          <RotateCcw size={14} aria-hidden="true" />重播动效
        </button>
      </header>

      <div className="gallery-viewport" ref={host} style={{ background: active.meta.backdrop }}>
        <div className="gallery-stage-frame" style={{ width: contentWidth * scale, height: height * scale }}>
        <div className="gallery-stage-scaler" style={{ transform: `scale(${scale})` }}>
          {split && <div className="gallery-stage gallery-stage--ref" style={stageStyle}>
            <img src={active.meta.ref} alt={`${active.meta.title} 原图`} />
          </div>}
          {mode !== 'reference' && <div className="gallery-stage" style={stageStyle} data-set={active.meta.id}>
            <Replica key={`${active.meta.id}-${replay}`} replay={replay} />
            {mode === 'overlay' && <img className="gallery-overlay" src={active.meta.ref} alt=""
              style={{ opacity: opacity / 100 }} />}
          </div>}
          {mode === 'reference' && <div className="gallery-stage gallery-stage--ref" style={stageStyle}>
            <img src={active.meta.ref} alt={`${active.meta.title} 原图`} />
          </div>}
        </div>
        </div>
      </div>
    </section>
  </main>
}
