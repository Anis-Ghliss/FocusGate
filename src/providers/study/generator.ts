import type { Difficulty } from '@/types'
import { shuffleChoices } from '@/providers/quiz/questions'
import type { StudyMcQuestion, StudyOpenQuestion, StudyQuestion } from './types'

export function buildStudyPrompt(
  subject: string,
  difficulty: Difficulty,
  count: number,
  avoid: string[],
): string {
  const mcCount = Math.ceil(count / 2)
  const openCount = count - mcCount
  return [
    `You are a demanding but encouraging tutor. Create ${count} study questions about: ${subject}`,
    `Difficulty: ${difficulty}.`,
    'Composition:',
    `- ${mcCount} multiple-choice questions ("kind": "mc"): exactly 4 choices, one objectively correct, plus a 1-3 sentence "explanation" teaching why.`,
    `- ${openCount} open-ended questions ("kind": "open"): require a short free-text answer. Include "keyPoints" (3-5 things a good answer covers) and a concise "modelAnswer".`,
    '- At least one question of either kind must be set in a realistic "scenario" (a concrete situation the learner must reason about).',
    'Rules:',
    '- When a question has a "scenario", the scenario holds ALL the context, and "prompt" must be ONE short, direct question that does NOT restate or paraphrase the scenario.',
    '- Without a "scenario", the prompt stands alone.',
    '- Each question targets a DIFFERENT subtopic; make the set genuinely diverse.',
    '- Questions must be answerable without external material.',
    avoid.length > 0
      ? `- Do NOT repeat or closely paraphrase these previously asked questions:\n${avoid.map((a) => `  • ${a}`).join('\n')}`
      : '',
    'Respond with ONLY a JSON array, no prose, no markdown fences. Schema per element:',
    '{"kind":"mc","prompt":str,"scenario"?:str,"choices":[str,str,str,str],"answer":0-3,"explanation":str}',
    'or {"kind":"open","prompt":str,"scenario"?:str,"keyPoints":[str...],"modelAnswer":str}',
  ]
    .filter(Boolean)
    .join('\n')
}

function validMc(q: Record<string, unknown>): q is StudyMcQuestion & Record<string, unknown> {
  return (
    typeof q.prompt === 'string' &&
    q.prompt.trim().length > 0 &&
    Array.isArray(q.choices) &&
    q.choices.length === 4 &&
    q.choices.every((c: unknown) => typeof c === 'string') &&
    typeof q.answer === 'number' &&
    Number.isInteger(q.answer) &&
    q.answer >= 0 &&
    q.answer < 4 &&
    typeof q.explanation === 'string'
  )
}

function validOpen(q: Record<string, unknown>): q is StudyOpenQuestion & Record<string, unknown> {
  return (
    typeof q.prompt === 'string' &&
    q.prompt.trim().length > 0 &&
    Array.isArray(q.keyPoints) &&
    q.keyPoints.length >= 2 &&
    q.keyPoints.every((k: unknown) => typeof k === 'string') &&
    typeof q.modelAnswer === 'string' &&
    q.modelAnswer.trim().length > 0
  )
}

/** Locates the JSON array in model output and validates each variant. */
export function parseStudyQuestions(text: string, count: number): StudyQuestion[] {
  const start = text.indexOf('[')
  const end = text.lastIndexOf(']')
  if (start < 0 || end <= start) throw new Error('No JSON array in model output')

  let data: unknown
  try {
    data = JSON.parse(text.slice(start, end + 1))
  } catch {
    throw new Error('Model output is not valid JSON')
  }
  if (!Array.isArray(data)) throw new Error('Model output is not an array')

  const valid: StudyQuestion[] = []
  for (const raw of data as Record<string, unknown>[]) {
    if (raw?.kind === 'mc' && validMc(raw)) {
      const scenario = typeof raw.scenario === 'string' ? { scenario: raw.scenario } : {}
      // Re-shuffle locally to kill the model's positional answer bias.
      const shuffled = shuffleChoices({ prompt: raw.prompt, choices: raw.choices, answer: raw.answer })
      valid.push({
        kind: 'mc',
        prompt: raw.prompt,
        ...scenario,
        choices: shuffled.choices,
        answer: shuffled.answer,
        explanation: raw.explanation,
      })
    } else if (raw?.kind === 'open' && validOpen(raw)) {
      const scenario = typeof raw.scenario === 'string' ? { scenario: raw.scenario } : {}
      valid.push({
        kind: 'open',
        prompt: raw.prompt,
        ...scenario,
        keyPoints: raw.keyPoints,
        modelAnswer: raw.modelAnswer,
      })
    }
  }
  if (valid.length < count) {
    throw new Error(`Model produced ${valid.length}/${count} usable questions`)
  }
  return valid.slice(0, count)
}
