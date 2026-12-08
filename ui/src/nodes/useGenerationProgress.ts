import { useEffect, useRef, useState } from 'react'
import type { Run } from '../types'

export type GenerationProgress = {
  /** 0..100 integer percentage */
  percent: number
  /** 0..1 normalized ring ratio */
  ratio: number
  /** Short Chinese label shown above the percentage */
  label: string
  /** Visual state class for the ring */
  tone: 'idle' | 'running' | 'succeeded' | 'failed'
}

function normalizeServerProgress(raw: number | null | undefined): number | null {
  if (typeof raw !== 'number' || !Number.isFinite(raw)) return null
  const pct = raw <= 1 ? raw * 100 : raw
  return Math.max(0, Math.min(100, Math.round(pct)))
}

/**
 * Synchronizes the circular progress ring with live generation state.
 * Uses server-reported `run.progress` when available, otherwise advances smoothly
 * along an asymptotic curve calibrated to `estimatedSeconds` while running, and
 * snaps to 100% upon completion.
 */
export function useGenerationProgress(
  run: Run | undefined,
  working: boolean,
  estimatedSeconds: number,
): GenerationProgress {
  const [simulated, setSimulated] = useState(0)
  const startedAtRef = useRef<number | null>(null)
  const lastRunIdRef = useRef<string | undefined>(run?.id)

  useEffect(() => {
    if (run?.id !== lastRunIdRef.current) {
      lastRunIdRef.current = run?.id
      if (working) {
        startedAtRef.current = Date.now()
        setSimulated(6)
      }
    }
  }, [run?.id, working])

  useEffect(() => {
    if (!working) {
      startedAtRef.current = null
      return
    }
    if (startedAtRef.current === null) {
      startedAtRef.current = Date.now()
      setSimulated((prev) => Math.max(prev, 6))
    }
    const tauMs = Math.max(4000, estimatedSeconds * 1000)
    const timer = window.setInterval(() => {
      const elapsed = Date.now() - (startedAtRef.current ?? Date.now())
      // Asymptotically approaches 94% so it never stalls prematurely before backend completion.
      const next = Math.min(94, Math.max(6, Math.round(6 + 88 * (1 - Math.exp(-elapsed / tauMs)))))
      setSimulated(next)
    }, 220)
    return () => window.clearInterval(timer)
  }, [working, estimatedSeconds])

  const serverPct = normalizeServerProgress(run?.progress)

  if (working) {
    const percent = serverPct ?? simulated
    return { percent, ratio: percent / 100, label: '生成进度', tone: 'running' }
  }
  if (run?.status === 'succeeded') {
    return { percent: 100, ratio: 1, label: '已完成', tone: 'succeeded' }
  }
  if (run?.status === 'failed') {
    const percent = serverPct ?? simulated
    return { percent, ratio: percent / 100, label: '生成失败', tone: 'failed' }
  }
  if (run?.status === 'interrupted') {
    const percent = serverPct ?? simulated
    return { percent, ratio: percent / 100, label: '已中断', tone: 'failed' }
  }
  return { percent: 0, ratio: 0, label: '生成进度', tone: 'idle' }
}
