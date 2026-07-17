import type { GenerateRequest, QuestionSource } from './types'
import { buildPrompt } from './types'
import type { QuizQuestion } from '../questions'
import { parseModelOutput } from './parse'

/**
 * Chrome's built-in Prompt API (Gemini Nano, on-device). Zero configuration,
 * free, private, works offline — the default source when the browser supports
 * it. The API surface has moved between Chrome versions, so both the current
 * global (`LanguageModel`) and the older `ai.languageModel` are probed.
 */

interface LMSession {
  prompt(text: string): Promise<string>
  destroy?(): void
}

interface LMStatic {
  availability(): Promise<string>
  create(options?: unknown): Promise<LMSession>
}

/**
 * Some Chrome versions reject Nano sessions with a NotSupportedError
 * ("untested language") unless the expected language is declared, while
 * older ones don't know these options at all — so try with, then without.
 */
async function createSession(api: LMStatic): Promise<LMSession> {
  const lang = { type: 'text', languages: ['en'] }
  try {
    return await api.create({ expectedInputs: [lang], expectedOutputs: [lang] })
  } catch {
    return await api.create()
  }
}

function promptApi(): LMStatic | null {
  const g = globalThis as Record<string, unknown>
  if (g.LanguageModel) return g.LanguageModel as LMStatic
  const ai = g.ai as { languageModel?: LMStatic } | undefined
  return ai?.languageModel ?? null
}

export type BuiltinAvailability =
  | 'available'
  | 'downloadable'
  | 'downloading'
  | 'unavailable'
  | 'unsupported'

export class BuiltinAISource implements QuestionSource {
  id = 'builtin-ai'

  /** Raw state, for diagnostics UI. 'unsupported' = this browser has no Prompt API. */
  async availabilityState(): Promise<BuiltinAvailability> {
    const api = promptApi()
    if (!api) return 'unsupported'
    try {
      return (await api.availability()) as BuiltinAvailability
    } catch {
      return 'unavailable'
    }
  }

  async available(): Promise<boolean> {
    return (await this.availabilityState()) === 'available'
  }

  /**
   * Starts the one-time on-device model download. Chrome only permits this
   * from a user gesture, so it must be called from a click handler — the
   * background warm() cannot start it, only resume/complete it.
   */
  async requestDownload(): Promise<void> {
    const api = promptApi()
    if (!api) throw new Error('Prompt API unsupported in this browser')
    const session = await createSession(api)
    session.destroy?.()
  }

  async generate(req: GenerateRequest): Promise<QuizQuestion[]> {
    const api = promptApi()
    if (!api) throw new Error('Prompt API unavailable')
    // Nano's JSON adherence is flaky; a fresh-session retry fixes most misses.
    let lastError: unknown
    for (let attempt = 0; attempt < 2; attempt++) {
      const session = await createSession(api)
      try {
        const text = await session.prompt(buildPrompt(req))
        return parseModelOutput(text, req.count)
      } catch (err) {
        lastError = err
      } finally {
        session.destroy?.()
      }
    }
    throw lastError
  }

  /** Kicks off the on-device model download if it hasn't happened yet. */
  async warm(): Promise<void> {
    try {
      const api = promptApi()
      if (api && (await api.availability()) === 'downloadable') {
        void createSession(api)
          .then((s) => s.destroy?.())
          .catch(() => undefined)
      }
    } catch {
      /* unsupported browser */
    }
  }
}
