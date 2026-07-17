import type { Category, Difficulty } from '@/types'

/**
 * Challenge provider plugin contract.
 *
 * Providers are pure business logic: they know how to start a challenge and
 * verify it. UI for a provider is registered separately (see registry.ts) so
 * the core stays framework-free.
 */

export interface ChallengeContext {
  difficulty: Difficulty
  categories: Category[]
}

export interface ChallengeSession {
  id: string
  providerId: string
  startedAt: number
  /** Provider-specific payload (e.g. the chosen LeetCode problem). */
  meta: Record<string, unknown>
}

export interface VerifyResult {
  solved: boolean
  detail?: string
}

export interface ChallengeReward {
  /** Overrides the configured unlock duration when set. */
  unlockMinutes?: number
}

export interface ChallengeProvider {
  id: string
  name: string
  description: string
  /** Estimated minutes to complete, shown on the choice screen. */
  estimateTime(ctx: ChallengeContext): number
  start(ctx: ChallengeContext): Promise<ChallengeSession>
  verify(session: ChallengeSession): Promise<VerifyResult>
  reward(ctx: ChallengeContext): ChallengeReward
}
