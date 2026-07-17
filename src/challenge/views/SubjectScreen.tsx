import { useState } from 'react'
import type { Settings } from '@/types'

interface Props {
  settings: Settings
  onPick: (subject: string) => Promise<void>
  onBack: () => void
}

export function SubjectScreen({ settings, onPick, onBack }: Props) {
  const [draft, setDraft] = useState('')
  const [generating, setGenerating] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)

  const pick = async (subject: string) => {
    if (generating || !subject.trim()) return
    setGenerating(subject)
    setError(null)
    try {
      await onPick(subject.trim())
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err))
    } finally {
      setGenerating(null)
    }
  }

  return (
    <div>
      <button onClick={onBack} className="btn-ghost mb-4 -ml-2 px-2 py-1 text-xs">
        ← Back
      </button>
      <h2 className="text-2xl font-semibold text-zinc-50">What do you want to study?</h2>
      <p className="mt-2 text-sm text-zinc-500">
        The AI builds a fresh set of scenario, multiple-choice, and open questions on your subject
        — and grades your written answers with feedback.
      </p>

      {settings.quiz.subjects.length > 0 && (
        <div className="mt-6 flex flex-wrap gap-2">
          {settings.quiz.subjects.map((subject) => (
            <button
              key={subject}
              onClick={() => void pick(subject)}
              disabled={generating !== null}
              className="rounded-full border border-line bg-surface-raised px-4 py-2 text-sm text-zinc-200 transition-colors hover:border-accent/60 disabled:opacity-50"
            >
              {generating === subject ? (
                <span className="animate-pulse">generating…</span>
              ) : (
                subject
              )}
            </button>
          ))}
        </div>
      )}

      <div className="mt-5 flex gap-2">
        <input
          className="input"
          placeholder="Study anything… e.g. Database indexing"
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => e.key === 'Enter' && void pick(draft)}
          disabled={generating !== null}
        />
        <button
          className="btn-primary shrink-0"
          onClick={() => void pick(draft)}
          disabled={generating !== null || !draft.trim()}
        >
          {generating === draft.trim() && draft.trim() ? 'Generating…' : 'Start'}
        </button>
      </div>

      {error && <p className="mt-4 text-sm text-red-400">{error}</p>}
    </div>
  )
}
