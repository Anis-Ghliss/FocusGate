import type { Settings } from '@/types'
import { withTimeout } from '@/core/async'
import type { QuizQuestion } from '../questions'
import type { GenerateRequest, QuestionSource } from './types'
import { BuiltinAISource } from './builtin'
import { GeminiCloudSource } from './gemini'

/** Per-source generation deadline: a slow model must not hold the gate hostage. */
const TIMEOUT_MS: Record<string, number> = { 'builtin-ai': 45_000, gemini: 20_000 }

const timedGenerate = (source: QuestionSource, req: GenerateRequest) =>
  withTimeout(source.generate(req), TIMEOUT_MS[source.id] ?? 30_000, `${source.id} generation`)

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

export interface SourceDiagnostic {
  id: string
  status: 'ok' | 'skipped' | 'failed'
  detail: string
  sample?: string
}

/**
 * Runs every source (no short-circuit) and reports what happened — powers
 * the "Test AI generation" button in settings so "AI isn't working" is
 * debuggable from inside the extension.
 */
export async function diagnoseChain(
  req: GenerateRequest,
  sources: QuestionSource[],
  onProgress?: (partial: SourceDiagnostic[], testing: string | null) => void,
): Promise<SourceDiagnostic[]> {
  const out: SourceDiagnostic[] = []
  for (const source of sources) {
    onProgress?.([...out], source.id)
    try {
      if (!(await source.available())) {
        const state =
          source instanceof BuiltinAISource ? await source.availabilityState() : 'not configured'
        out.push({ id: source.id, status: 'skipped', detail: state })
        continue
      }
      const t0 = Date.now()
      const questions = await timedGenerate(source, req)
      out.push({
        id: source.id,
        status: 'ok',
        detail: `${questions.length} questions in ${((Date.now() - t0) / 1000).toFixed(1)}s`,
        ...(questions[0] ? { sample: questions[0].prompt } : {}),
      })
    } catch (err) {
      out.push({ id: source.id, status: 'failed', detail: String(err) })
    }
  }
  onProgress?.([...out], null)
  return out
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
      return { questions: await timedGenerate(source, req), sourceId: source.id }
    } catch (err) {
      // Fall through to the next source, but leave a trace so "AI isn't
      // working" is diagnosable from the page console.
      console.warn(`[FocusGate] quiz source "${source.id}" failed:`, err)
      continue
    }
  }
  return null
}
