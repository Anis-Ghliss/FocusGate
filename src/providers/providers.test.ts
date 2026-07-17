import { describe, expect, it } from 'vitest'
import { pickProblem } from './leetcode/problems'
import { ManualVerifier } from './leetcode/verifier'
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
