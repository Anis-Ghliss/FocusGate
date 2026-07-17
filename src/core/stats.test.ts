import { describe, expect, it } from 'vitest'
import type { Stats } from '@/types'
import {
  currentStreak,
  lastDays,
  recordBlocked,
  recordCooldownCompleted,
  recordSolved,
  summarize,
} from './stats'

const T0 = 1_700_000_000_000 // fixed reference instant
const DAY = 24 * 60 * 60_000

const empty = (): Stats => ({ days: {}, longestStreak: 0 })

describe('recording', () => {
  it('accumulates per-day counters', () => {
    let s = empty()
    s = recordBlocked(s, T0)
    s = recordBlocked(s, T0)
    s = recordSolved(s, 12 * 60_000, T0)
    const day = Object.values(s.days)[0]!
    expect(day.blocked).toBe(2)
    expect(day.solved).toBe(1)
    expect(day.unlocked).toBe(1)
  })
})

describe('summarize', () => {
  it('computes averages and the time-saved heuristic', () => {
    let s = empty()
    for (let i = 0; i < 5; i++) s = recordBlocked(s, T0)
    s = recordSolved(s, 10 * 60_000, T0)
    s = recordCooldownCompleted(s, 60 * 60_000, T0)
    const sum = summarize(s, T0)
    expect(sum.blockedAttempts).toBe(5)
    expect(sum.challengesSolved).toBe(1)
    expect(sum.avgSolveTimeMs).toBe(10 * 60_000)
    expect(sum.cooldownHours).toBe(1)
    // 3 abandoned attempts * 20min + 60min cooldown
    expect(sum.timeSavedMs).toBe(3 * 20 * 60_000 + 60 * 60_000)
  })
})

describe('streaks', () => {
  it('counts consecutive productive days, tolerating a quiet today', () => {
    let s = empty()
    s = recordSolved(s, 60_000, T0 - 2 * DAY)
    s = recordSolved(s, 60_000, T0 - DAY)
    expect(currentStreak(s, T0)).toBe(2) // today quiet: streak preserved
    s = recordSolved(s, 60_000, T0)
    expect(currentStreak(s, T0)).toBe(3)
  })

  it('breaks on a gap', () => {
    let s = empty()
    s = recordSolved(s, 60_000, T0 - 3 * DAY)
    s = recordSolved(s, 60_000, T0)
    expect(currentStreak(s, T0)).toBe(1)
  })

  it('tracks the longest streak', () => {
    let s = empty()
    s = recordSolved(s, 60_000, T0 - DAY)
    s = recordSolved(s, 60_000, T0)
    expect(s.longestStreak).toBe(2)
  })
})

describe('lastDays', () => {
  it('fills gaps with zeroed days, oldest first', () => {
    let s = empty()
    s = recordBlocked(s, T0)
    const days = lastDays(s, 7, T0)
    expect(days).toHaveLength(7)
    expect(days[6]!.blocked).toBe(1)
    expect(days[0]!.blocked).toBe(0)
  })
})
