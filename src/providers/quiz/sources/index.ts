import type { Settings } from '@/types'
import type { QuizQuestion } from '../questions'
import type { GenerateRequest, QuestionSource } from './types'
import { BuiltinAISource } from './builtin'
import { GeminiCloudSource } from './gemini'

export type { GenerateRequest, QuestionSource } from './types'
export { buildPrompt } from './types'
export { BuiltinAISource } from './builtin'
export { GeminiCloudSource } from './gemini'
export { parseModelOutput, shuffleChoices } from './parse'

/** AI sources in preference order. Static banks are the caller's fallback. */
export function sourceChain(settings: Settings): QuestionSource[] {
  return [new BuiltinAISource(), new GeminiCloudSource(settings.ai.geminiApiKey)]
}

export interface GeneratedBatch {
  questions: QuizQuestion[]
  sourceId: string
}

/** First available source that produces enough valid questions wins. */
export async function generateFromChain(
  req: GenerateRequest,
  sources: QuestionSource[],
): Promise<GeneratedBatch | null> {
  for (const source of sources) {
    try {
      if (!(await source.available())) {
        console.info(`[FocusGate] quiz source "${source.id}" skipped: not available`)
        continue
      }
      return { questions: await source.generate(req), sourceId: source.id }
    } catch (err) {
      // Fall through to the next source, but leave a trace so "AI isn't
      // working" is diagnosable from the page console.
      console.warn(`[FocusGate] quiz source "${source.id}" failed:`, err)
      continue
    }
  }
  return null
}
