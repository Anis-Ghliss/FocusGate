import { useEffect, useRef, useState } from 'react'
import type { Category, Difficulty, Settings } from '@/types'
import { useAppState, useNow, useSettings, useStats } from '@/hooks/useChromeData'
import { setSettings } from '@/storage'
import { normalizePattern } from '@/core/matcher'
import {
  emergencyBalance,
  emergencyDaysToNext,
  EMERGENCY_CAP,
  EMERGENCY_STREAK_STEP,
} from '@/core/sessions'
import { currentStreak } from '@/core/stats'
import { diagnoseChain, sourceChain } from '@/providers/quiz/sources'
import type { SourceDiagnostic } from '@/providers/quiz/sources'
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
            <span key={p} className="chip">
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
              className="select"
              value={settings.challenge.providerId}
              onChange={(e) =>
                save({ challenge: { ...settings.challenge, providerId: e.target.value } })
              }
            >
              <option value="leetcode">LeetCode problem</option>
              <option value="study">Study session</option>
            </select>
          </div>
          <div>
            <span className="label">Difficulty</span>
            <select
              className="select"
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
        <div className="mt-4">
          <span className="label">Study subjects (quick picks for AI study sessions)</span>
          <SubjectsEditor
            subjects={settings.quiz.subjects}
            onChange={(subjects) => save({ quiz: { ...settings.quiz, subjects } })}
          />
        </div>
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
                  className={active ? 'pill-toggle pill-toggle-on' : 'pill-toggle'}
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
              className="select"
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
              className="select"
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
          Study sessions use Gemini to generate fresh questions on your subject — scenarios,
          multiple choice, open-ended — and to grade your written answers with feedback. Questions
          never repeat across sessions, so there&rsquo;s nothing to memorize. A free-tier key works:
          the cheapest flash-lite model is selected automatically.
        </p>
        <div className="mt-4">
          <span className="label">Gemini API key (stored locally)</span>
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

      <Section title="Emergency unlocks">
        <Toggle
          label="Allow emergency unlocks"
          checked={settings.emergency.enabled}
          onChange={(enabled) => save({ emergency: { ...settings.emergency, enabled } })}
        />
        <p className="mt-3 text-sm text-zinc-500">
          Emergencies are earned, not free: you start with one, spending it uses it up, and you
          bank another every {EMERGENCY_STREAK_STEP}-day productive streak (a day counts when you
          solve a challenge or complete a cooldown). Up to {EMERGENCY_CAP} can be saved.
        </p>
        {settings.emergency.enabled && <EmergencyStatus />}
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

function EmergencyStatus() {
  const { value: appState } = useAppState()
  const { value: stats } = useStats()
  const now = useNow(60_000)
  const tokens = emergencyBalance(appState)
  const atCap = tokens >= EMERGENCY_CAP
  const daysToNext = emergencyDaysToNext(currentStreak(stats, now))

  return (
    <div className="mt-4 flex items-center gap-3">
      <div className="flex gap-1.5" aria-label={`${tokens} emergency unlocks saved`}>
        {Array.from({ length: EMERGENCY_CAP }, (_, i) => (
          <span
            key={i}
            className={`h-6 w-6 rounded-full border ${
              i < tokens ? 'border-accent bg-accent/20 text-accent' : 'border-line text-transparent'
            } flex items-center justify-center text-xs`}
          >
            ★
          </span>
        ))}
      </div>
      <p className="text-sm text-zinc-500">
        {tokens} saved
        {atCap
          ? ' — vault full'
          : ` · ${daysToNext} more streak day${daysToNext === 1 ? '' : 's'} to earn the next`}
      </p>
    </div>
  )
}

function SubjectsEditor({
  subjects,
  onChange,
}: {
  subjects: string[]
  onChange: (subjects: string[]) => void
}) {
  const [draft, setDraft] = useState('')
  const add = () => {
    const subject = draft.trim()
    setDraft('')
    if (subject && !subjects.some((s) => s.toLowerCase() === subject.toLowerCase())) {
      onChange([...subjects, subject])
    }
  }
  return (
    <div>
      <div className="flex flex-wrap gap-2">
        {subjects.map((s) => (
          <span key={s} className="chip">
            {s}
            <button
              aria-label={`Remove ${s}`}
              className="text-zinc-600 hover:text-red-400"
              onClick={() => onChange(subjects.filter((x) => x !== s))}
            >
              ×
            </button>
          </span>
        ))}
      </div>
      <div className="mt-2 flex gap-2">
        <input
          className="input"
          placeholder="e.g. System design, Rust ownership, French verbs…"
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => e.key === 'Enter' && add()}
        />
        <button className="btn-secondary shrink-0" onClick={add}>
          Add
        </button>
      </div>
    </div>
  )
}

const SOURCE_NAMES: Record<string, string> = { gemini: 'Gemini API' }

function AITester({ settings }: { settings: Settings }) {
  const [running, setRunning] = useState(false)
  const [testing, setTesting] = useState<string | null>(null)
  const [results, setResults] = useState<SourceDiagnostic[] | null>(null)

  const run = async () => {
    setRunning(true)
    setResults(null)
    try {
      await diagnoseChain(
        { topic: 'trivia', difficulty: settings.challenge.difficulty, count: 5 },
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
          Testing {names[testing] ?? testing}…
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
        className={`switch ${checked ? 'switch-on' : 'switch-off'}`}
      >
        <span
          className={`h-[18px] w-[18px] shrink-0 rounded-full bg-white shadow transition-transform ${
            checked ? 'translate-x-4' : 'translate-x-0'
          }`}
        />
      </button>
    </label>
  )
}
