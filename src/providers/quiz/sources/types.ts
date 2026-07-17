import type { Difficulty, QuizTopic } from '@/types'
import type { QuizQuestion } from '../questions'

export interface GenerateRequest {
  topic: Exclude<QuizTopic, 'math' | 'custom'>
  difficulty: Difficulty
  count: number
}

/**
 * A source of quiz questions. Sources are tried in order (on-device AI →
 * cloud API → static banks); the first available one that produces enough
 * valid questions wins. generate() must throw on failure so the chain can
 * fall through.
 */
export interface QuestionSource {
  id: string
  available(): Promise<boolean>
  generate(req: GenerateRequest): Promise<QuizQuestion[]>
}

const TOPIC_PROMPTS: Record<GenerateRequest['topic'], string> = {
  trivia: 'programming and computer-science trivia (algorithms, data structures, networking, databases, languages, tooling)',
  vocabulary: 'English vocabulary ("X most nearly means…" style, using genuinely advanced words)',
}

export function buildPrompt(req: GenerateRequest): string {
  return [
    `Generate ${req.count} multiple-choice questions about ${TOPIC_PROMPTS[req.topic]}.`,
    `Difficulty: ${req.difficulty}.`,
    'Rules:',
    '- Each question has exactly ONE objectively correct answer. No opinion or ambiguity.',
    '- Exactly 4 answer choices per question, with plausible but clearly wrong distractors.',
    '- Vary subject matter; avoid the most textbook-famous examples.',
    '- Double-check each answer index before emitting it.',
    'Respond with ONLY a JSON array, no prose, no markdown fences:',
    '[{"prompt": "…", "choices": ["…","…","…","…"], "answer": 0}]',
    'where "answer" is the 0-based index of the correct choice.',
  ].join('\n')
}
