import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { fileURLToPath } from 'node:url'
import { after, test } from 'node:test'
import { createServer } from 'vite'

const vite = await createServer({
  root: fileURLToPath(new URL('../', import.meta.url)), configFile: false,
  optimizeDeps: { noDiscovery: true, include: [] },
  server: { middlewareMode: true, hmr: false, watch: null }, appType: 'custom',
})
after(() => vite.close())
const { executeSubmission, sameImageRequest } = await vite.ssrLoadModule('/src/workflowExecution.ts')
const sha = 'a'.repeat(64)
const frame = { id: 'picture', status: 'succeeded', report: { output_sha256: sha } }
const video = { id: 'clip', status: 'running' }
const newPlan = () => ({
  nodeId: 'image', key: randomUUID(), body: JSON.stringify({ prompt: 'lake' }),
  next: { nodeId: 'video', key: randomUUID(), body: JSON.stringify({ inputs: {} }) },
})

test('an interrupted video submission resumes with the frozen frame digest and original key', async (t) => {
  let saved, attempts = 0
  const ids = [], keys = []
  const plan = newPlan()
  t.mock.method(globalThis, 'fetch', async (url, init) => {
    if (url.endsWith('/image')) return new Response(new Blob(['png'], { type: 'image/png' }))
    if (url.endsWith('/assets')) return Response.json({ asset_id: sha })
    assert.ok(url.endsWith('/runs'))
    keys.push(init.headers['Idempotency-Key'])
    if (keys.length === 1) return Response.json(frame)
    assert.deepEqual(JSON.parse(init.body).inputs, { first_frame: sha })
    if (++attempts === 1) throw new TypeError('connection interrupted after submission')
    return Response.json(video)
  })
  const record = (state) => { saved = structuredClone(state) }
  const observed = (_, run) => ids.push(run.id)
  await assert.rejects(executeSubmission(plan, record, observed), /interrupted/)
  assert.equal(saved.nodeId, 'video')
  await executeSubmission(saved, record, observed)
  assert.deepEqual(keys, [plan.key, plan.next.key, plan.next.key])
  assert.deepEqual(ids.filter((id) => id === 'clip'), ['clip'])
})

test('a completed source is reused and a changed PNG prevents video submission', async (t) => {
  const routes = []
  t.mock.method(globalThis, 'fetch', async (url) => {
    routes.push(url)
    if (url.endsWith('/runs/picture')) return Response.json(frame)
    if (url.endsWith('/image')) return new Response('changed')
    if (url.endsWith('/assets')) return Response.json({ asset_id: 'b'.repeat(64) })
    assert.fail('Unexpected video submission')
  })
  await assert.rejects(executeSubmission({ ...newPlan(), sourceRunId: 'picture' }, () => {}, () => {}), /摘要不匹配/)
  assert.equal(routes.length, 3)
})

test('a failed upstream job stops at the image node', async (t) => {
  const fetch = t.mock.method(globalThis, 'fetch', () => Response.json({ id: 'picture', status: 'failed', error: 'image encoder failed' }))
  await assert.rejects(executeSubmission(newPlan(), () => {}, () => {}), /image encoder failed/)
  assert.equal(fetch.mock.callCount(), 1)
})

test('image reuse compares effective inputs regardless of JSON key order', () => {
  const old = { seed: 42, wiring: { components: { vae: 'a', text_encoder: 'b' }, sampler: 'heun' } }
  const same = { wiring: { sampler: 'heun', components: { text_encoder: 'b', vae: 'a' } }, seed: 42 }
  assert.ok(sameImageRequest(old, same))
  assert.equal(sameImageRequest(old, { ...same, seed: 17 }), false)
})
