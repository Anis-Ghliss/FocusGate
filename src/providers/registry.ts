import type { ChallengeProvider } from './types'
import { LeetCodeProvider } from './leetcode'
import { QuizProvider } from './quiz'
import { StudyProvider } from './study'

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

export function registerDefaults(): void {
  registerProvider(new LeetCodeProvider())
  registerProvider(new QuizProvider())
  registerProvider(new StudyProvider())
}
