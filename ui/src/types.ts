import { API } from './api'
import type { GraphSubmission } from './workflowExecution'
import { initialImageId, type H3Model, type H3Request } from './workflow'

export type SettingsInput = { model_dir: string; output_dir: string; backend: string }
export type Settings = SettingsInput & { engine: string; model_ready?: boolean; engine_ready?: boolean }
export type DirectoryKey = 'model_dir' | 'output_dir'
export type DirectoryAction = 'choose' | 'open'
export type ThemePreference = 'system' | 'light' | 'dark'
export type Generation = { prompt: string; width: number; height: number; steps: number; seed: number; offload_to_cpu: boolean }
export type Wiring = { components: Record<string, string>; sampler: string; weight_storage?: 'disk'; vram_budget_gib?: 2 }
export type ImageRequest = Generation & { plugin_id?: string; wiring?: Wiring; ref_images?: string[] }
export type Run = {
  id: string
  status: 'running' | 'succeeded' | 'failed' | 'interrupted'
  progress?: number | null
  error?: string | null
  request?: ImageRequest | (H3Request & { wiring?: Wiring })
  report?: { generation?: Omit<Generation, 'offload_to_cpu'>; offload_to_cpu?: boolean; engine_ms?: number; output_sha256?: string } | null
}
export type Submission = GraphSubmission
export type CatalogModel = H3Model & {
  components?: Record<string, string>
  component_names?: Record<string, string>
}

export const submissionKey = 'plintharc-submission'
export const themePreferenceKey = 'plintharc.theme'
export const defaultSettings: Settings = { model_dir: '', output_dir: '', engine: '', backend: 'cpu' }

export const statuses: Record<Run['status'], string> = {
  running: '生成中', succeeded: '已完成', failed: '失败', interrupted: '已中断',
}
export const statusTones: Record<Run['status'], string> = {
  running: 'primary', succeeded: 'success', failed: 'danger', interrupted: 'warning',
}

export function readLocal<T>(key: string): T | null {
  try {
    return JSON.parse(window.localStorage.getItem(key) ?? 'null') as T | null
  } catch {
    return null
  }
}

export function writeLocal(key: string, value: unknown) {
  try {
    if (value === null) window.localStorage.removeItem(key)
    else window.localStorage.setItem(key, JSON.stringify(value))
  } catch {
    // 禁用本地存储时，当前页面里的草稿仍可使用。
  }
}

export function initialSubmission(): Submission | null {
  const saved = readLocal<Partial<Submission>>(submissionKey)
  if (typeof saved?.body !== 'string' || typeof saved.key !== 'string') return null
  if (saved.next && (typeof saved.next.key !== 'string' || typeof saved.next.body !== 'string'
    || typeof saved.next.nodeId !== 'string')) return null
  if (saved.next) {
    try {
      const video = JSON.parse(saved.next.body)
      if (video?.operation !== 'video.image_to_video@1' || !video.inputs || typeof video.inputs !== 'object') return null
    } catch { return null }
  }
  return { ...saved, key: saved.key, body: saved.body, nodeId: saved.nodeId ?? initialImageId }
}

export function runRoute(id: string): string {
  return `/runs/${encodeURIComponent(id)}`
}

export function runTitle(run: Run): string {
  if (run.request && 'operation' in run.request) return run.request.params.prompt || '视频生成'
  return (run.request ?? run.report?.generation)?.prompt || '图像生成'
}

export function runSize(run: Run): string {
  if (run.request && 'operation' in run.request) {
    const { width, height, frames } = run.request.params
    return `${width} × ${height} · ${frames} 帧`
  }
  const generation = run.report?.generation ?? run.request
  return generation ? `${generation.width} × ${generation.height}` : ''
}

export function runImage(run: Run): string {
  return `${API}${runRoute(run.id)}/image`
}

export function runVideo(run: Run): string {
  return `${API}/assets/${encodeURIComponent(run.id)}`
}
