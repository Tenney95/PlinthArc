import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { errorText, request } from '../api'
import { pluginName, type Plugin } from '../PluginManager'
import {
  readLocal, runRoute, themePreferenceKey, writeLocal,
  type CatalogModel, type Run, type Settings, type ThemePreference,
} from '../types'
import { modelId, modelName, pluginModel, type ModelChoice } from '../workflow'

export function useWorkspaceRuntime() {
  const [theme, setTheme] = useState<ThemePreference>(() => {
    const saved = readLocal<ThemePreference>(themePreferenceKey)
    return saved === 'light' || saved === 'dark' ? saved : 'system'
  })
  const [settings, setSettings] = useState<Settings | null>(null)
  const [settingsError, setSettingsError] = useState('')
  const [catalog, setCatalog] = useState<CatalogModel[] | null>(null)
  const [h3ModelsError, setH3ModelsError] = useState('')
  const h3ModelListRequest = useRef(0)
  const [plugins, setPlugins] = useState<Plugin[] | null>(null)
  const [pluginsLoading, setPluginsLoading] = useState(false)
  const [pluginsError, setPluginsError] = useState('')
  const pluginListRequest = useRef(0)
  const [runs, setRuns] = useState<Run[]>([])
  const [historyReady, setHistoryReady] = useState(false)
  const [refreshing, setRefreshing] = useState(false)
  const [historyError, setHistoryError] = useState('')
  const [pollError, setPollError] = useState('')
  const [selectedRunId, setSelectedRunId] = useState<string | null>(null)

  useLayoutEffect(() => {
    const system = window.matchMedia('(prefers-color-scheme: dark)')
    const sync = () => {
      document.documentElement.dataset.theme = theme === 'system' ? (system.matches ? 'dark' : 'light') : theme
    }
    sync()
    if (theme !== 'system') return
    system.addEventListener('change', sync)
    return () => system.removeEventListener('change', sync)
  }, [theme])

  const changeTheme = useCallback((value: ThemePreference) => {
    setTheme(value)
    writeLocal(themePreferenceKey, value)
  }, [])

  const loadSettings = useCallback(async (signal?: AbortSignal) => {
    try {
      const next = await request<Settings>('/settings', { signal })
      if (!signal?.aborted) {
        setSettings(next)
        setSettingsError('')
      }
    } catch (error) {
      if (!signal?.aborted) setSettingsError(errorText(error))
    }
  }, [])

  const loadRuns = useCallback(async (signal?: AbortSignal) => {
    setRefreshing(true)
    try {
      const next = await request<Run[]>('/runs', { signal })
      if (!signal?.aborted) {
        setRuns((current) => next.map((run) => {
          const existing = current.find((item) => item.id === run.id)
          return run.status === 'running' && existing && existing.status !== 'running' ? existing : run
        }))
        setHistoryError('')
        setHistoryReady(true)
        setSelectedRunId((current) => current && next.some((run) => run.id === current) ? current : next[0]?.id ?? null)
      }
    } catch (error) {
      if (!signal?.aborted) {
        setHistoryReady(false)
        setHistoryError(errorText(error))
      }
    } finally {
      if (!signal?.aborted) setRefreshing(false)
    }
  }, [])

  const loadPlugins = useCallback(async (signal?: AbortSignal) => {
    const sequence = ++pluginListRequest.current
    const current = () => !signal?.aborted && sequence === pluginListRequest.current
    setPluginsLoading(true)
    try {
      const next = await request<Plugin[]>('/plugins', { signal })
      if (current()) {
        setPlugins(next)
        setPluginsError('')
      }
    } catch (error) {
      if (current()) setPluginsError(errorText(error))
    } finally {
      if (current()) setPluginsLoading(false)
    }
  }, [])

  const loadCatalog = useCallback(async (signal?: AbortSignal) => {
    const sequence = ++h3ModelListRequest.current
    const current = () => !signal?.aborted && sequence === h3ModelListRequest.current
    try {
      const next = await request<CatalogModel[]>('/models', { signal })
      if (current()) {
        setCatalog(next)
        setH3ModelsError('')
      }
    } catch (error) {
      if (current()) setH3ModelsError(errorText(error))
    }
  }, [])

  useEffect(() => {
    const controller = new AbortController()
    void loadSettings(controller.signal)
    void loadRuns(controller.signal)
    void loadPlugins(controller.signal)
    void loadCatalog(controller.signal)
    return () => controller.abort()
  }, [loadSettings, loadRuns, loadPlugins, loadCatalog])

  const runningIds = runs.filter((run) => run.status === 'running').map((run) => run.id).join(',')
  useEffect(() => {
    if (!runningIds) return
    const controller = new AbortController()
    const ids = runningIds.split(',')
    let timer: ReturnType<typeof setTimeout>
    async function poll() {
      const results = await Promise.allSettled(ids.map((id) => request<Run>(runRoute(id), { signal: controller.signal })))
      if (controller.signal.aborted) return
      const updated = results.flatMap((result) => result.status === 'fulfilled' ? [result.value] : [])
      setRuns((current) => current.map((run) => run.status === 'running'
        ? updated.find((next) => next.id === run.id) ?? run
        : run))
      setPollError(updated.length === ids.length ? '' : '运行状态读取中断，正在重试。')
      timer = setTimeout(() => void poll(), 1200)
    }
    timer = setTimeout(() => void poll(), 1200)
    return () => { controller.abort(); clearTimeout(timer) }
  }, [runningIds])

  const h3Models = catalog?.filter((item) => item.operations.some((operation) => operation.startsWith('video.'))) ?? null
  const modelReady = Boolean(settings?.model_dir) && settings?.model_ready !== false
  const engineReady = Boolean(settings?.engine) && settings?.engine_ready !== false
  const generationReady = engineReady && Boolean(settings?.output_dir && settings.backend)
  const modelOptions: { value: ModelChoice; label: string }[] = [
    { value: modelId as ModelChoice, label: modelName },
    ...(plugins ?? []).flatMap((plugin) => {
      const value = pluginModel(plugin.id)
      return value && plugin.enabled && plugin.available
        ? [{ value, label: `${pluginName(plugin)} · ${plugin.variant} (${plugin.revision})` }] : []
    }),
  ]
  const connectionMessage = settingsError || historyError || (runningIds && pollError)

  return {
    theme, changeTheme,
    settings, setSettings, settingsError, setSettingsError, loadSettings,
    catalog, setCatalog, h3Models, h3ModelsError, setH3ModelsError, loadCatalog,
    plugins, setPlugins, pluginsLoading, pluginsError, loadPlugins,
    runs, setRuns, historyReady, refreshing, runningIds, loadRuns,
    selectedRunId, setSelectedRunId,
    modelReady, engineReady, generationReady, modelOptions, connectionMessage,
  }
}
