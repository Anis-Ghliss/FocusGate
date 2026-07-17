import { GeminiClient } from '@/lib/gemini'
import type { GenerateRequest, QuestionSource } from './types'
import { buildPrompt } from './types'
import type { QuizQuestion } from '../questions'
import { parseModelOutput } from './parse'

/** Gemini API cloud source; used when the user has pasted an API key in settings. */
export class GeminiCloudSource implements QuestionSource {
  id = 'gemini'
  private client: GeminiClient

  constructor(apiKey: string, fetchFn?: typeof globalThis.fetch) {
    this.client = fetchFn ? new GeminiClient(apiKey, fetchFn) : new GeminiClient(apiKey)
  }

  async available(): Promise<boolean> {
    return this.client.hasKey()
  }

  async generate(req: GenerateRequest): Promise<QuizQuestion[]> {
    const text = await this.client.generateJson(buildPrompt(req))
    return parseModelOutput(text, req.count)
  }
}
