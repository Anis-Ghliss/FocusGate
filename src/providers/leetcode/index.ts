import type {
  ChallengeContext,
  ChallengeProvider,
  ChallengeReward,
  ChallengeSession,
  VerifyResult,
} from '@/providers/types'
import type { LeetCodeVerifier } from './verifier'
import { SubmissionVerifier } from './verifier'
import type { LeetCodeProblem } from './problems'
import { pickProblem, problemUrl } from './problems'

const ESTIMATE_MINUTES = { easy: 10, medium: 20, hard: 40 } as const

export class LeetCodeProvider implements ChallengeProvider {
  id = 'leetcode'
  name = 'LeetCode problem'
  description = 'Solve a random problem — verified against your LeetCode submissions.'

  private verifier: LeetCodeVerifier

  constructor(verifier: LeetCodeVerifier = new SubmissionVerifier()) {
    this.verifier = verifier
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
    return this.verifier.verify(session)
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
