import type { ChallengeSession, VerifyResult } from '@/providers/types'
import type { LeetCodeProblem } from './problems'

/**
 * Verification is abstracted behind this interface so strategies can be
 * swapped (GraphQL submission check, cookie inspection, browser automation)
 * without touching the provider or any UI.
 */
export interface LeetCodeVerifier {
  verify(session: ChallengeSession): Promise<VerifyResult>
}

// ---------------------------------------------------------------------------
// Default: real verification against LeetCode's GraphQL API.
//
// The user must be signed in to leetcode.com in this browser (the extension
// has host permission for leetcode.com, so the session cookie rides along).
// A solve only counts if the account has an ACCEPTED submission for the exact
// assigned problem slug, timestamped after the challenge started. Clicking
// "I've solved it" without an accepted submission verifies nothing.
// ---------------------------------------------------------------------------

export interface RecentSubmission {
  titleSlug: string
  /** Unix seconds. */
  timestamp: number
}

/** Tolerates small clock skew between LeetCode's servers and the local clock. */
const CLOCK_SKEW_MS = 2 * 60_000

/** Pure decision core, unit-tested separately from the network calls. */
export function hasMatchingAccepted(
  submissions: RecentSubmission[],
  slug: string,
  startedAt: number,
): boolean {
  return submissions.some(
    (s) => s.titleSlug === slug && s.timestamp * 1000 >= startedAt - CLOCK_SKEW_MS,
  )
}

interface UserStatus {
  isSignedIn: boolean
  username: string
}

type FetchLike = typeof globalThis.fetch

export class SubmissionVerifier implements LeetCodeVerifier {
  constructor(private fetchFn: FetchLike = (...args) => globalThis.fetch(...args)) {}

  private async gql<T>(query: string, variables?: Record<string, unknown>): Promise<T> {
    const res = await this.fetchFn('https://leetcode.com/graphql/', {
      method: 'POST',
      credentials: 'include',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ query, variables }),
    })
    if (!res.ok) throw new Error(`LeetCode responded with ${res.status}`)
    const json = (await res.json()) as { data?: T; errors?: { message: string }[] }
    if (!json.data) throw new Error(json.errors?.[0]?.message ?? 'Empty GraphQL response')
    return json.data
  }

  async verify(session: ChallengeSession): Promise<VerifyResult> {
    const problem = session.meta.problem as LeetCodeProblem
    try {
      const { userStatus } = await this.gql<{ userStatus: UserStatus }>(
        'query { userStatus { isSignedIn username } }',
      )
      if (!userStatus.isSignedIn) {
        return {
          solved: false,
          detail:
            'You are not signed in to leetcode.com in this browser. Sign in so your submission can be verified.',
        }
      }

      const { recentAcSubmissionList } = await this.gql<{
        recentAcSubmissionList: { titleSlug: string; timestamp: string | number }[] | null
      }>(
        `query recentAc($username: String!, $limit: Int!) {
           recentAcSubmissionList(username: $username, limit: $limit) { titleSlug timestamp }
         }`,
        { username: userStatus.username, limit: 20 },
      )

      const submissions: RecentSubmission[] = (recentAcSubmissionList ?? []).map((s) => ({
        titleSlug: s.titleSlug,
        timestamp: Number(s.timestamp),
      }))

      if (hasMatchingAccepted(submissions, problem.slug, session.startedAt)) {
        return { solved: true, detail: 'Accepted submission verified on your LeetCode account.' }
      }
      return {
        solved: false,
        detail: `No accepted submission for “${problem.title}” since this challenge started. Get it accepted on LeetCode, then verify again.`,
      }
    } catch (err) {
      return {
        solved: false,
        detail: `Could not reach LeetCode to verify (${err instanceof Error ? err.message : 'network error'}). Check your connection and try again.`,
      }
    }
  }
}

// ---------------------------------------------------------------------------
// Fallback: honor system with a minimum-time gate. Not used by default —
// kept for offline development and as a documented example of the seam.
// ---------------------------------------------------------------------------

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
