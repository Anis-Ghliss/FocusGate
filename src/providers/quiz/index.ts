import type { QuizTopic, Settings } from '@/types'
import type {
  ChallengeContext,
  ChallengeProvider,
  ChallengeReward,
  ChallengeSession,
  VerifyResult,
} from '@/providers/types'
import { getSettings } from '@/storage'
import type { QuizQuestion } from './questions'
import type { ObtainedQuestions } from './service'
import { obtainQuestions } from './service'

export const QUIZ_SIZE = 5
export const QUIZ_PASS = 4 // correct answers required out of QUIZ_SIZE

interface QuizDeps {
  loadSettings: () => Promise<Settings>
  obtain: (
    settings: Settings,
    difficulty: ChallengeContext['difficulty'],
    count: number,
    topic: QuizTopic,
  ) => Promise<ObtainedQuestions>
}

/**
 * Quiz provider: 5 questions, at least 4 correct to pass. Question acquisition
 * (on-device AI → cloud → static banks) lives in service.ts; answers are
 * stored on the session by the UI and verify() grades them, so grading logic
 * stays out of React.
 */
export class QuizProvider implements ChallengeProvider {
  id = 'quiz'
  name = 'Quick quiz'
  description = `Answer ${QUIZ_SIZE} questions (${QUIZ_PASS}+ correct to pass). AI-generated when available.`

  private deps: QuizDeps

  constructor(deps: Partial<QuizDeps> = {}) {
    this.deps = { loadSettings: getSettings, obtain: obtainQuestions, ...deps }
  }

  estimateTime(_ctx: ChallengeContext): number {
    return 3
  }

  /** The topic is chosen by the user on the gate page, right before starting. */
  async start(ctx: ChallengeContext, topic: QuizTopic = 'trivia'): Promise<ChallengeSession> {
    const settings = await this.deps.loadSettings()
    const { questions, origin } = await this.deps.obtain(settings, ctx.difficulty, QUIZ_SIZE, topic)
    return {
      id: crypto.randomUUID(),
      providerId: this.id,
      startedAt: Date.now(),
      meta: { questions, answers: [] as number[], origin, topic },
    }
  }

  async verify(session: ChallengeSession): Promise<VerifyResult> {
    const questions = session.meta.questions as QuizQuestion[]
    const answers = session.meta.answers as number[]
    if (answers.length < questions.length) {
      return { solved: false, detail: 'Answer every question first.' }
    }
    const correct = questions.filter((q, i) => answers[i] === q.answer).length
    const needed = Math.min(QUIZ_PASS, questions.length)
    return correct >= needed
      ? { solved: true, detail: `${correct}/${questions.length} correct.` }
      : { solved: false, detail: `${correct}/${questions.length} correct — need ${needed}. New questions coming up.` }
  }

  reward(_ctx: ChallengeContext): ChallengeReward {
    // A 3-minute quiz earns a shorter unlock than a real coding problem.
    return { unlockMinutes: 15 }
  }
}
