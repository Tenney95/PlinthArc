import { useEffectEvent, useLayoutEffect, useRef, type ReactNode } from 'react'
import { createPortal } from 'react-dom'

type Props = {
  x: number
  y: number
  label: string
  children: ReactNode
  onDismiss(restoreFocus: boolean): void
}

const VIEWPORT_GAP = 8

export function WorkflowContextMenu({ x, y, label, children, onDismiss }: Props) {
  const menu = useRef<HTMLDivElement>(null)
  const dismiss = useEffectEvent(onDismiss)

  useLayoutEffect(() => {
    const element = menu.current
    if (!element) return

    function place() {
      if (!element) return
      const { width, height } = element.getBoundingClientRect()
      element.style.left = `${Math.max(VIEWPORT_GAP, Math.min(x, window.innerWidth - width - VIEWPORT_GAP))}px`
      element.style.top = `${Math.max(VIEWPORT_GAP, Math.min(y, window.innerHeight - height - VIEWPORT_GAP))}px`
    }

    function dismissOutside(event: PointerEvent) {
      if (event.target instanceof Node && !element?.contains(event.target)) dismiss(false)
    }

    place()
    element.querySelector<HTMLButtonElement>('button:not(:disabled)')?.focus({ preventScroll: true })
    window.addEventListener('resize', place)
    document.addEventListener('pointerdown', dismissOutside, true)
    return () => {
      window.removeEventListener('resize', place)
      document.removeEventListener('pointerdown', dismissOutside, true)
    }
  }, [x, y, label])

  return createPortal(<div ref={menu} className="workflow-context-menu ui-menu ui-pad-sm" role="group" aria-label={label}
    onContextMenu={(event) => event.preventDefault()}
    onBlur={(event) => {
      if (event.relatedTarget instanceof Node && !event.currentTarget.contains(event.relatedTarget)) onDismiss(false)
    }}
    onKeyDown={(event) => {
      if (event.key !== 'Escape') return
      event.preventDefault()
      event.stopPropagation()
      onDismiss(true)
    }}>
    {children}
  </div>, document.body)
}
