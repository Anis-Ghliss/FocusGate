import { useEffect, useState } from 'react'
import type { AppState, Settings, Stats } from '@/types'
import {
  DEFAULT_SETTINGS,
  DEFAULT_STATE,
  DEFAULT_STATS,
  getSettings,
  getState,
  getStats,
  watch,
} from '@/storage'

/** Live views over chrome.storage: initial read + subscription to changes. */

function useStored<T>(key: 'settings' | 'state' | 'stats', load: () => Promise<T>, initial: T) {
  const [value, setValue] = useState<T>(initial)
  const [loaded, setLoaded] = useState(false)
  useEffect(() => {
    let alive = true
    void load().then((v) => {
      if (alive) {
        setValue(v)
        setLoaded(true)
      }
    })
    const unwatch = watch<T>(key, (v) => setValue((prev) => ({ ...prev, ...v })))
    return () => {
      alive = false
      unwatch()
    }
    // load/initial are stable per hook instance; key is the real dependency
  }, [key])
  return { value, loaded }
}

export const useSettings = () => useStored<Settings>('settings', getSettings, DEFAULT_SETTINGS)
export const useAppState = () => useStored<AppState>('state', getState, DEFAULT_STATE)
export const useStats = () => useStored<Stats>('stats', getStats, DEFAULT_STATS)

/** Ticks every second; drives countdown displays. */
export function useNow(intervalMs = 1000): number {
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), intervalMs)
    return () => clearInterval(id)
  }, [intervalMs])
  return now
}

/** Applies the theme class to <html>. */
export function useTheme(theme: 'dark' | 'light'): void {
  useEffect(() => {
    document.documentElement.classList.toggle('dark', theme === 'dark')
    document.documentElement.classList.toggle('light', theme === 'light')
  }, [theme])
}
