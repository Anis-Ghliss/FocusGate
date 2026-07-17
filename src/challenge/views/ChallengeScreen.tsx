import { useState } from 'react'
import type { Settings } from '@/types'
import type { ChallengeProvider, ChallengeSession } from '@/providers/types'
import { LeetCodeProvider } from '@/providers/leetcode'
import type { QuizQuestion } from '@/providers/quiz/questions'
import { reportSolved } from '@/lib/messages'
import { useNow } from '@/hooks/useChromeData'
import { formatCountdown } from '@/core/time'

interface Props {
  session: ChallengeSession
  provider: ChallengeProvider
  settings: Settings
  pattern: string
  target: string
  onSolved: () => void
  onBack: () => void
  onRetry: () => Promise<void>
}

export function ChallengeScreen(props: Props) {
  const { session, provider, settings, pattern, target, onSolved, onBack } = props
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  const submit = async () => {
    setBusy(true)
    setError(null)
    try {
      const result = await provider.verify(session)
      if (result.solved) {
        const solveTimeMs = Date.now() - session.startedAt
        const reward = provider.reward(settings.challenge)
        await reportSolved(pattern, target, provider.id, solveTimeMs, reward.unlockMinutes)
        onSolved()
      } else {
        setError(result.detail ?? 'Not verified yet.')
        if (provider.id === 'quiz') await props.onRetry() // fresh questions after a fail
      }
    } finally {
      setBusy(false)
    }
  }

  return (
    <div>
      <button onClick={onBack} className="btn-ghost mb-4 -ml-2 px-2 py-1 text-xs">
        ← Back
      </button>
      {session.providerId === 'leetcode' ? (
        <LeetCodeView session={session} onSubmit={submit} busy={busy} />
      ) : (
        <QuizView session={session} onSubmit={submit} busy={busy} />
      )}
      {error && <p className="mt-4 text-sm text-amber-400">{error}</p>}
    </div>
  )
}

function LeetCodeView({
  session,
  onSubmit,
  busy,
}: {
  session: ChallengeSession
  onSubmit: () => void
  busy: boolean
}) {
  const now = useNow()
  const problem = LeetCodeProvider.problemOf(session)
  const url = LeetCodeProvider.urlOf(session)
  const elapsed = now - session.startedAt

  return (
    <div className="card p-6">
      <div className="flex items-start justify-between">
        <div>
          <p className="text-xs uppercase tracking-wider text-zinc-500">
            {problem.category} · {problem.difficulty}
          </p>
          <h2 className="mt-1 text-2xl font-semibold text-zinc-50">{problem.title}</h2>
        </div>
        <span className="font-mono text-sm tabular-nums text-zinc-500">
          {formatCountdown(elapsed)}
        </span>
      </div>

      <p className="mt-3 text-sm text-zinc-400">
        Get it <span className="text-zinc-200">Accepted</span> on LeetCode (signed in, in this
        browser), then verify. Your recent accepted submissions are checked for this exact
        problem, timestamped after this challenge started — just clicking the button won&rsquo;t
        work.
      </p>

      <div className="mt-6 flex gap-3">
        <button
          className="btn-primary"
          onClick={() => chrome.tabs.create({ url, active: true })}
        >
          Open on LeetCode ↗
        </button>
        <button className="btn-secondary" onClick={onSubmit} disabled={busy}>
          {busy ? 'Checking…' : 'Verify my solution'}
        </button>
      </div>
    </div>
  )
}

function QuizView({
  session,
  onSubmit,
  busy,
}: {
  session: ChallengeSession
  onSubmit: () => void
  busy: boolean
}) {
  const questions = session.meta.questions as QuizQuestion[]
  const [answers, setAnswers] = useState<(number | null)[]>(questions.map(() => null))
  const originLabel =
    { 'builtin-ai': 'on-device AI', 'ai-cached': 'on-device AI', gemini: 'Gemini' }[
      session.meta.origin as string
    ] ?? null

  const choose = (qi: number, ci: number) => {
    const next = [...answers]
    next[qi] = ci
    setAnswers(next)
    // verify() reads answers off the session; unanswered slots grade as wrong
    session.meta.answers = next.map((a) => a ?? -1)
  }

  const complete = answers.every((a) => a !== null)

  return (
    <div className="space-y-4">
      {questions.map((q, qi) => (
        <div key={qi} className="card p-5">
          <p className="font-medium text-zinc-100">
            <span className="mr-2 text-zinc-600">{qi + 1}.</span>
            {q.prompt}
          </p>
          <div className="mt-3 grid grid-cols-2 gap-2">
            {q.choices.map((choice, ci) => (
              <button
                key={ci}
                onClick={() => choose(qi, ci)}
                className={`rounded-lg border px-3 py-2 text-left text-sm transition-colors ${
                  answers[qi] === ci
                    ? 'border-accent bg-accent/10 text-zinc-100'
                    : 'border-line text-zinc-400 hover:border-zinc-500'
                }`}
              >
                {choice}
              </button>
            ))}
          </div>
        </div>
      ))}
      <button className="btn-primary w-full" onClick={onSubmit} disabled={!complete || busy}>
        Submit answers
      </button>
      {originLabel && (
        <p className="text-center text-xs text-zinc-600">Fresh questions generated by {originLabel}</p>
      )}
    </div>
  )
}
