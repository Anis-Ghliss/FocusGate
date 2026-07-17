import type { QuizQuestion } from '../questions'
import { shuffle, validateQuestions } from '../questions'

/**
 * Turns raw model output into validated questions. Models sometimes wrap JSON
 * in markdown fences or prose despite instructions, so the array is located
 * structurally. Choices are re-shuffled locally to kill any positional bias
 * in the model's answer placement.
 */
export function parseModelOutput(
  text: string,
  count: number,
  random: () => number = Math.random,
): QuizQuestion[] {
  const start = text.indexOf('[')
  const end = text.lastIndexOf(']')
  if (start < 0 || end <= start) throw new Error('No JSON array in model output')

  let data: unknown
  try {
    data = JSON.parse(text.slice(start, end + 1))
  } catch {
    throw new Error('Model output is not valid JSON')
  }

  const valid = validateQuestions(data).map((q) => shuffleChoices(q, random))
  if (valid.length < count) {
    throw new Error(`Model produced ${valid.length}/${count} usable questions`)
  }
  return valid.slice(0, count)
}

export function shuffleChoices(q: QuizQuestion, random: () => number): QuizQuestion {
  const correct = q.choices[q.answer]!
  const choices = shuffle(q.choices, random)
  return { ...q, choices, answer: choices.indexOf(correct) }
}
