import type {
  ChallengeContext,
  ChallengeProvider,
  ChallengeReward,
  ChallengeSession,
  VerifyResult,
} from '@/providers/types'
import type { QuizQuestion, QuizTopic } from './questions'
import { buildQuiz } from './questions'

export const QUIZ_SIZE = 5
export const QUIZ_PASS = 4 // correct answers required out of QUIZ_SIZE

/**
 * Quiz provider: 5 questions, at least 4 correct to pass. Answers are stored
 * on the session by the UI; verify() grades them, so grading logic stays out
 * of React.
 */
export class QuizProvider implements ChallengeProvider {
  id = 'quiz'
  name = 'Quick quiz'
  description = `Answer ${QUIZ_SIZE} questions (${QUIZ_PASS}+ correct to pass).`

  constructor(
    private topic: QuizTopic = 'trivia',
    private customBank: QuizQuestion[] = [],
  ) {}

  estimateTime(_ctx: ChallengeContext): number {
    return 3
  }

  async start(ctx: ChallengeContext): Promise<ChallengeSession> {
    const questions = buildQuiz(this.topic, ctx.difficulty, QUIZ_SIZE, this.customBank)
    return {
      id: crypto.randomUUID(),
      providerId: this.id,
      startedAt: Date.now(),
      meta: { questions, answers: [] as number[] },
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
