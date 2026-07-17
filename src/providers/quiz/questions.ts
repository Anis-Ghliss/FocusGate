import type { Difficulty, QuizTopic } from '@/types'

export interface QuizQuestion {
  prompt: string
  choices: string[]
  /** Index into choices. */
  answer: number
}

export type { QuizTopic }

export function shuffle<T>(arr: T[], random: () => number): T[] {
  const out = [...arr]
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1))
    ;[out[i], out[j]] = [out[j]!, out[i]!]
  }
  return out
}

/** Builds a multiple-choice question from a computed numeric answer. */
function numeric(prompt: string, answer: number, random: () => number): QuizQuestion {
  const distractors = new Set<number>()
  while (distractors.size < 3) {
    const delta = Math.floor(random() * 10) + 1
    const d = random() < 0.5 ? answer - delta : answer + delta
    if (d !== answer) distractors.add(d)
  }
  const choices = shuffle([answer, ...distractors], random)
  return { prompt, choices: choices.map(String), answer: choices.indexOf(answer) }
}

export function mathQuestion(difficulty: Difficulty, random: () => number = Math.random): QuizQuestion {
  const int = (lo: number, hi: number) => lo + Math.floor(random() * (hi - lo + 1))
  switch (difficulty) {
    case 'easy': {
      const a = int(12, 99)
      const b = int(12, 99)
      return numeric(`${a} + ${b} = ?`, a + b, random)
    }
    case 'medium': {
      const a = int(12, 29)
      const b = int(12, 29)
      return numeric(`${a} × ${b} = ?`, a * b, random)
    }
    case 'hard': {
      const b = int(13, 29)
      const q = int(13, 41)
      const r = int(0, b - 1)
      return numeric(`(${b * q + r} − ${r}) ÷ ${b} = ?`, q, random)
    }
  }
}

export const VOCABULARY: QuizQuestion[] = [
  { prompt: '"Ephemeral" most nearly means:', choices: ['long-lasting', 'short-lived', 'transparent', 'repetitive'], answer: 1 },
  { prompt: '"Obfuscate" most nearly means:', choices: ['to clarify', 'to confuse deliberately', 'to remove', 'to celebrate'], answer: 1 },
  { prompt: '"Laconic" most nearly means:', choices: ['using few words', 'lazy', 'loud', 'formal'], answer: 0 },
  { prompt: '"Ubiquitous" most nearly means:', choices: ['rare', 'everywhere at once', 'ancient', 'underwater'], answer: 1 },
  { prompt: '"Pragmatic" most nearly means:', choices: ['idealistic', 'practical', 'pessimistic', 'talkative'], answer: 1 },
  { prompt: '"Alacrity" most nearly means:', choices: ['eager willingness', 'bitterness', 'confusion', 'accuracy'], answer: 0 },
  { prompt: '"Intransigent" most nearly means:', choices: ['flexible', 'refusing to compromise', 'in transit', 'invisible'], answer: 1 },
  { prompt: '"Perfunctory" most nearly means:', choices: ['done with minimal effort', 'perfect', 'official', 'enthusiastic'], answer: 0 },
  { prompt: '"Sanguine" most nearly means:', choices: ['optimistic', 'bloody', 'exhausted', 'suspicious'], answer: 0 },
  { prompt: '"Recalcitrant" most nearly means:', choices: ['obedient', 'stubbornly resistant', 'recalculated', 'fragile'], answer: 1 },
]

export const TRIVIA: QuizQuestion[] = [
  { prompt: 'What is the average-case time complexity of quicksort?', choices: ['O(n)', 'O(n log n)', 'O(n²)', 'O(log n)'], answer: 1 },
  { prompt: 'Which data structure gives O(1) average lookup by key?', choices: ['Linked list', 'Hash table', 'Binary heap', 'B-tree'], answer: 1 },
  { prompt: 'In HTTP, status code 301 means:', choices: ['Not found', 'Moved permanently', 'Server error', 'Unauthorized'], answer: 1 },
  { prompt: 'TCP guarantees:', choices: ['Encryption', 'Ordered, reliable delivery', 'Low latency', 'Compression'], answer: 1 },
  { prompt: 'Which traversal of a BST yields sorted order?', choices: ['Pre-order', 'In-order', 'Post-order', 'Level-order'], answer: 1 },
  { prompt: 'What does ACID\'s "I" stand for?', choices: ['Idempotency', 'Isolation', 'Integrity', 'Immutability'], answer: 1 },
  { prompt: 'A stack is:', choices: ['FIFO', 'LIFO', 'Priority-ordered', 'Random access'], answer: 1 },
  { prompt: 'Dijkstra\'s algorithm fails with:', choices: ['Cycles', 'Negative edge weights', 'Dense graphs', 'Disconnected graphs'], answer: 1 },
  { prompt: 'In git, HEAD~2 refers to:', choices: ['Two branches back', 'The grandparent of HEAD', 'Two files changed', 'The second remote'], answer: 1 },
  { prompt: 'Which is NOT a NoSQL database?', choices: ['MongoDB', 'Cassandra', 'PostgreSQL', 'Redis'], answer: 2 },
  { prompt: 'Big-O of binary search on a sorted array:', choices: ['O(1)', 'O(log n)', 'O(n)', 'O(n log n)'], answer: 1 },
  { prompt: 'What does DNS resolve?', choices: ['IPs to MACs', 'Names to IPs', 'Ports to services', 'URLs to HTML'], answer: 1 },
]

/** Keeps only well-formed questions from untrusted data (user JSON, model output). */
export function validateQuestions(data: unknown): QuizQuestion[] {
  if (!Array.isArray(data)) return []
  return data.filter(
    (q): q is QuizQuestion =>
      typeof q?.prompt === 'string' &&
      q.prompt.trim().length > 0 &&
      Array.isArray(q?.choices) &&
      q.choices.length >= 2 &&
      q.choices.every((c: unknown) => typeof c === 'string') &&
      typeof q?.answer === 'number' &&
      Number.isInteger(q.answer) &&
      q.answer >= 0 &&
      q.answer < q.choices.length,
  )
}

/**
 * Custom question banks: users paste JSON matching QuizQuestion[] in settings.
 * Validated so bad input degrades gracefully.
 */
export function parseCustomBank(json: string): QuizQuestion[] {
  try {
    return validateQuestions(JSON.parse(json))
  } catch {
    return []
  }
}

/**
 * The friendly deck format — one question per line:
 *   What does CSS stand for? | Cascading Style Sheets | Computer Style System | Creative Sheets
 * First cell is the prompt, second the correct answer, the rest are wrong
 * answers (1–3 of them). Lines starting with # and blank lines are ignored.
 */
export function parseSimpleBank(text: string): QuizQuestion[] {
  return text
    .split('\n')
    .map((line) => line.trim())
    .filter((line) => line && !line.startsWith('#'))
    .map((line) => line.split('|').map((cell) => cell.trim()))
    .filter((cells) => cells.length >= 3 && cells.length <= 5 && cells.every(Boolean))
    .map(([prompt, correct, ...wrong]) => ({
      prompt: prompt!,
      choices: [correct!, ...wrong],
      answer: 0,
    }))
}

/** Accepts either the line format or raw QuizQuestion[] JSON (legacy). */
export function parseBank(text: string): QuizQuestion[] {
  const trimmed = text.trim()
  if (!trimmed) return []
  return trimmed.startsWith('[') ? parseCustomBank(trimmed) : parseSimpleBank(trimmed)
}

/** Re-shuffles a question's choices, keeping `answer` pointing at the correct one. */
export function shuffleChoices(q: QuizQuestion, random: () => number = Math.random): QuizQuestion {
  const correct = q.choices[q.answer]!
  const choices = shuffle(q.choices, random)
  return { ...q, choices, answer: choices.indexOf(correct) }
}

export function buildQuiz(
  topic: QuizTopic,
  difficulty: Difficulty,
  count: number,
  customBank: QuizQuestion[] = [],
  random: () => number = Math.random,
): QuizQuestion[] {
  if (topic === 'math') {
    return Array.from({ length: count }, () => mathQuestion(difficulty, random))
  }
  const bank = topic === 'vocabulary' ? VOCABULARY : topic === 'trivia' ? TRIVIA : customBank
  return shuffle(bank, random).slice(0, Math.min(count, bank.length))
}
