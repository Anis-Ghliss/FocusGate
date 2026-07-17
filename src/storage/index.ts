import type { AppState, Settings, Stats } from '@/types'

/**
 * Typed wrapper around chrome.storage.local. Everything that must survive a
 * browser or extension restart lives here; nothing security- or timing-
 * critical is kept in memory (anti-cheat requirement).
 */

export const DEFAULT_SETTINGS: Settings = {
  blockedPatterns: [
    '*.youtube.com',
    '*.reddit.com',
    'x.com',
    'twitter.com',
    '*.instagram.com',
    '*.tiktok.com',
    '*.facebook.com',
    '*.twitch.tv',
  ],
  challenge: {
    providerId: 'leetcode',
    difficulty: 'medium',
    categories: ['random'],
  },
  cooldownMinutes: 90,
  unlockMinutes: 30,
  emergency: { enabled: true, perDay: 1 },
  quiz: { customBank: '', subjects: ['System design'] },
  ai: { geminiApiKey: '' },
  notifications: true,
  theme: 'dark',
}

export const DEFAULT_STATE: AppState = {
  cooldowns: {},
  unlocks: {},
  emergency: { date: '', used: 0 },
}

export const DEFAULT_STATS: Stats = {
  days: {},
  longestStreak: 0,
}

const KEYS = {
  settings: 'fg:settings',
  state: 'fg:state',
  stats: 'fg:stats',
} as const

type Key = keyof typeof KEYS

async function read<T>(key: Key, fallback: T): Promise<T> {
  const raw = await chrome.storage.local.get(KEYS[key])
  const value = raw[KEYS[key]]
  if (value === undefined) return fallback
  // Merge over defaults so new fields added in updates get sane values.
  return { ...fallback, ...(value as T) }
}

async function write<T>(key: Key, value: T): Promise<void> {
  await chrome.storage.local.set({ [KEYS[key]]: value })
}

export const getSettings = () => read<Settings>('settings', DEFAULT_SETTINGS)
export const setSettings = (s: Settings) => write('settings', s)

export const getState = () => read<AppState>('state', DEFAULT_STATE)
export const setState = (s: AppState) => write('state', s)

export const getStats = () => read<Stats>('stats', DEFAULT_STATS)
export const setStats = (s: Stats) => write('stats', s)

/**
 * Read-modify-write helpers. The MV3 service worker is single-threaded per
 * event, but events can interleave at await points, so updates go through a
 * simple promise queue to avoid lost writes.
 */
let queue: Promise<unknown> = Promise.resolve()

function enqueue<T>(fn: () => Promise<T>): Promise<T> {
  const next = queue.then(fn, fn)
  queue = next.catch(() => undefined)
  return next
}

export const updateState = (fn: (s: AppState) => AppState) =>
  enqueue(async () => {
    const next = fn(await getState())
    await setState(next)
    return next
  })

export const updateStats = (fn: (s: Stats) => Stats) =>
  enqueue(async () => {
    const next = fn(await getStats())
    await setStats(next)
    return next
  })

/** Subscribe to changes of one of the typed keys. Returns an unsubscribe fn. */
export function watch<T>(key: Key, cb: (value: T) => void): () => void {
  const listener = (changes: Record<string, chrome.storage.StorageChange>, area: string) => {
    if (area !== 'local') return
    const change = changes[KEYS[key]]
    if (change) cb(change.newValue as T)
  }
  chrome.storage.onChanged.addListener(listener)
  return () => chrome.storage.onChanged.removeListener(listener)
}
