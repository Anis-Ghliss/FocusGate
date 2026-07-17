export type Difficulty = 'easy' | 'medium' | 'hard'

export type Category = 'arrays' | 'dp' | 'graphs' | 'trees' | 'strings' | 'random'

export type UnlockVia = 'challenge' | 'cooldown' | 'emergency'

export type QuizTopic = 'math' | 'vocabulary' | 'trivia' | 'custom'

export interface Settings {
  /** Normalized hostname patterns, e.g. "*.youtube.com", "reddit.com". */
  blockedPatterns: string[]
  challenge: {
    providerId: string
    difficulty: Difficulty
    categories: Category[]
  }
  /** How long the "I'll wait" option takes. */
  cooldownMinutes: number
  /** How long a site stays unlocked after a challenge/cooldown. 0 = until browser closes. */
  unlockMinutes: number
  emergency: {
    enabled: boolean
  }
  quiz: {
    /** User's own deck: one "question | correct | wrong | wrong…" per line (JSON also accepted). */
    customBank: string
    /** Saved study-session subjects, shown as quick picks on the gate. */
    subjects: string[]
  }
  ai: {
    /** Optional Gemini API key for cloud question generation. */
    geminiApiKey: string
  }
  notifications: boolean
  theme: 'dark' | 'light'
}

export interface Cooldown {
  pattern: string
  targetUrl: string
  startedAt: number
  endsAt: number
}

export interface Unlock {
  pattern: string
  grantedAt: number
  /** null = valid until the browser closes. */
  expiresAt: number | null
  via: UnlockVia
}

export interface AppState {
  /** Keyed by blocked pattern. */
  cooldowns: Record<string, Cooldown>
  /** Keyed by blocked pattern. */
  unlocks: Record<string, Unlock>
  emergency: {
    /** Current earned token balance (starts at 1, capped). */
    tokens: number
    /** Highest streak milestone already paid out for the current run. */
    streakAwarded: number
  }
}

export interface DayStats {
  date: string
  blocked: number
  solved: number
  solveTimeMs: number
  cooldownMs: number
  unlocked: number
  emergencies: number
}

export interface Stats {
  days: Record<string, DayStats>
  longestStreak: number
}

export interface StatsSummary {
  blockedAttempts: number
  challengesSolved: number
  avgSolveTimeMs: number
  cooldownHours: number
  timeSavedMs: number
  emergenciesUsed: number
  currentStreak: number
  longestStreak: number
}

/** Messages handled by the background service worker. */
export type Message =
  | { type: 'cooldown:start'; pattern: string; targetUrl: string }
  | { type: 'cooldown:finish'; pattern: string }
  | {
      type: 'challenge:solved'
      pattern: string
      targetUrl: string
      providerId: string
      solveTimeMs: number
      /** Provider reward override; falls back to settings.unlockMinutes. */
      rewardMinutes?: number
    }
  | { type: 'emergency:use'; pattern: string; targetUrl: string }
  | { type: 'status:query'; url: string }

export interface StatusResponse {
  blockedPattern: string | null
  unlock: Unlock | null
  cooldown: Cooldown | null
}
