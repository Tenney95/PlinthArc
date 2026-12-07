import { API, request, RequestError } from './api'

export type RunSubmission = { nodeId: string; key: string; body: string }
export type GraphSubmission = RunSubmission & {
  /** Present while resolving the source image. Both idempotency keys survive a reload. */
  next?: RunSubmission
  sourceRunId?: string
}

type ObservedRun = {
  id: string; status: string; error?: string | null
  report?: { output_sha256?: string } | null
}

export function sameImageRequest(previous: unknown, next: unknown): boolean {
  function canonical(value: unknown): unknown {
    if (Array.isArray(value)) return value.map(canonical)
    if (!value || typeof value !== 'object') return value
    return Object.fromEntries(Object.entries(value).filter(([, item]) => item != null)
      .sort(([left], [right]) => left.localeCompare(right)).map(([key, item]) => [key, canonical(item)]))
  }
  return JSON.stringify(canonical(previous)) === JSON.stringify(canonical(next))
}

async function frameFromRun(run: ObservedRun): Promise<string> {
  const digest = run.report?.output_sha256
  if (!digest || !/^[a-f0-9]{64}$/.test(digest)) throw new RequestError(422, '图像回执缺少首帧摘要。')
  const response = await fetch(API + '/runs/' + encodeURIComponent(run.id) + '/image', { cache: 'no-store' })
  if (!response.ok) throw new RequestError(response.status, '无法读取已生成的首帧图片。')
  const image = await response.blob()
  const asset = await request<{ asset_id: string }>('/assets', {
    method: 'POST', headers: { 'Content-Type': 'image/png' }, body: image,
  })
  if (asset.asset_id !== digest) throw new RequestError(422, '图片内容已变化，与生图回执摘要不匹配。')
  return asset.asset_id
}

export async function executeSubmission<T extends ObservedRun>(initial: GraphSubmission,
  checkpoint: (state: GraphSubmission) => void, observed: (id: string, run: T) => void) {
  const submit = (plan: RunSubmission) => request<T>('/runs', {
    method: 'POST', headers: { 'Content-Type': 'application/json', 'Idempotency-Key': plan.key }, body: plan.body,
  })
  let plan = initial
  if (plan.next) {
    const destination = plan.next
    const readRun = (id: string) => request<T>('/runs/' + encodeURIComponent(id))
    let image = plan.sourceRunId ? await readRun(plan.sourceRunId) : await submit(plan)
    checkpoint({ ...plan, sourceRunId: image.id })
    observed(plan.nodeId, image)
    while (image.status === 'running') {
      await new Promise((resolve) => setTimeout(resolve, 1200))
      image = await readRun(image.id)
    }
    observed(plan.nodeId, image)
    if (image.status !== 'succeeded') throw new RequestError(422, image.error || '上游生图失败，请检查图像生成节点。')
    const firstFrame = await frameFromRun(image)
    const body = JSON.parse(destination.body)
    body.inputs.first_frame = firstFrame
    plan = { ...destination, body: JSON.stringify(body) }
    checkpoint(plan)
  }
  const run = await submit(plan)
  observed(plan.nodeId, run)
}
