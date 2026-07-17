import type { Settings } from '@/types'
import type {
  ChallengeContext,
  ChallengeProvider,
  ChallengeReward,
  ChallengeSession,
  VerifyResult,
} from '@/providers/types'
import { getSettings } from '@/storage'
import { GeminiClient } from '@/lib/gemini'
import { withTimeout } from '@/core/async'
import { buildStudyPrompt, parseStudyQuestions } from './generator'
import { recentPrompts, rememberPrompts } from './history'
import type { StudyQuestion, StudyResult } from './types'
import { STUDY_PASS_AVG, STUDY_SIZE } from './types'

export type { StudyQuestion, StudyResult } from './types'
export { STUDY_PASS_AVG, STUDY_SIZE } from './types'

interface StudyDeps {
  loadSettings: () => Promise<Settings>
  generate: (settings: Settings, ctx: ChallengeContext, subject: string) => Promise<StudyQuestion[]>
  history: {
    recent: (subject: string) => Promise<string[]>
    remember: (subject: string, prompts: string[]) => Promise<void>
  }
}

async function defaultGenerate(
  settings: Settings,
  ctx: ChallengeContext,
  subject: string,
): Promise<StudyQuestion[]> {
  const client = new GeminiClient(settings.ai.geminiApiKey)
  if (!client.hasKey()) throw new Error('A Gemini API key is required for study sessions.')
  const avoid = await recentPrompts(subject)
  const prompt = buildStudyPrompt(subject, ctx.difficulty, STUDY_SIZE, avoid)
  const text = await withTimeout(client.generateJson(prompt), 25_000, 'Study generation')
  return parseStudyQuestions(text, STUDY_SIZE)
}

/**
 * AI study session: the user names a subject; Gemini generates a diverse
 * mixed set (MC with explanations, scenarios, open answers evaluated by AI).
 * The UI records per-question StudyResults on session.meta; verify() averages
 * them — learning-first, ≥60 avg passes.
 */
export class StudyProvider implements ChallengeProvider {
  id = 'study'
  name = 'Study session'
  description = 'Name a subject — AI quizzes you with scenarios and open questions, and grades your answers.'

  private deps: StudyDeps

  constructor(deps: Partial<StudyDeps> = {}) {
    this.deps = {
      loadSettings: getSettings,
      generate: defaultGenerate,
      history: { recent: recentPrompts, remember: rememberPrompts },
      ...deps,
    }
  }

  estimateTime(_ctx: ChallengeContext): number {
    return 8
  }

  async start(ctx: ChallengeContext, subject = 'general knowledge'): Promise<ChallengeSession> {
    const settings = await this.deps.loadSettings()
    const questions = await this.deps.generate(settings, ctx, subject)
    void this.deps.history.remember(subject, questions.map((q) => q.prompt))
    return {
      id: crypto.randomUUID(),
      providerId: this.id,
      startedAt: Date.now(),
      meta: { questions, results: [] as StudyResult[], subject },
    }
  }

  async verify(session: ChallengeSession): Promise<VerifyResult> {
    const questions = session.meta.questions as StudyQuestion[]
    const results = session.meta.results as StudyResult[]
    if (results.length < questions.length) {
      return { solved: false, detail: 'Answer every question first.' }
    }
    const avg = results.reduce((sum, r) => sum + r.score, 0) / results.length
    return avg >= STUDY_PASS_AVG
      ? { solved: true, detail: `Average score ${Math.round(avg)}/100.` }
      : {
          solved: false,
          detail: `Average score ${Math.round(avg)}/100 — need ${STUDY_PASS_AVG}. Try a fresh set.`,
        }
  }

  reward(_ctx: ChallengeContext): ChallengeReward {
    return {} // real effort earns the full configured unlock
  }
}
