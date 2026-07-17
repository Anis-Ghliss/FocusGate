import { describe, expect, it } from 'vitest'
import type { AppState } from '@/types'
import {
  activeCooldown,
  activeUnlock,
  awardEmergencyForStreak,
  canUseEmergency,
  dropSessionUnlocks,
  emergencyBalance,
  emergencyDaysToNext,
  EMERGENCY_CAP,
  finishedCooldown,
  grantUnlock,
  pruneState,
  spendEmergency,
  startCooldown,
} from './sessions'

const T0 = 1_700_000_000_000
const MIN = 60_000

const empty = (): AppState => ({
  cooldowns: {},
  unlocks: {},
  emergency: { tokens: 1, streakAwarded: 0 },
})

describe('cooldowns', () => {
  it('starts and reports remaining time', () => {
    const s = startCooldown(empty(), 'reddit.com', 'https://reddit.com', 90, T0)
    const cd = activeCooldown(s, 'reddit.com', T0 + 89 * MIN)
    expect(cd?.endsAt).toBe(T0 + 90 * MIN)
    expect(activeCooldown(s, 'reddit.com', T0 + 91 * MIN)).toBeNull()
  })

  it('does not restart when one is already running (refresh anti-cheat)', () => {
    let s = startCooldown(empty(), 'reddit.com', 'u', 90, T0)
    s = startCooldown(s, 'reddit.com', 'u', 90, T0 + 10 * MIN)
    expect(s.cooldowns['reddit.com']?.endsAt).toBe(T0 + 90 * MIN)
  })

  it('reports finished cooldowns until claimed', () => {
    const s = startCooldown(empty(), 'reddit.com', 'u', 30, T0)
    expect(finishedCooldown(s, 'reddit.com', T0 + 29 * MIN)).toBeNull()
    expect(finishedCooldown(s, 'reddit.com', T0 + 31 * MIN)?.pattern).toBe('reddit.com')
  })
})

describe('unlocks', () => {
  it('grants a timed unlock and expires it', () => {
    const s = grantUnlock(empty(), 'x.com', 'challenge', 30, T0)
    expect(activeUnlock(s, 'x.com', T0 + 29 * MIN)?.via).toBe('challenge')
    expect(activeUnlock(s, 'x.com', T0 + 31 * MIN)).toBeNull()
  })

  it('granting clears any cooldown for the same site', () => {
    let s = startCooldown(empty(), 'x.com', 'u', 90, T0)
    s = grantUnlock(s, 'x.com', 'cooldown', 30, T0 + 90 * MIN)
    expect(s.cooldowns['x.com']).toBeUndefined()
  })

  it('until-browser-close unlocks never time out but drop on startup', () => {
    const s = grantUnlock(empty(), 'x.com', 'challenge', 0, T0)
    expect(activeUnlock(s, 'x.com', T0 + 999 * MIN)).not.toBeNull()
    expect(activeUnlock(dropSessionUnlocks(s), 'x.com', T0)).toBeNull()
  })

  it('prune drops expired unlocks', () => {
    const s = grantUnlock(empty(), 'x.com', 'challenge', 30, T0)
    expect(pruneState(s, T0 + 31 * MIN).unlocks['x.com']).toBeUndefined()
    expect(pruneState(s, T0 + 29 * MIN).unlocks['x.com']).toBeDefined()
  })
})

describe('emergency tokens', () => {
  it('spends a token permanently (no daily refill)', () => {
    let s = empty()
    expect(emergencyBalance(s)).toBe(1)
    expect(canUseEmergency(s, true)).toBe(true)
    s = spendEmergency(s)
    expect(emergencyBalance(s)).toBe(0)
    expect(canUseEmergency(s, true)).toBe(false)
    // no calendar reset — still zero the next day
    expect(emergencyBalance(s)).toBe(0)
  })

  it('respects the enabled flag', () => {
    expect(canUseEmergency(empty(), false)).toBe(false)
  })

  it('defaults legacy state (no tokens field) to the starting grant', () => {
    const legacy = { cooldowns: {}, unlocks: {}, emergency: { date: '', used: 3 } } as unknown as AppState
    expect(emergencyBalance(legacy)).toBe(1)
  })

  it('awards a token at each 3-day streak milestone, capped', () => {
    let s = { ...empty(), emergency: { tokens: 0, streakAwarded: 0 } }
    s = awardEmergencyForStreak(s, 1)
    expect(emergencyBalance(s)).toBe(0) // not yet
    s = awardEmergencyForStreak(s, 3)
    expect(emergencyBalance(s)).toBe(1) // milestone 3
    s = awardEmergencyForStreak(s, 4)
    expect(emergencyBalance(s)).toBe(1) // no double-award mid-milestone
    s = awardEmergencyForStreak(s, 6)
    expect(emergencyBalance(s)).toBe(2) // milestone 6
    s = awardEmergencyForStreak(s, 9)
    s = awardEmergencyForStreak(s, 12)
    expect(emergencyBalance(s)).toBe(EMERGENCY_CAP) // capped at 3
  })

  it('lets a fresh streak run earn the milestone again after a reset', () => {
    let s = { ...empty(), emergency: { tokens: 0, streakAwarded: 0 } }
    s = awardEmergencyForStreak(s, 3)
    s = spendEmergency(s) // back to 0 tokens, streakAwarded still 3
    // streak breaks, then climbs again
    s = awardEmergencyForStreak(s, 1) // reset detected
    s = awardEmergencyForStreak(s, 3)
    expect(emergencyBalance(s)).toBe(1)
  })

  it('reports days remaining to the next token', () => {
    expect(emergencyDaysToNext(0)).toBe(3)
    expect(emergencyDaysToNext(1)).toBe(2)
    expect(emergencyDaysToNext(2)).toBe(1)
    expect(emergencyDaysToNext(3)).toBe(3)
  })
})
