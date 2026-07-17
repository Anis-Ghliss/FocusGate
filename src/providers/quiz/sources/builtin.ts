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
  create(): Promise<LMSession>
}

function promptApi(): LMStatic | null {
  const g = globalThis as Record<string, unknown>
  if (g.LanguageModel) return g.LanguageModel as LMStatic
  const ai = g.ai as { languageModel?: LMStatic } | undefined
  return ai?.languageModel ?? null
}

export class BuiltinAISource implements QuestionSource {
  id = 'builtin-ai'

  async available(): Promise<boolean> {
    try {
      return (await promptApi()?.availability()) === 'available'
    } catch {
      return false
    }
  }

  async generate(req: GenerateRequest): Promise<QuizQuestion[]> {
    const api = promptApi()
    if (!api) throw new Error('Prompt API unavailable')
    const session = await api.create()
    try {
      const text = await session.prompt(buildPrompt(req))
      return parseModelOutput(text, req.count)
    } finally {
      session.destroy?.()
    }
  }

  /** Kicks off the on-device model download if it hasn't happened yet. */
  async warm(): Promise<void> {
    try {
      const api = promptApi()
      if ((await api?.availability()) === 'downloadable') {
        void api
          ?.create()
          .then((s) => s.destroy?.())
          .catch(() => undefined)
      }
    } catch {
      /* unsupported browser */
    }
  }
}
