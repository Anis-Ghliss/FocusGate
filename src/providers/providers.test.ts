import { describe, expect, it } from 'vitest'
import { pickProblem } from './leetcode/problems'
import { hasMatchingAccepted, ManualVerifier, SubmissionVerifier } from './leetcode/verifier'
import { QuizProvider, QUIZ_SIZE } from './quiz'
import { buildQuiz, mathQuestion, parseBank, parseCustomBank } from './quiz/questions'
import { GeminiCloudSource, generateFromChain, parseModelOutput, shuffleChoices } from './quiz/sources'
import { pickModel } from './quiz/sources/gemini'
import type { QuestionSource } from './quiz/sources'
import { popBatch, pushBatch, MAX_BATCHES } from './quiz/cache'
import { DEFAULT_SETTINGS } from '@/storage'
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

  const testProvider = () =>
    new QuizProvider({
      loadSettings: async () => DEFAULT_SETTINGS,
      obtain: async () => ({ questions: buildQuiz('trivia', 'easy', QUIZ_SIZE), origin: 'static' }),
    })

  it('grades: 4/5 passes, 3/5 fails', async () => {
    const provider = testProvider()
    const session = await provider.start({ difficulty: 'easy', categories: ['random'] })
    const questions = session.meta.questions as { answer: number }[]
    expect(questions).toHaveLength(QUIZ_SIZE)

    session.meta.answers = questions.map((q, i) => (i === 0 ? (q.answer + 1) % 2 : q.answer))
    expect((await provider.verify(session)).solved).toBe(true)

    session.meta.answers = questions.map((q, i) => (i < 2 ? -1 : q.answer))
    expect((await provider.verify(session)).solved).toBe(false)
  })

  it('passes the chosen topic through to question acquisition', async () => {
    let seenTopic: string | undefined
    const provider = new QuizProvider({
      loadSettings: async () => DEFAULT_SETTINGS,
      obtain: async (_s, _d, _c, topic) => {
        seenTopic = topic
        return { questions: buildQuiz('trivia', 'easy', QUIZ_SIZE), origin: 'static' }
      },
    })
    const session = await provider.start({ difficulty: 'easy', categories: [] }, 'vocabulary')
    expect(seenTopic).toBe('vocabulary')
    expect(session.meta.topic).toBe('vocabulary')
  })

  it('parses the simple line-based deck format', () => {
    const bank = parseBank(
      [
        '# my deck',
        'What does CSS stand for? | Cascading Style Sheets | Computer Style System | Creative Sheets',
        'Capital of Japan? | Tokyo | Kyoto',
        'not enough cells',
        'too | many | cells | in | this | line | here',
        '',
      ].join('\n'),
    )
    expect(bank).toHaveLength(2)
    expect(bank[0]).toEqual({
      prompt: 'What does CSS stand for?',
      choices: ['Cascading Style Sheets', 'Computer Style System', 'Creative Sheets'],
      answer: 0,
    })
  })

  it('parseBank still accepts legacy JSON banks', () => {
    expect(parseBank('[{"prompt":"ok?","choices":["a","b"],"answer":1}]')).toHaveLength(1)
    expect(parseBank('')).toEqual([])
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

describe('parseModelOutput', () => {
  const good = JSON.stringify([
    { prompt: 'q1', choices: ['a', 'b', 'c', 'd'], answer: 2 },
    { prompt: 'q2', choices: ['a', 'b', 'c', 'd'], answer: 0 },
  ])

  it('extracts JSON even when wrapped in fences or prose', () => {
    const qs = parseModelOutput('Here you go:\n```json\n' + good + '\n```\nEnjoy!', 2)
    expect(qs).toHaveLength(2)
  })

  it('re-shuffling keeps the answer index pointing at the correct choice', () => {
    const q = { prompt: 'q', choices: ['right', 'w1', 'w2', 'w3'], answer: 0 }
    for (let seed = 0; seed < 10; seed++) {
      let n = seed
      const rand = () => ((n = (n * 9301 + 49297) % 233280) / 233280)
      const shuffled = shuffleChoices(q, rand)
      expect(shuffled.choices[shuffled.answer]).toBe('right')
    }
  })

  it('throws when the model produces too few valid questions', () => {
    const partial = JSON.stringify([
      { prompt: 'ok', choices: ['a', 'b', 'c', 'd'], answer: 1 },
      { prompt: 'broken', choices: ['a'], answer: 7 },
    ])
    expect(() => parseModelOutput(partial, 2)).toThrow(/1\/2/)
    expect(() => parseModelOutput('no json here', 2)).toThrow(/No JSON array/)
    expect(() => parseModelOutput('[not valid json]', 2)).toThrow(/not valid JSON/)
  })
})

describe('generateFromChain', () => {
  const qs = buildQuiz('trivia', 'easy', 5)
  const src = (id: string, opts: { available?: boolean; fail?: boolean } = {}): QuestionSource => ({
    id,
    available: async () => opts.available ?? true,
    generate: async () => {
      if (opts.fail) throw new Error('boom')
      return qs
    },
  })
  const req = { topic: 'trivia', difficulty: 'easy', count: 5 } as const

  it('skips unavailable and failing sources, returns the first that works', async () => {
    const result = await generateFromChain(req, [
      src('off', { available: false }),
      src('broken', { fail: true }),
      src('works'),
    ])
    expect(result?.sourceId).toBe('works')
    expect(result?.questions).toHaveLength(5)
  })

  it('returns null when every source fails', async () => {
    expect(await generateFromChain(req, [src('a', { fail: true }), src('b', { available: false })])).toBeNull()
  })
})

describe('GeminiCloudSource model discovery', () => {
  const questions = JSON.stringify(buildQuiz('trivia', 'easy', 5))
  const models = (...names: string[]) => ({
    models: names.map((n) => ({
      name: `models/${n}`,
      supportedGenerationMethods: ['generateContent'],
    })),
  })

  it('pickModel prefers free-tier-friendly flash-lite, then plain flash', () => {
    expect(pickModel(['gemini-2.5-flash', 'gemini-flash-lite-latest', 'gemini-flash-latest'])).toBe(
      'gemini-flash-lite-latest',
    )
    expect(
      pickModel(['gemini-2.5-flash-image', 'gemini-2.5-flash', 'gemini-3-flash', 'gemini-2.5-flash-lite']),
    ).toBe('gemini-2.5-flash-lite')
    expect(pickModel(['gemini-2.5-flash', 'gemini-3-flash'])).toBe('gemini-3-flash')
    expect(pickModel([])).toBeNull()
  })

  it('discovers a model via ListModels and uses it', async () => {
    const calls: string[] = []
    const source = new GeminiCloudSource('key', (async (url: RequestInfo | URL) => {
      calls.push(String(url))
      if (String(url).includes('/models?')) {
        return new Response(JSON.stringify(models('gemini-3-flash', 'embedding-001')), { status: 200 })
      }
      return new Response(
        JSON.stringify({ candidates: [{ content: { parts: [{ text: questions }] } }] }),
        { status: 200 },
      )
    }) as typeof fetch)
    const qs = await source.generate({ topic: 'trivia', difficulty: 'easy', count: 5 })
    expect(qs).toHaveLength(5)
    expect(calls[1]).toContain('gemini-3-flash:generateContent')
  })

  it('re-discovers once when the model 404s (retired id)', async () => {
    let listCalls = 0
    let genCalls = 0
    const source = new GeminiCloudSource('key', (async (url: RequestInfo | URL) => {
      if (String(url).includes('/models?')) {
        listCalls++
        return new Response(JSON.stringify(models('gemini-3-flash')), { status: 200 })
      }
      genCalls++
      if (genCalls === 1) return new Response('not found', { status: 404 })
      return new Response(
        JSON.stringify({ candidates: [{ content: { parts: [{ text: questions }] } }] }),
        { status: 200 },
      )
    }) as typeof fetch)
    const qs = await source.generate({ topic: 'trivia', difficulty: 'easy', count: 5 })
    expect(qs).toHaveLength(5)
    expect(listCalls).toBe(2)
    expect(genCalls).toBe(2)
  })
})

describe('quiz cache transitions', () => {
  const batch = buildQuiz('trivia', 'easy', 5)

  it('push/pop is FIFO and capped', () => {
    let cache = pushBatch({}, 'trivia:easy', batch)
    cache = pushBatch(cache, 'trivia:easy', batch)
    cache = pushBatch(cache, 'trivia:easy', batch) // over cap: dropped
    expect(cache['trivia:easy']).toHaveLength(MAX_BATCHES)
    const popped = popBatch(cache, 'trivia:easy')
    expect(popped.batch).toHaveLength(5)
    expect(popped.cache['trivia:easy']).toHaveLength(MAX_BATCHES - 1)
  })

  it('pop on an empty key returns null', () => {
    expect(popBatch({}, 'vocabulary:hard').batch).toBeNull()
  })
})
