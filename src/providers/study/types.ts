/** Question formats for AI-generated study sessions. */

export interface StudyMcQuestion {
  kind: 'mc'
  prompt: string
  /** Optional realistic scenario the question is set in. */
  scenario?: string
  choices: string[]
  answer: number
  /** Shown after answering — the learning payload. */
  explanation: string
}

export interface StudyOpenQuestion {
  kind: 'open'
  prompt: string
  scenario?: string
  /** What a good answer should cover; drives AI evaluation. */
  keyPoints: string[]
  /** Shown after evaluation so the user learns the ideal answer. */
  modelAnswer: string
}

export type StudyQuestion = StudyMcQuestion | StudyOpenQuestion

export interface OpenEvaluation {
  /** 0–100. */
  score: number
  feedback: string
  /** Key points the answer missed. */
  missing: string[]
}

/** Per-question outcome recorded by the UI; verify() averages the scores. */
export interface StudyResult {
  score: number
  evaluated: boolean
}

/** Learning-first threshold: average score needed to earn the unlock. */
export const STUDY_PASS_AVG = 60

export const STUDY_SIZE = 4
