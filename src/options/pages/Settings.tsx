import { useEffect, useRef, useState } from 'react'
import type { Category, Difficulty, QuizTopic, Settings } from '@/types'
import { useSettings } from '@/hooks/useChromeData'
import { setSettings } from '@/storage'
import { normalizePattern } from '@/core/matcher'
import { parseCustomBank } from '@/providers/quiz/questions'
import { BuiltinAISource, diagnoseChain, sourceChain } from '@/providers/quiz/sources'
import type { SourceDiagnostic } from '@/providers/quiz/sources'
import type { BuiltinAvailability } from '@/providers/quiz/sources/builtin'
import type { CapturedError } from '@/lib/errorReporter'
import { clearCapturedErrors, getCapturedErrors } from '@/lib/errorReporter'

const CATEGORIES: Category[] = ['arrays', 'dp', 'graphs', 'trees', 'strings', 'random']
const COOLDOWNS = [15, 30, 60, 90, 120]
const UNLOCKS = [
  { minutes: 15, label: '15 min' },
  { minutes: 30, label: '30 min' },
  { minutes: 60, label: '1 hour' },
  { minutes: 0, label: 'Until browser closes' },
]

export function SettingsPage() {
  const { value: settings, loaded } = useSettings()
  const [newSite, setNewSite] = useState('')
  const [siteError, setSiteError] = useState<string | null>(null)
  const fileRef = useRef<HTMLInputElement>(null)

  if (!loaded) return null

  const save = (patch: Partial<Settings>) => void setSettings({ ...settings, ...patch })

  const addSite = () => {
    const pattern = normalizePattern(newSite)
    if (!pattern) {
      setSiteError('Enter a domain like reddit.com or *.youtube.com')
      return
    }
    setSiteError(null)
    setNewSite('')
    if (!settings.blockedPatterns.includes(pattern)) {
      save({ blockedPatterns: [...settings.blockedPatterns, pattern] })
    }
  }

  const exportSettings = () => {
    const blob = new Blob([JSON.stringify(settings, null, 2)], { type: 'application/json' })
    const a = document.createElement('a')
    a.href = URL.createObjectURL(blob)
    a.download = 'focusgate-settings.json'
    a.click()
    URL.revokeObjectURL(a.href)
  }

  const importSettings = async (file: File) => {
    try {
      const parsed = JSON.parse(await file.text()) as Partial<Settings>
      const patterns = Array.isArray(parsed.blockedPatterns)
        ? parsed.blockedPatterns.map(normalizePattern).filter((p): p is string => p !== null)
        : settings.blockedPatterns
      save({ ...parsed, blockedPatterns: patterns })
    } catch {
      setSiteError('Import failed: not a valid settings file.')
    }
  }

  return (
    <div className="space-y-6">
      <Section title="Blocked sites">
        <div className="flex flex-wrap gap-2">
          {settings.blockedPatterns.map((p) => (
            <span
              key={p}
              className="inline-flex items-center gap-2 rounded-full border border-line bg-surface-overlay px-3 py-1 text-sm text-zinc-300"
            >
              {p}
              <button
                aria-label={`Remove ${p}`}
                className="text-zinc-600 hover:text-red-400"
                onClick={() =>
                  save({ blockedPatterns: settings.blockedPatterns.filter((x) => x !== p) })
                }
              >
                ×
              </button>
            </span>
          ))}
        </div>
        <div className="mt-3 flex gap-2">
          <input
            className="input"
            placeholder="Add a domain — supports wildcards, e.g. *.youtube.com"
            value={newSite}
            onChange={(e) => setNewSite(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && addSite()}
          />
          <button className="btn-secondary shrink-0" onClick={addSite}>
            Add
          </button>
        </div>
        {siteError && <p className="mt-2 text-sm text-red-400">{siteError}</p>}
      </Section>

      <Section title="Challenge">
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <span className="label">Preferred challenge</span>
            <select
              className="input"
              value={settings.challenge.providerId}
              onChange={(e) =>
                save({ challenge: { ...settings.challenge, providerId: e.target.value } })
              }
            >
              <option value="leetcode">LeetCode problem</option>
              <option value="quiz">Quick quiz</option>
            </select>
          </div>
          <div>
            <span className="label">Difficulty</span>
            <select
              className="input"
              value={settings.challenge.difficulty}
              onChange={(e) =>
                save({
                  challenge: { ...settings.challenge, difficulty: e.target.value as Difficulty },
                })
              }
            >
              <option value="easy">Easy</option>
              <option value="medium">Medium</option>
              <option value="hard">Hard</option>
            </select>
          </div>
        </div>
        <div className="mt-4 grid gap-4 sm:grid-cols-2">
          <div>
            <span className="label">Quiz topic</span>
            <select
              className="input"
              value={settings.quiz.topic}
              onChange={(e) => save({ quiz: { ...settings.quiz, topic: e.target.value as QuizTopic } })}
            >
              <option value="trivia">Programming trivia</option>
              <option value="vocabulary">Vocabulary</option>
              <option value="math">Math (generated locally)</option>
              <option value="custom">Custom question bank</option>
            </select>
          </div>
        </div>
        {settings.quiz.topic === 'custom' && (
          <div className="mt-4">
            <span className="label">
              Custom bank — JSON array of {'{prompt, choices, answer}'} (
              {parseCustomBank(settings.quiz.customBank).length} valid questions)
            </span>
            <textarea
              className="input h-32 font-mono text-xs"
              placeholder='[{"prompt": "2+2?", "choices": ["3","4","5","6"], "answer": 1}]'
              value={settings.quiz.customBank}
              onChange={(e) => save({ quiz: { ...settings.quiz, customBank: e.target.value } })}
            />
          </div>
        )}
        <div className="mt-4">
          <span className="label">Categories</span>
          <div className="flex flex-wrap gap-2">
            {CATEGORIES.map((cat) => {
              const active = settings.challenge.categories.includes(cat)
              return (
                <button
                  key={cat}
                  onClick={() => {
                    const categories = active
                      ? settings.challenge.categories.filter((c) => c !== cat)
                      : [...settings.challenge.categories, cat]
                    save({ challenge: { ...settings.challenge, categories } })
                  }}
                  className={`rounded-full border px-3 py-1 text-sm transition-colors ${
                    active
                      ? 'border-accent/60 bg-accent/10 text-accent'
                      : 'border-line text-zinc-500 hover:text-zinc-300'
                  }`}
                >
                  {cat}
                </button>
              )
            })}
          </div>
        </div>
      </Section>

      <Section title="Timing">
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <span className="label">Cooldown (the &ldquo;I&rsquo;ll wait&rdquo; option)</span>
            <select
              className="input"
              value={COOLDOWNS.includes(settings.cooldownMinutes) ? settings.cooldownMinutes : -1}
              onChange={(e) => {
                const v = Number(e.target.value)
                if (v > 0) save({ cooldownMinutes: v })
              }}
            >
              {COOLDOWNS.map((m) => (
                <option key={m} value={m}>
                  {m >= 60 ? `${m / 60}h${m % 60 ? ` ${m % 60}m` : ''}` : `${m} min`}
                </option>
              ))}
              <option value={-1}>Custom: {settings.cooldownMinutes} min</option>
            </select>
            <input
              type="number"
              min={1}
              max={720}
              className="input mt-2"
              value={settings.cooldownMinutes}
              onChange={(e) => {
                const v = Math.max(1, Math.min(720, Number(e.target.value) || 1))
                save({ cooldownMinutes: v })
              }}
            />
          </div>
          <div>
            <span className="label">Unlock duration after success</span>
            <select
              className="input"
              value={settings.unlockMinutes}
              onChange={(e) => save({ unlockMinutes: Number(e.target.value) })}
            >
              {UNLOCKS.map((u) => (
                <option key={u.minutes} value={u.minutes}>
                  {u.label}
                </option>
              ))}
            </select>
          </div>
        </div>
      </Section>

      <Section title="AI question generation">
        <p className="mb-4 text-sm text-zinc-500">
          Trivia and vocabulary quizzes use fresh AI-generated questions when possible, so
          there&rsquo;s nothing to memorize. Fallback order: on-device AI → Gemini API → built-in
          question banks. Math is always generated locally.
        </p>
        <OnDeviceStatus />
        <div className="mt-4">
          <span className="label">Gemini API key (optional, stored locally)</span>
          <input
            type="password"
            className="input"
            placeholder="AIza…"
            value={settings.ai.geminiApiKey}
            onChange={(e) => save({ ai: { ...settings.ai, geminiApiKey: e.target.value } })}
          />
        </div>
        <AITester settings={settings} />
      </Section>

      <Section title="Emergency unlock">
        <Toggle
          label="Allow emergency unlocks"
          checked={settings.emergency.enabled}
          onChange={(enabled) => save({ emergency: { ...settings.emergency, enabled } })}
        />
        {settings.emergency.enabled && (
          <div className="mt-3 max-w-40">
            <span className="label">Per day</span>
            <input
              type="number"
              min={1}
              max={10}
              className="input"
              value={settings.emergency.perDay}
              onChange={(e) =>
                save({
                  emergency: {
                    ...settings.emergency,
                    perDay: Math.max(1, Math.min(10, Number(e.target.value) || 1)),
                  },
                })
              }
            />
          </div>
        )}
      </Section>

      <Section title="Diagnostics">
        <RecentErrors />
      </Section>

      <Section title="General">
        <div className="space-y-3">
          <Toggle
            label="Dark mode"
            checked={settings.theme === 'dark'}
            onChange={(dark) => save({ theme: dark ? 'dark' : 'light' })}
          />
          <Toggle
            label="Notifications"
            checked={settings.notifications}
            onChange={(notifications) => save({ notifications })}
          />
        </div>
        <div className="mt-5 flex gap-2">
          <button className="btn-secondary" onClick={exportSettings}>
            Export settings
          </button>
          <button className="btn-secondary" onClick={() => fileRef.current?.click()}>
            Import settings
          </button>
          <input
            ref={fileRef}
            type="file"
            accept="application/json"
            className="hidden"
            onChange={(e) => {
              const f = e.target.files?.[0]
              if (f) void importSettings(f)
              e.target.value = ''
            }}
          />
        </div>
      </Section>
    </div>
  )
}

const SOURCE_NAMES: Record<string, string> = { 'builtin-ai': 'On-device AI', gemini: 'Gemini API' }

function AITester({ settings }: { settings: Settings }) {
  const [running, setRunning] = useState(false)
  const [testing, setTesting] = useState<string | null>(null)
  const [results, setResults] = useState<SourceDiagnostic[] | null>(null)

  const run = async () => {
    setRunning(true)
    setResults(null)
    try {
      const topic = settings.quiz.topic === 'custom' || settings.quiz.topic === 'math'
        ? 'trivia'
        : settings.quiz.topic
      await diagnoseChain(
        { topic, difficulty: settings.challenge.difficulty, count: 5 },
        sourceChain(settings),
        (partial, current) => {
          setResults(partial)
          setTesting(current)
        },
      )
    } finally {
      setRunning(false)
      setTesting(null)
    }
  }

  const icon = { ok: '✓', skipped: '–', failed: '✕' }
  const color = { ok: 'text-accent', skipped: 'text-zinc-500', failed: 'text-red-400' }
  const names = SOURCE_NAMES

  return (
    <div className="mt-5 border-t border-line pt-4">
      <button className="btn-secondary" onClick={() => void run()} disabled={running}>
        {running ? 'Testing…' : 'Test AI generation'}
      </button>
      {testing && (
        <p className="mt-3 animate-pulse text-sm text-zinc-500">
          Testing {names[testing] ?? testing}… (a freshly downloaded on-device model can take up to
          45s on its first run)
        </p>
      )}
      {results && (
        <ul className="mt-3 space-y-2 text-sm">
          {results.map((r) => (
            <li key={r.id}>
              <span className={`mr-2 font-mono ${color[r.status]}`}>{icon[r.status]}</span>
              <span className="text-zinc-300">{names[r.id] ?? r.id}</span>
              <span className="ml-2 text-zinc-500">{r.detail}</span>
              {r.sample && <p className="ml-6 mt-1 text-xs text-zinc-600">e.g. “{r.sample}”</p>}
            </li>
          ))}
          {!running && results.every((r) => r.status !== 'ok') && (
            <li className="text-xs text-amber-400">
              No AI source is working — quizzes will use the built-in question banks.
            </li>
          )}
        </ul>
      )}
    </div>
  )
}

function RecentErrors() {
  const [errors, setErrors] = useState<CapturedError[]>([])
  useEffect(() => {
    void getCapturedErrors().then(setErrors)
  }, [])

  if (errors.length === 0) {
    return <p className="text-sm text-zinc-500">No errors captured from extension pages. 🎉</p>
  }
  return (
    <div>
      <p className="mb-3 text-sm text-zinc-500">
        Recent errors from extension pages (newest first) — paste these when reporting a problem:
      </p>
      <ul className="space-y-2">
        {errors.map((e, i) => (
          <li key={i} className="rounded-lg bg-surface p-3 font-mono text-xs text-red-300">
            <span className="text-zinc-500">
              {new Date(e.at).toLocaleString()} · {e.page} ·{' '}
            </span>
            {e.message}
          </li>
        ))}
      </ul>
      <button
        className="btn-ghost mt-3 px-2 py-1 text-xs"
        onClick={() => void clearCapturedErrors().then(() => setErrors([]))}
      >
        Clear
      </button>
    </div>
  )
}

function OnDeviceStatus() {
  const [status, setStatus] = useState<'checking' | BuiltinAvailability>('checking')
  const [downloadError, setDownloadError] = useState<string | null>(null)
  const source = useRef(new BuiltinAISource()).current

  const refresh = () => void source.availabilityState().then(setStatus)
  useEffect(() => {
    refresh()
    const id = setInterval(refresh, 5000) // picks up download progress → available
    return () => clearInterval(id)
  }, [])

  const startDownload = async () => {
    setDownloadError(null)
    try {
      setStatus('downloading')
      await source.requestDownload()
      refresh()
    } catch (err) {
      setDownloadError(err instanceof Error ? err.message : String(err))
      refresh()
    }
  }

  const dot = {
    checking: 'bg-zinc-500',
    available: 'bg-accent',
    downloadable: 'bg-amber-400',
    downloading: 'bg-amber-400 animate-pulse',
    unavailable: 'bg-red-400',
    unsupported: 'bg-red-400',
  }[status]
  const text = {
    checking: 'Checking on-device AI…',
    available: 'On-device AI (Gemini Nano) is ready.',
    downloadable:
      'On-device AI is supported, but the model (~2 GB, one time) hasn’t been downloaded yet.',
    downloading: 'On-device model is downloading — this can take a few minutes.',
    unavailable: 'On-device AI reports unavailable (device requirements not met).',
    unsupported:
      'This browser has no Prompt API (needs Chrome 138+). A Gemini API key or the built-in banks will be used.',
  }[status]

  return (
    <div>
      <p className="flex items-center gap-2 text-sm text-zinc-300">
        <span className={`h-2 w-2 rounded-full ${dot}`} />
        {text}
      </p>
      {status === 'downloadable' && (
        <button className="btn-secondary mt-3" onClick={() => void startDownload()}>
          Download on-device model
        </button>
      )}
      {downloadError && <p className="mt-2 text-sm text-red-400">{downloadError}</p>}
    </div>
  )
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="card p-6">
      <h2 className="mb-4 text-sm font-semibold uppercase tracking-wider text-zinc-400">{title}</h2>
      {children}
    </section>
  )
}

function Toggle({
  label,
  checked,
  onChange,
}: {
  label: string
  checked: boolean
  onChange: (v: boolean) => void
}) {
  return (
    <label className="flex cursor-pointer items-center justify-between">
      <span className="text-sm text-zinc-300">{label}</span>
      <button
        role="switch"
        aria-checked={checked}
        onClick={() => onChange(!checked)}
        className={`relative h-6 w-10 rounded-full transition-colors ${
          checked ? 'bg-accent' : 'bg-surface-overlay border border-line'
        }`}
      >
        <span
          className={`absolute top-0.5 h-5 w-5 rounded-full bg-white transition-transform ${
            checked ? 'translate-x-[18px]' : 'translate-x-0.5'
          }`}
        />
      </button>
    </label>
  )
}
