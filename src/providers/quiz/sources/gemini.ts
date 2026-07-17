import type { GenerateRequest, QuestionSource } from './types'
import { buildPrompt } from './types'
import type { QuizQuestion } from '../questions'
import { parseModelOutput } from './parse'

const BASE = 'https://generativelanguage.googleapis.com/v1beta'

/** Variants that are wrong for text quiz generation, even though they're "flash". */
const EXCLUDE = ['lite', 'image', 'tts', 'live', 'audio', 'exp', 'preview', 'thinking', '8b']

/**
 * Picks a model from what the key can actually use, rather than hardcoding an
 * id that Google may retire (which surfaces as a 404). Prefers the
 * `gemini-flash-latest` alias, then the newest plain flash model.
 */
export function pickModel(names: string[]): string | null {
  if (names.includes('gemini-flash-latest')) return 'gemini-flash-latest'
  const flash = names
    .filter((n) => n.includes('flash') && !EXCLUDE.some((x) => n.includes(x)))
    .sort()
    .reverse()
  return flash[0] ?? names.find((n) => n.includes('flash')) ?? names[0] ?? null
}

/** Gemini API cloud source; used when the user has pasted an API key in settings. */
export class GeminiCloudSource implements QuestionSource {
  id = 'gemini'
  private modelCache: string | null = null

  constructor(
    private apiKey: string,
    private fetchFn: typeof globalThis.fetch = (...args) => globalThis.fetch(...args),
  ) {}

  async available(): Promise<boolean> {
    return this.apiKey.trim().length > 0
  }

  private headers(): Record<string, string> {
    return { 'content-type': 'application/json', 'x-goog-api-key': this.apiKey.trim() }
  }

  private async resolveModel(): Promise<string> {
    if (this.modelCache) return this.modelCache
    const res = await this.fetchFn(`${BASE}/models?pageSize=1000`, { headers: this.headers() })
    if (!res.ok) throw new Error(`Gemini API responded with ${res.status} when listing models`)
    const json = (await res.json()) as {
      models?: { name: string; supportedGenerationMethods?: string[] }[]
    }
    const names = (json.models ?? [])
      .filter((m) => m.supportedGenerationMethods?.includes('generateContent'))
      .map((m) => m.name.replace(/^models\//, ''))
    const model = pickModel(names)
    if (!model) throw new Error('This API key has no model that supports generateContent')
    this.modelCache = model
    return model
  }

  private request(model: string, req: GenerateRequest): Promise<Response> {
    return this.fetchFn(`${BASE}/models/${model}:generateContent`, {
      method: 'POST',
      headers: this.headers(),
      body: JSON.stringify({
        contents: [{ parts: [{ text: buildPrompt(req) }] }],
        generationConfig: { responseMimeType: 'application/json', temperature: 1.0 },
      }),
    })
  }

  async generate(req: GenerateRequest): Promise<QuizQuestion[]> {
    let model = await this.resolveModel()
    let res = await this.request(model, req)
    if (res.status === 404) {
      // The cached/picked model got retired; re-discover once.
      this.modelCache = null
      model = await this.resolveModel()
      res = await this.request(model, req)
    }
    if (!res.ok) throw new Error(`Gemini API responded with ${res.status} (model ${model})`)
    const json = (await res.json()) as {
      candidates?: { content?: { parts?: { text?: string }[] } }[]
    }
    const text = json.candidates?.[0]?.content?.parts?.[0]?.text
    if (typeof text !== 'string') throw new Error('Empty Gemini response')
    return parseModelOutput(text, req.count)
  }
}
