import type { ChallengeProvider } from './types'
import { LeetCodeProvider } from './leetcode'
import { QuizProvider } from './quiz'
import type { QuizTopic } from './quiz/questions'

/**
 * Provider registry. New challenge types (Codeforces, chess puzzles, Anki…)
 * register here and immediately appear on the challenge page — the rest of
 * the app only ever sees the ChallengeProvider interface.
 */

const registry = new Map<string, ChallengeProvider>()

export function registerProvider(provider: ChallengeProvider): void {
  registry.set(provider.id, provider)
}

export function getProvider(id: string): ChallengeProvider | undefined {
  return registry.get(id)
}

export function allProviders(): ChallengeProvider[] {
  return [...registry.values()]
}

export function registerDefaults(quizTopic: QuizTopic = 'trivia'): void {
  registerProvider(new LeetCodeProvider())
  registerProvider(new QuizProvider(quizTopic))
}
