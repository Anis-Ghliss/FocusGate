import type { Difficulty, Settings } from '@/types'
import type { QuizQuestion } from './questions'
import { buildQuiz, parseCustomBank } from './questions'
import { cachedBatches, popCached, pushCached } from './cache'
import { BuiltinAISource, generateFromChain, sourceChain } from './sources'

export interface ObtainedQuestions {
  questions: QuizQuestion[]
  /** Where the questions came from: procedural | custom | ai-cached | builtin-ai | gemini | static */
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
): Promise<ObtainedQuestions> {
  const topic = settings.quiz.topic

  if (topic === 'math') {
    return { questions: buildQuiz('math', difficulty, count), origin: 'procedural' }
  }

  if (topic === 'custom') {
    const bank = parseCustomBank(settings.quiz.customBank)
    if (bank.length > 0) {
      return { questions: buildQuiz('custom', difficulty, count, bank), origin: 'custom' }
    }
    // Empty/invalid custom bank: degrade to trivia below.
  }

  const effTopic = topic === 'custom' ? 'trivia' : topic

  const cached = await popCached(effTopic, difficulty)
  if (cached) {
    void refillCache(settings, difficulty, count)
    return { questions: cached, origin: 'ai-cached' }
  }

  const live = await generateFromChain(
    { topic: effTopic, difficulty, count },
    sourceChain(settings),
  )
  if (live) {
    void refillCache(settings, difficulty, count)
    return { questions: live.questions, origin: live.sourceId }
  }

  return { questions: buildQuiz(effTopic, difficulty, count), origin: 'static' }
}

/** Tops the cache up to MAX_BATCHES in the background. Failures are silent. */
export async function refillCache(
  settings: Settings,
  difficulty: Difficulty,
  count: number,
): Promise<void> {
  const topic = settings.quiz.topic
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
 * Called when the gate page loads: triggers the on-device model download if
 * needed and pre-generates a batch so a quiz starts instantly if chosen.
 */
export function warmQuiz(settings: Settings, difficulty: Difficulty, count: number): void {
  void new BuiltinAISource().warm()
  void refillCache(settings, difficulty, count)
}
