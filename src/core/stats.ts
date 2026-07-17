import type { DayStats, Stats, StatsSummary } from '@/types'
import { isoDate } from '@/core/sessions'

/**
 * Statistics are stored per-day and aggregated on read. "Time saved" is a
 * heuristic: every blocked attempt that did NOT end in an unlock is counted
 * as ~20 minutes of avoided scrolling, plus every minute spent in a completed
 * cooldown. It is an estimate and the dashboard labels it as such.
 */

const AVOIDED_SESSION_MS = 20 * 60_000

function emptyDay(date: string): DayStats {
  return { date, blocked: 0, solved: 0, solveTimeMs: 0, cooldownMs: 0, unlocked: 0, emergencies: 0 }
}

function withDay(stats: Stats, now: number, fn: (day: DayStats) => DayStats): Stats {
  const date = isoDate(now)
  const day = stats.days[date] ?? emptyDay(date)
  return { ...stats, days: { ...stats.days, [date]: fn({ ...day }) } }
}

export function recordBlocked(stats: Stats, now: number): Stats {
  return withDay(stats, now, (d) => ({ ...d, blocked: d.blocked + 1 }))
}

export function recordSolved(stats: Stats, solveTimeMs: number, now: number): Stats {
  const next = withDay(stats, now, (d) => ({
    ...d,
    solved: d.solved + 1,
    solveTimeMs: d.solveTimeMs + solveTimeMs,
    unlocked: d.unlocked + 1,
  }))
  return refreshLongestStreak(next, now)
}

export function recordCooldownCompleted(stats: Stats, cooldownMs: number, now: number): Stats {
  const next = withDay(stats, now, (d) => ({
    ...d,
    cooldownMs: d.cooldownMs + cooldownMs,
    unlocked: d.unlocked + 1,
  }))
  return refreshLongestStreak(next, now)
}

export function recordEmergency(stats: Stats, now: number): Stats {
  return withDay(stats, now, (d) => ({
    ...d,
    emergencies: d.emergencies + 1,
    unlocked: d.unlocked + 1,
  }))
}

/** A day counts toward the streak if the user earned at least one unlock the hard way. */
function isProductiveDay(day: DayStats | undefined): boolean {
  return !!day && (day.solved > 0 || day.cooldownMs > 0)
}

export function currentStreak(stats: Stats, now: number): number {
  let streak = 0
  let cursor = now
  // Today may still be in progress: a quiet today doesn't break the streak.
  if (!isProductiveDay(stats.days[isoDate(cursor)])) {
    cursor -= 24 * 60 * 60_000
  }
  while (isProductiveDay(stats.days[isoDate(cursor)])) {
    streak++
    cursor -= 24 * 60 * 60_000
  }
  return streak
}

function refreshLongestStreak(stats: Stats, now: number): Stats {
  const current = currentStreak(stats, now)
  return current > stats.longestStreak ? { ...stats, longestStreak: current } : stats
}

export function summarize(stats: Stats, now: number): StatsSummary {
  let blocked = 0
  let solved = 0
  let solveTimeMs = 0
  let cooldownMs = 0
  let unlocked = 0
  let emergencies = 0
  for (const day of Object.values(stats.days)) {
    blocked += day.blocked
    solved += day.solved
    solveTimeMs += day.solveTimeMs
    cooldownMs += day.cooldownMs
    unlocked += day.unlocked
    emergencies += day.emergencies
  }
  const abandoned = Math.max(0, blocked - unlocked)
  return {
    blockedAttempts: blocked,
    challengesSolved: solved,
    avgSolveTimeMs: solved > 0 ? Math.round(solveTimeMs / solved) : 0,
    cooldownHours: cooldownMs / 3_600_000,
    timeSavedMs: abandoned * AVOIDED_SESSION_MS + cooldownMs,
    emergenciesUsed: emergencies,
    currentStreak: currentStreak(stats, now),
    longestStreak: stats.longestStreak,
  }
}

/** Last `n` days (oldest first) for charting; missing days filled with zeros. */
export function lastDays(stats: Stats, n: number, now: number): DayStats[] {
  const out: DayStats[] = []
  for (let i = n - 1; i >= 0; i--) {
    const date = isoDate(now - i * 24 * 60 * 60_000)
    out.push(stats.days[date] ?? emptyDay(date))
  }
  return out
}
