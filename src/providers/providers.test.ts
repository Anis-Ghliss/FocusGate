import { describe, expect, it } from 'vitest'
import { pickProblem } from './leetcode/problems'
import { hasMatchingAccepted, ManualVerifier, SubmissionVerifier } from './leetcode/verifier'
import { QuizProvider, QUIZ_SIZE } from './quiz'
import { buildQuiz, mathQuestion, parseCustomBank } from './quiz/questions'
import type { ChallengeSession } from './types'

describe('LeetCode problem picker', () => {
  it('respects difficulty and category', () => {
    const p = pickProblem('hard', ['dp'], () => 0.5)
    expect(p.difficulty).toBe('hard')
    expect(p.category).toBe('dp')
  })
  it('random category draws from the whole difficulty pool', () => {
    const p = pickProblem('easy', ['random'], () => 0)
    expect(p.difficulty).toBe('easy')
  })
})

describe('ManualVerifier', () => {
  const session = (startedAt: number): ChallengeSession => ({
    id: '1',
    providerId: 'leetcode',
    startedAt,
    meta: {},
  })

  it('rejects suspiciously fast confirmations', async () => {
    const v = new ManualVerifier(5 * 60_000, () => 1_000_000)
    const result = await v.verify(session(1_000_000 - 60_000))
    expect(result.solved).toBe(false)
  })

  it('accepts after the minimum time', async () => {
    const v = new ManualVerifier(5 * 60_000, () => 1_000_000)
    const result = await v.verify(session(1_000_000 - 6 * 60_000))
    expect(result.solved).toBe(true)
  })
})

describe('hasMatchingAccepted', () => {
  const startedAt = 1_700_000_000_000
  const sec = (ms: number) => Math.floor(ms / 1000)

  it('accepts a matching slug submitted after the challenge started', () => {
    const subs = [{ titleSlug: 'two-sum', timestamp: sec(startedAt + 10 * 60_000) }]
    expect(hasMatchingAccepted(subs, 'two-sum', startedAt)).toBe(true)
  })
  it('rejects other problems and stale submissions', () => {
    expect(
      hasMatchingAccepted([{ titleSlug: '3sum', timestamp: sec(startedAt + 60_000) }], 'two-sum', startedAt),
    ).toBe(false)
    expect(
      hasMatchingAccepted(
        [{ titleSlug: 'two-sum', timestamp: sec(startedAt - 60 * 60_000) }],
        'two-sum',
        startedAt,
      ),
    ).toBe(false)
  })
  it('tolerates small clock skew', () => {
    const subs = [{ titleSlug: 'two-sum', timestamp: sec(startedAt - 60_000) }]
    expect(hasMatchingAccepted(subs, 'two-sum', startedAt)).toBe(true)
  })
})

describe('SubmissionVerifier', () => {
  const startedAt = 1_700_000_000_000
  const session: ChallengeSession = {
    id: '1',
    providerId: 'leetcode',
    startedAt,
    meta: { problem: { slug: 'two-sum', title: 'Two Sum', difficulty: 'easy', category: 'arrays' } },
  }

  const gqlFetch = (responses: Record<string, unknown>) =>
    (async (_url: unknown, init?: RequestInit) => {
      const body = JSON.parse(String(init?.body))
      const key = body.query.includes('userStatus') ? 'userStatus' : 'recentAc'
      return new Response(JSON.stringify({ data: responses[key] }), { status: 200 })
    }) as typeof fetch

  it('rejects when not signed in', async () => {
    const v = new SubmissionVerifier(
      gqlFetch({ userStatus: { userStatus: { isSignedIn: false, username: '' } } }),
    )
    const result = await v.verify(session)
    expect(result.solved).toBe(false)
    expect(result.detail).toMatch(/not signed in/i)
  })

  it('rejects when no accepted submission matches', async () => {
    const v = new SubmissionVerifier(
      gqlFetch({
        userStatus: { userStatus: { isSignedIn: true, username: 'anis' } },
        recentAc: { recentAcSubmissionList: [{ titleSlug: '3sum', timestamp: String(Math.floor((startedAt + 60_000) / 1000)) }] },
      }),
    )
    expect((await v.verify(session)).solved).toBe(false)
  })

  it('accepts a fresh accepted submission for the assigned problem', async () => {
    const v = new SubmissionVerifier(
      gqlFetch({
        userStatus: { userStatus: { isSignedIn: true, username: 'anis' } },
        recentAc: { recentAcSubmissionList: [{ titleSlug: 'two-sum', timestamp: String(Math.floor((startedAt + 5 * 60_000) / 1000)) }] },
      }),
    )
    expect((await v.verify(session)).solved).toBe(true)
  })

  it('fails closed on network errors', async () => {
    const v = new SubmissionVerifier((async () => {
      throw new Error('offline')
    }) as unknown as typeof fetch)
    const result = await v.verify(session)
    expect(result.solved).toBe(false)
    expect(result.detail).toMatch(/could not reach/i)
  })
})

describe('quiz', () => {
  it('math questions have exactly one correct choice at the right index', () => {
    for (const difficulty of ['easy', 'medium', 'hard'] as const) {
      const q = mathQuestion(difficulty)
      expect(q.choices).toHaveLength(4)
      expect(q.answer).toBeGreaterThanOrEqual(0)
      expect(q.answer).toBeLessThan(4)
      expect(new Set(q.choices).size).toBe(4)
    }
  })

  it('grades: 4/5 passes, 3/5 fails', async () => {
    const provider = new QuizProvider('trivia')
    const session = await provider.start({ difficulty: 'easy', categories: ['random'] })
    const questions = session.meta.questions as { answer: number }[]
    expect(questions).toHaveLength(QUIZ_SIZE)

    session.meta.answers = questions.map((q, i) => (i === 0 ? (q.answer + 1) % 2 : q.answer))
    expect((await provider.verify(session)).solved).toBe(true)

    session.meta.answers = questions.map((q, i) => (i < 2 ? -1 : q.answer))
    expect((await provider.verify(session)).solved).toBe(false)
  })

  it('parses only valid custom banks', () => {
    expect(parseCustomBank('not json')).toEqual([])
    expect(parseCustomBank('{"a":1}')).toEqual([])
    const bank = parseCustomBank(
      JSON.stringify([
        { prompt: 'ok?', choices: ['a', 'b'], answer: 1 },
        { prompt: 'bad', choices: ['a'], answer: 5 },
      ]),
    )
    expect(bank).toHaveLength(1)
  })

  it('buildQuiz caps at bank size', () => {
    const qs = buildQuiz('vocabulary', 'easy', 50)
    expect(qs.length).toBeLessThanOrEqual(50)
    expect(qs.length).toBeGreaterThan(0)
  })
})
