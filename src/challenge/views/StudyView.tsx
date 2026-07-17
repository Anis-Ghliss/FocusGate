import { useState } from 'react'
import type { Settings } from '@/types'
import type { ChallengeSession } from '@/providers/types'
import type { StudyQuestion, StudyResult } from '@/providers/study'
import { STUDY_PASS_AVG } from '@/providers/study'
import type { OpenEvaluation, StudyOpenQuestion } from '@/providers/study/types'
import { evaluateOpen } from '@/providers/study/evaluator'
import { GeminiClient } from '@/lib/gemini'

interface Props {
  session: ChallengeSession
  settings: Settings
  busy: boolean
  onSubmit: () => void
  onRetry: () => Promise<void>
}

type Phase = 'answer' | 'evaluating' | 'feedback' | 'summary'

export function StudyView({ session, settings, busy, onSubmit, onRetry }: Props) {
  const questions = session.meta.questions as StudyQuestion[]
  const results = session.meta.results as StudyResult[]
  const subject = session.meta.subject as string

  const [idx, setIdx] = useState(0)
  const [phase, setPhase] = useState<Phase>('answer')
  const [mcChoice, setMcChoice] = useState<number | null>(null)
  const [openAnswer, setOpenAnswer] = useState('')
  const [evaluation, setEvaluation] = useState<OpenEvaluation | null>(null)
  const [retrying, setRetrying] = useState(false)

  const question = questions[idx]!

  const answerMc = (ci: number) => {
    if (phase !== 'answer' || question.kind !== 'mc') return
    setMcChoice(ci)
    results.push({ score: ci === question.answer ? 100 : 0, evaluated: true })
    setPhase('feedback')
  }

  const submitOpen = async () => {
    if (question.kind !== 'open' || !openAnswer.trim()) return
    setPhase('evaluating')
    const client = new GeminiClient(settings.ai.geminiApiKey)
    const ev = await evaluateOpen(client, question as StudyOpenQuestion, openAnswer)
    setEvaluation(ev)
    results.push({ score: ev.score, evaluated: true })
    setPhase('feedback')
  }

  const next = () => {
    if (idx + 1 < questions.length) {
      setIdx(idx + 1)
      setPhase('answer')
      setMcChoice(null)
      setOpenAnswer('')
      setEvaluation(null)
    } else {
      setPhase('summary')
    }
  }

  if (phase === 'summary') {
    const avg = Math.round(results.reduce((s, r) => s + r.score, 0) / results.length)
    const passed = avg >= STUDY_PASS_AVG
    return (
      <div className="card p-6 text-center">
        <p className="text-xs uppercase tracking-wider text-zinc-500">{subject}</p>
        <p className={`mt-4 text-5xl font-semibold tabular-nums ${passed ? 'text-accent' : 'text-amber-400'}`}>
          {avg}
          <span className="text-xl text-zinc-500">/100</span>
        </p>
        <div className="mx-auto mt-4 flex max-w-56 justify-center gap-1.5">
          {results.map((r, i) => (
            <span
              key={i}
              title={`Q${i + 1}: ${r.score}`}
              className={`h-1.5 flex-1 rounded-full ${r.score >= STUDY_PASS_AVG ? 'bg-accent' : 'bg-red-400/70'}`}
            />
          ))}
        </div>
        {passed ? (
          <>
            <p className="mt-4 text-sm text-zinc-400">Nice work — you earned it.</p>
            <button className="btn-primary mt-6" onClick={onSubmit} disabled={busy}>
              {busy ? 'Unlocking…' : 'Claim unlock'}
            </button>
          </>
        ) : (
          <>
            <p className="mt-4 text-sm text-zinc-400">
              Below {STUDY_PASS_AVG} average — review the feedback and try a fresh set.
            </p>
            <button
              className="btn-secondary mt-6"
              disabled={retrying}
              onClick={() => {
                setRetrying(true)
                void onRetry().finally(() => setRetrying(false))
              }}
            >
              {retrying ? 'Generating…' : 'Try a fresh set'}
            </button>
          </>
        )}
      </div>
    )
  }

  return (
    <div className="card p-6">
      <div className="mb-4 flex items-center justify-between">
        <p className="text-xs uppercase tracking-wider text-zinc-500">{subject}</p>
        <p className="text-xs tabular-nums text-zinc-500">
          {idx + 1} / {questions.length}
        </p>
      </div>

      {question.scenario && (
        <div className="mb-4 rounded-lg border-l-2 border-accent/60 bg-surface p-4">
          <p className="mb-1 text-[10px] font-medium uppercase tracking-widest text-zinc-500">
            Scenario
          </p>
          <p className="text-sm text-zinc-300">{question.scenario}</p>
        </div>
      )}
      <p className="font-medium text-zinc-100">{question.prompt}</p>

      {question.kind === 'mc' ? (
        <div className="mt-4 grid gap-2">
          {question.choices.map((choice, ci) => {
            const showState = phase === 'feedback'
            const cls =
              showState && ci === question.answer
                ? 'border-accent bg-accent/10 text-zinc-100'
                : showState && ci === mcChoice
                  ? 'border-red-400/70 bg-red-400/10 text-zinc-200'
                  : mcChoice === ci
                    ? 'border-accent bg-accent/10 text-zinc-100'
                    : 'border-line text-zinc-400 hover:border-zinc-500'
            return (
              <button
                key={ci}
                onClick={() => answerMc(ci)}
                disabled={phase !== 'answer'}
                className={`rounded-lg border px-3 py-2 text-left text-sm transition-colors ${cls}`}
              >
                {choice}
              </button>
            )
          })}
          {phase === 'feedback' && (
            <div className="mt-2 rounded-lg bg-surface p-4 text-sm">
              <p className={mcChoice === question.answer ? 'text-accent' : 'text-red-400'}>
                {mcChoice === question.answer ? 'Correct.' : 'Not quite.'}
              </p>
              <p className="mt-1 text-zinc-400">{question.explanation}</p>
            </div>
          )}
        </div>
      ) : (
        <div className="mt-4">
          {phase === 'answer' && (
            <>
              <textarea
                className="input h-28"
                placeholder="Write your answer — a few sentences is enough…"
                value={openAnswer}
                onChange={(e) => setOpenAnswer(e.target.value)}
              />
              <button
                className="btn-primary mt-3"
                onClick={() => void submitOpen()}
                disabled={!openAnswer.trim()}
              >
                Submit answer
              </button>
            </>
          )}
          {phase === 'evaluating' && (
            <p className="mt-2 animate-pulse text-sm text-zinc-500">Evaluating your answer…</p>
          )}
          {phase === 'feedback' && evaluation && (
            <div className="mt-2 space-y-3 rounded-lg bg-surface p-4 text-sm">
              <p className={evaluation.score >= STUDY_PASS_AVG ? 'text-accent' : 'text-amber-400'}>
                Score: {evaluation.score}/100
              </p>
              <p className="text-zinc-300">{evaluation.feedback}</p>
              {evaluation.missing.length > 0 && (
                <div>
                  <p className="text-zinc-500">You didn&rsquo;t cover:</p>
                  <ul className="mt-1 list-inside list-disc text-zinc-400">
                    {evaluation.missing.map((m, i) => (
                      <li key={i}>{m}</li>
                    ))}
                  </ul>
                </div>
              )}
              <div>
                <p className="text-zinc-500">Model answer:</p>
                <p className="mt-1 text-zinc-300">{(question as StudyOpenQuestion).modelAnswer}</p>
              </div>
            </div>
          )}
        </div>
      )}

      {phase === 'feedback' && (
        <button className="btn-secondary mt-4" onClick={next}>
          {idx + 1 < questions.length ? 'Next question' : 'See results'}
        </button>
      )}
    </div>
  )
}
