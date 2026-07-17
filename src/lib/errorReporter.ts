/**
 * Captures uncaught errors and unhandled rejections from extension pages into
 * chrome.storage, so real messages are visible in Settings → Diagnostics
 * instead of the useless "page.html:0 (anonymous function)" location rows in
 * chrome://extensions.
 */

const KEY = 'fg:errors'
const MAX_KEPT = 8

export interface CapturedError {
  at: number
  page: string
  message: string
}

function record(page: string, message: string): void {
  console.error(`[FocusGate:${page}]`, message)
  void chrome.storage.local
    .get(KEY)
    .then((raw) => {
      const list = (raw[KEY] as CapturedError[] | undefined) ?? []
      const next = [...list, { at: Date.now(), page, message }].slice(-MAX_KEPT)
      return chrome.storage.local.set({ [KEY]: next })
    })
    .catch(() => undefined)
}

export function installErrorReporter(page: string): void {
  window.addEventListener('error', (e) => {
    record(page, e.message || String(e.error ?? 'unknown error'))
  })
  window.addEventListener('unhandledrejection', (e) => {
    const r: unknown = e.reason
    record(page, r instanceof Error ? `${r.name}: ${r.message}` : String(r))
  })
}

export async function getCapturedErrors(): Promise<CapturedError[]> {
  const raw = await chrome.storage.local.get(KEY)
  return ((raw[KEY] as CapturedError[] | undefined) ?? []).slice().reverse()
}

export async function clearCapturedErrors(): Promise<void> {
  await chrome.storage.local.remove(KEY)
}
