import type { AppState, Cooldown, Unlock, UnlockVia } from '@/types'

/**
 * Pure state transitions for cooldowns and unlock sessions. All functions take
 * `now` explicitly so they are trivially testable and never read wall-clock
 * time themselves. Persistence lives in src/storage.
 */

export function startCooldown(
  state: AppState,
  pattern: string,
  targetUrl: string,
  minutes: number,
  now: number,
): AppState {
  const existing = activeCooldown(state, pattern, now)
  if (existing) return state // refreshing must not restart the clock
  const cooldown: Cooldown = {
    pattern,
    targetUrl,
    startedAt: now,
    endsAt: now + minutes * 60_000,
  }
  return { ...state, cooldowns: { ...state.cooldowns, [pattern]: cooldown } }
}

export function activeCooldown(state: AppState, pattern: string, now: number): Cooldown | null {
  const cd = state.cooldowns[pattern]
  return cd && cd.endsAt > now ? cd : null
}

/** A cooldown that has reached zero but hasn't been converted to an unlock yet. */
export function finishedCooldown(state: AppState, pattern: string, now: number): Cooldown | null {
  const cd = state.cooldowns[pattern]
  return cd && cd.endsAt <= now ? cd : null
}

export function clearCooldown(state: AppState, pattern: string): AppState {
  if (!(pattern in state.cooldowns)) return state
  const cooldowns = { ...state.cooldowns }
  delete cooldowns[pattern]
  return { ...state, cooldowns }
}

export function grantUnlock(
  state: AppState,
  pattern: string,
  via: UnlockVia,
  unlockMinutes: number,
  now: number,
): AppState {
  const unlock: Unlock = {
    pattern,
    grantedAt: now,
    expiresAt: unlockMinutes > 0 ? now + unlockMinutes * 60_000 : null,
    via,
  }
  return {
    ...clearCooldown(state, pattern),
    unlocks: { ...state.unlocks, [pattern]: unlock },
  }
}

export function activeUnlock(state: AppState, pattern: string, now: number): Unlock | null {
  const unlock = state.unlocks[pattern]
  if (!unlock) return null
  if (unlock.expiresAt !== null && unlock.expiresAt <= now) return null
  return unlock
}

export function clearUnlock(state: AppState, pattern: string): AppState {
  if (!(pattern in state.unlocks)) return state
  const unlocks = { ...state.unlocks }
  delete unlocks[pattern]
  return { ...state, unlocks }
}

/** Drops expired unlocks and stale cooldown records older than a day. */
export function pruneState(state: AppState, now: number): AppState {
  let next = state
  for (const [pattern, unlock] of Object.entries(state.unlocks)) {
    if (unlock.expiresAt !== null && unlock.expiresAt <= now) next = clearUnlock(next, pattern)
  }
  for (const [pattern, cd] of Object.entries(state.cooldowns)) {
    if (now - cd.endsAt > 24 * 60 * 60_000) next = clearCooldown(next, pattern)
  }
  return next
}

/** Removes until-browser-close unlocks; called on browser startup. */
export function dropSessionUnlocks(state: AppState): AppState {
  let next = state
  for (const [pattern, unlock] of Object.entries(state.unlocks)) {
    if (unlock.expiresAt === null) next = clearUnlock(next, pattern)
  }
  return next
}

export function isoDate(now: number): string {
  const d = new Date(now)
  const m = String(d.getMonth() + 1).padStart(2, '0')
  const day = String(d.getDate()).padStart(2, '0')
  return `${d.getFullYear()}-${m}-${day}`
}

export function emergencyRemaining(
  state: AppState,
  perDay: number,
  now: number,
): number {
  const today = isoDate(now)
  const used = state.emergency.date === today ? state.emergency.used : 0
  return Math.max(0, perDay - used)
}

export function useEmergency(state: AppState, now: number): AppState {
  const today = isoDate(now)
  const used = state.emergency.date === today ? state.emergency.used : 0
  return { ...state, emergency: { date: today, used: used + 1 } }
}
