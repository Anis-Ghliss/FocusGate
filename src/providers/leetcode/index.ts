import type {
  ChallengeContext,
  ChallengeProvider,
  ChallengeReward,
  ChallengeSession,
  VerifyResult,
} from '@/providers/types'
import type { LeetCodeVerifier } from './verifier'
import { ManualVerifier } from './verifier'
import type { LeetCodeProblem } from './problems'
import { pickProblem, problemUrl } from './problems'

const ESTIMATE_MINUTES = { easy: 10, medium: 20, hard: 40 } as const

/** Minimum honest solve time per difficulty, enforced by the default verifier. */
const MIN_SOLVE_MS = { easy: 3, medium: 5, hard: 8 } as const

export class LeetCodeProvider implements ChallengeProvider {
  id = 'leetcode'
  name = 'LeetCode problem'
  description = 'Solve a random problem matching your difficulty and categories.'

  private verifier: LeetCodeVerifier | null

  constructor(verifier?: LeetCodeVerifier) {
    this.verifier = verifier ?? null
  }

  estimateTime(ctx: ChallengeContext): number {
    return ESTIMATE_MINUTES[ctx.difficulty]
  }

  async start(ctx: ChallengeContext): Promise<ChallengeSession> {
    const problem = pickProblem(ctx.difficulty, ctx.categories)
    return {
      id: crypto.randomUUID(),
      providerId: this.id,
      startedAt: Date.now(),
      meta: { problem, difficulty: ctx.difficulty },
    }
  }

  async verify(session: ChallengeSession): Promise<VerifyResult> {
    const difficulty = (session.meta.difficulty as keyof typeof MIN_SOLVE_MS) ?? 'medium'
    const verifier = this.verifier ?? new ManualVerifier(MIN_SOLVE_MS[difficulty] * 60_000)
    return verifier.verify(session)
  }

  reward(_ctx: ChallengeContext): ChallengeReward {
    return {}
  }

  static problemOf(session: ChallengeSession): LeetCodeProblem {
    return session.meta.problem as LeetCodeProblem
  }

  static urlOf(session: ChallengeSession): string {
    return problemUrl(LeetCodeProvider.problemOf(session))
  }
}
