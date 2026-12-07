import { chooseDirectory, isDesktop } from './desktop'

export const API = '/api/v1'

export class RequestError extends Error {
  constructor(readonly status: number, message: string) { super(message) }
}

export async function request<T>(route: string, init?: RequestInit): Promise<T> {
  const response = await fetch(`${API}${route}`, { cache: 'no-store', ...init })
  if (response.status === 204) return undefined as T
  const data: unknown = await response.json().catch(() => null)
  if (!response.ok) {
    const error = data && typeof data === 'object' && 'error' in data ? data.error : undefined
    throw new RequestError(response.status, typeof error === 'string' && error ? error : `请求失败（HTTP ${response.status}）`)
  }
  if (data === null) throw new Error('服务返回了无效的数据')
  return data as T
}

export function errorText(error: unknown): string {
  if (error instanceof TypeError) return '无法连接本地服务，请确认服务正在运行。'
  if (typeof error === 'string' && error) return error
  return error instanceof Error ? error.message : '发生未知错误'
}

export async function chooseLocalDirectory(start: string): Promise<string | null> {
  if (isDesktop()) return chooseDirectory(start)
  const { path } = await request<{ path: string | null }>('/settings/directories/choose', {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ start }),
  })
  return path
}
