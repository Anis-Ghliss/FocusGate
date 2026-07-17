import type { Difficulty, QuizTopic } from '@/types'
import type { QuizQuestion } from './questions'

/**
 * Pre-generated question batches, persisted so the gate page never waits on a
 * model. Pure transitions over the cache object are separated from the thin
 * chrome.storage glue for testability.
 */

export type QuizCache = Record<string, QuizQuestion[][]>

export const MAX_BATCHES = 2

export const cacheKey = (topic: QuizTopic, difficulty: Difficulty) => `${topic}:${difficulty}`

export function popBatch(
  cache: QuizCache,
  key: string,
): { cache: QuizCache; batch: QuizQuestion[] | null } {
  const batches = cache[key] ?? []
  if (batches.length === 0) return { cache, batch: null }
  return { cache: { ...cache, [key]: batches.slice(1) }, batch: batches[0]! }
}

export function pushBatch(cache: QuizCache, key: string, batch: QuizQuestion[]): QuizCache {
  const batches = cache[key] ?? []
  if (batches.length >= MAX_BATCHES) return cache
  return { ...cache, [key]: [...batches, batch] }
}

// --- chrome.storage glue ---------------------------------------------------

const STORAGE_KEY = 'fg:quizCache'

async function readCache(): Promise<QuizCache> {
  const raw = await chrome.storage.local.get(STORAGE_KEY)
  return (raw[STORAGE_KEY] as QuizCache | undefined) ?? {}
}

export async function popCached(
  topic: QuizTopic,
  difficulty: Difficulty,
): Promise<QuizQuestion[] | null> {
  const { cache, batch } = popBatch(await readCache(), cacheKey(topic, difficulty))
  if (batch) await chrome.storage.local.set({ [STORAGE_KEY]: cache })
  return batch
}

export async function pushCached(
  topic: QuizTopic,
  difficulty: Difficulty,
  batch: QuizQuestion[],
): Promise<void> {
  const cache = pushBatch(await readCache(), cacheKey(topic, difficulty), batch)
  await chrome.storage.local.set({ [STORAGE_KEY]: cache })
}

export async function cachedBatches(topic: QuizTopic, difficulty: Difficulty): Promise<number> {
  const cache = await readCache()
  return (cache[cacheKey(topic, difficulty)] ?? []).length
}
