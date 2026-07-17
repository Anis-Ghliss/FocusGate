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

// ---------------------------------------------------------------------------
// Emergency tokens.
//
// Emergencies are a scarce earned currency, not a daily allowance: you start
// with one, spending decrements it permanently, and you earn more only by
// sustaining a productive streak. Loss aversion then works for the product —
// you think twice before spending something you sweated for.
// ---------------------------------------------------------------------------

export const EMERGENCY_START = 1
export const EMERGENCY_CAP = 3
/** Every N-day streak milestone (3, 6, 9…) awards one token. */
export const EMERGENCY_STREAK_STEP = 3

/** Legacy state (pre-token model) lacks `tokens`; default it to the starting grant. */
export function emergencyBalance(state: AppState): number {
  const tokens = state.emergency.tokens ?? EMERGENCY_START
  return Math.max(0, Math.min(EMERGENCY_CAP, tokens))
}

function streakAwarded(state: AppState): number {
  return state.emergency.streakAwarded ?? 0
}

export function canUseEmergency(state: AppState, enabled: boolean): boolean {
  return enabled && emergencyBalance(state) > 0
}

export function spendEmergency(state: AppState): AppState {
  return {
    ...state,
    emergency: {
      tokens: Math.max(0, emergencyBalance(state) - 1),
      streakAwarded: streakAwarded(state),
    },
  }
}

/** Days of streak still needed to reach the next token (capped separately). */
export function emergencyDaysToNext(streak: number): number {
  return EMERGENCY_STREAK_STEP - (streak % EMERGENCY_STREAK_STEP)
}

/**
 * Grants tokens for streak milestones newly crossed. `streakAwarded` remembers
 * the highest milestone already paid out for the current run; if the streak
 * resets and climbs again, a fresh run can earn the milestone anew. Capped at
 * EMERGENCY_CAP.
 */
export function awardEmergencyForStreak(state: AppState, streak: number): AppState {
  const prevAwarded = streakAwarded(state)
  // A streak shorter than the last award point means the run reset; let the
  // new run earn from scratch.
  const base = streak < prevAwarded ? 0 : prevAwarded
  const milestone = Math.floor(streak / EMERGENCY_STREAK_STEP) * EMERGENCY_STREAK_STEP

  if (milestone > base) {
    const earned = (milestone - base) / EMERGENCY_STREAK_STEP
    return {
      ...state,
      emergency: {
        tokens: Math.min(EMERGENCY_CAP, emergencyBalance(state) + earned),
        streakAwarded: milestone,
      },
    }
  }
  // No new milestone, but record a reset so the next run isn't blocked.
  if (streak < prevAwarded) {
    return { ...state, emergency: { tokens: emergencyBalance(state), streakAwarded: 0 } }
  }
  return state
}
