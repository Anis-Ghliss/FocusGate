import type { Difficulty, QuizTopic, Settings } from '@/types'
import type { QuizQuestion } from './questions'
import { buildQuiz, parseBank, shuffleChoices } from './questions'
import { cachedBatches, popCached, pushCached } from './cache'
import { generateFromChain, sourceChain } from './sources'

export interface ObtainedQuestions {
  questions: QuizQuestion[]
  /** Where the questions came from: procedural | custom | ai-cached | gemini | static */
  origin: string
}

/**
 * Question acquisition policy, in order:
 *   math    → procedural generation (verifiable by construction, never AI)
 *   custom  → the user's own bank
 *   others  → pre-generated AI cache → live AI chain → static banks
 * The gate page must never block long on a model: cache first, and every
 * consumption kicks off a background refill for next time.
 */
export async function obtainQuestions(
  settings: Settings,
  difficulty: Difficulty,
  count: number,
  topic: QuizTopic,
): Promise<ObtainedQuestions> {
  if (topic === 'math') {
    return { questions: buildQuiz('math', difficulty, count), origin: 'procedural' }
  }

  if (topic === 'custom') {
    const bank = parseBank(settings.quiz.customBank)
    if (bank.length > 0) {
      // Deck answers sit at a predictable index (line format), so re-shuffle.
      const questions = buildQuiz('custom', difficulty, count, bank).map((q) => shuffleChoices(q))
      return { questions, origin: 'custom' }
    }
    // Empty/invalid deck: degrade to static trivia.
    return { questions: buildQuiz('trivia', difficulty, count), origin: 'static' }
  }

  const cached = await popCached(topic, difficulty)
  if (cached) {
    void refillCache(settings, difficulty, count, topic)
    return { questions: cached, origin: 'ai-cached' }
  }

  const live = await generateFromChain({ topic, difficulty, count }, sourceChain(settings))
  if (live) {
    void refillCache(settings, difficulty, count, topic)
    return { questions: live.questions, origin: live.sourceId }
  }

  return { questions: buildQuiz(topic, difficulty, count), origin: 'static' }
}

/** Tops the cache up to MAX_BATCHES in the background. Failures are silent. */
export async function refillCache(
  settings: Settings,
  difficulty: Difficulty,
  count: number,
  topic: QuizTopic,
): Promise<void> {
  if (topic === 'math' || topic === 'custom') return
  try {
    if ((await cachedBatches(topic, difficulty)) >= 1) return
    const batch = await generateFromChain({ topic, difficulty, count }, sourceChain(settings))
    if (batch) await pushCached(topic, difficulty, batch.questions)
  } catch {
    /* refill is best-effort */
  }
}

/**
 * Called when the gate page loads: pre-generates a trivia batch (the most
 * common pick) so a quiz usually starts instantly; other topics generate on
 * selection, deadline-bounded. The cache also conserves API quota.
 */
export function warmQuiz(settings: Settings, difficulty: Difficulty, count: number): void {
  void refillCache(settings, difficulty, count, 'trivia')
}
