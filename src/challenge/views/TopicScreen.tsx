import { useState } from 'react'
import type { QuizTopic, Settings } from '@/types'
import { parseBank } from '@/providers/quiz/questions'

interface Props {
  settings: Settings
  onPick: (topic: QuizTopic) => Promise<void>
  onBack: () => void
}

const TOPICS: { id: QuizTopic; icon: string; title: string; desc: string }[] = [
  { id: 'trivia', icon: '⌘', title: 'Programming trivia', desc: 'Algorithms, systems, languages, tooling.' },
  { id: 'vocabulary', icon: '✒', title: 'Vocabulary', desc: 'Advanced English words.' },
  { id: 'math', icon: '∑', title: 'Mental math', desc: 'Generated locally, always fresh.' },
]

export function TopicScreen({ settings, onPick, onBack }: Props) {
  const [generating, setGenerating] = useState<QuizTopic | null>(null)
  const deckSize = parseBank(settings.quiz.customBank).length

  const pick = async (topic: QuizTopic) => {
    if (generating) return
    setGenerating(topic)
    try {
      await onPick(topic)
    } finally {
      setGenerating(null)
    }
  }

  const card = (topic: QuizTopic, icon: string, title: string, desc: string, disabled = false) => (
    <button
      key={topic}
      onClick={() => void pick(topic)}
      disabled={disabled || generating !== null}
      className="card group w-full p-5 text-left transition-colors hover:border-accent/60 disabled:cursor-not-allowed disabled:opacity-50 disabled:hover:border-line"
    >
      <p className="font-medium text-zinc-100">
        <span className="mr-2 text-accent">{icon}</span>
        {title}
        {generating === topic && (
          <span className="ml-2 animate-pulse text-sm text-zinc-500">generating…</span>
        )}
      </p>
      <p className="mt-1 text-sm text-zinc-500">{desc}</p>
    </button>
  )

  return (
    <div>
      <button onClick={onBack} className="btn-ghost mb-4 -ml-2 px-2 py-1 text-xs">
        ← Back
      </button>
      <h2 className="text-2xl font-semibold text-zinc-50">Pick a topic</h2>
      <div className="mt-6 space-y-3">
        {TOPICS.map((t) => card(t.id, t.icon, t.title, t.desc))}
        {card(
          'custom',
          '♠',
          'My questions',
          deckSize > 0
            ? `${deckSize} questions from your own deck.`
            : 'Your deck is empty — add questions in Settings first.',
          deckSize === 0,
        )}
      </div>
    </div>
  )
}
