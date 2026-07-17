import { describe, expect, it } from 'vitest'
import type { AppState } from '@/types'
import {
  activeCooldown,
  activeUnlock,
  dropSessionUnlocks,
  emergencyRemaining,
  finishedCooldown,
  grantUnlock,
  pruneState,
  startCooldown,
  useEmergency,
} from './sessions'

const T0 = 1_700_000_000_000
const MIN = 60_000

const empty = (): AppState => ({ cooldowns: {}, unlocks: {}, emergency: { date: '', used: 0 } })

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

describe('emergency unlocks', () => {
  it('counts per calendar day', () => {
    let s = empty()
    expect(emergencyRemaining(s, 1, T0)).toBe(1)
    s = useEmergency(s, T0)
    expect(emergencyRemaining(s, 1, T0)).toBe(0)
    // next day resets
    expect(emergencyRemaining(s, 1, T0 + 24 * 60 * MIN)).toBe(1)
  })
})
