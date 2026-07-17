import type { ChallengeSession, VerifyResult } from '@/providers/types'

/**
 * Verification is abstracted behind this interface so the honor-system
 * default can be swapped for a real one (LeetCode GraphQL submission check,
 * cookie/session inspection, or browser automation) without touching the
 * provider or any UI.
 */
export interface LeetCodeVerifier {
  verify(session: ChallengeSession): Promise<VerifyResult>
}

/**
 * Default verifier: honor system with a minimum-time gate. The user confirms
 * they solved the problem, but the confirmation is rejected if less time has
 * passed than any honest attempt could take. This is deliberately server-less
 * and offline; see the interface note above for the upgrade path.
 */
export class ManualVerifier implements LeetCodeVerifier {
  constructor(
    private minMs: number,
    private now: () => number = Date.now,
  ) {}

  async verify(session: ChallengeSession): Promise<VerifyResult> {
    const elapsed = this.now() - session.startedAt
    if (elapsed < this.minMs) {
      const waitMin = Math.ceil((this.minMs - elapsed) / 60_000)
      return {
        solved: false,
        detail: `Too fast to be a real solve — try again in about ${waitMin} min.`,
      }
    }
    return { solved: true }
  }
}
