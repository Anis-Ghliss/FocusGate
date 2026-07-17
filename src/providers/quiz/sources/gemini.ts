import type { GenerateRequest, QuestionSource } from './types'
import { buildPrompt } from './types'
import type { QuizQuestion } from '../questions'
import { parseModelOutput } from './parse'

/** Gemini API cloud source; used when the user has pasted an API key in settings. */
export class GeminiCloudSource implements QuestionSource {
  id = 'gemini'

  constructor(
    private apiKey: string,
    private fetchFn: typeof globalThis.fetch = (...args) => globalThis.fetch(...args),
  ) {}

  async available(): Promise<boolean> {
    return this.apiKey.trim().length > 0
  }

  async generate(req: GenerateRequest): Promise<QuizQuestion[]> {
    const res = await this.fetchFn(
      'https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent',
      {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          'x-goog-api-key': this.apiKey.trim(),
        },
        body: JSON.stringify({
          contents: [{ parts: [{ text: buildPrompt(req) }] }],
          generationConfig: { responseMimeType: 'application/json', temperature: 1.0 },
        }),
      },
    )
    if (!res.ok) throw new Error(`Gemini API responded with ${res.status}`)
    const json = (await res.json()) as {
      candidates?: { content?: { parts?: { text?: string }[] } }[]
    }
    const text = json.candidates?.[0]?.content?.parts?.[0]?.text
    if (typeof text !== 'string') throw new Error('Empty Gemini response')
    return parseModelOutput(text, req.count)
  }
}
