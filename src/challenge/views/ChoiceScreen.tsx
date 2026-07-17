import type { Settings } from '@/types'
import type { ChallengeProvider } from '@/providers/types'
import { allProviders } from '@/providers/registry'
import { formatDuration } from '@/core/time'

interface Props {
  siteName: string
  settings: Settings
  emergencyLeft: number
  error: string | null
  onChallenge: (provider: ChallengeProvider) => void
  onWait: () => void
  onEmergency: () => void
}

export function ChoiceScreen({
  siteName,
  settings,
  emergencyLeft,
  error,
  onChallenge,
  onWait,
  onEmergency,
}: Props) {
  const providers = allProviders()

  return (
    <div>
      <p className="mb-2 text-sm font-medium uppercase tracking-widest text-accent">FocusGate</p>
      <h1 className="text-4xl font-semibold tracking-tight text-zinc-50">Stop.</h1>
      <p className="mt-3 text-lg text-zinc-400">
        You&rsquo;re about to open <span className="font-medium text-zinc-200">{siteName}</span>.
        Earn it first.
      </p>

      <div className="mt-8 space-y-3">
        {providers.map((provider) => (
          <button
            key={provider.id}
            onClick={() => onChallenge(provider)}
            className="card group flex w-full items-center justify-between p-5 text-left transition-colors hover:border-accent/60"
          >
            <div>
              <p className="font-medium text-zinc-100">
                <span className="mr-2 text-accent">●</span>
                {provider.name}
              </p>
              <p className="mt-1 text-sm text-zinc-500">{provider.description}</p>
            </div>
            <span className="shrink-0 rounded-full border border-line px-3 py-1 text-xs text-zinc-400 group-hover:border-accent/40 group-hover:text-accent">
              ~{provider.estimateTime(settings.challenge)} min
            </span>
          </button>
        ))}

        <button
          onClick={onWait}
          className="card group flex w-full items-center justify-between p-5 text-left transition-colors hover:border-zinc-500"
        >
          <div>
            <p className="font-medium text-zinc-100">
              <span className="mr-2 text-zinc-500">◔</span>
              I&rsquo;ll wait
            </p>
            <p className="mt-1 text-sm text-zinc-500">
              Start a {formatDuration(settings.cooldownMinutes * 60_000)} cooldown. It keeps
              counting even if you close the browser.
            </p>
          </div>
        </button>
      </div>

      {emergencyLeft > 0 && (
        <button
          onClick={onEmergency}
          className="mt-6 w-full text-center text-xs text-zinc-600 underline-offset-4 transition-colors hover:text-zinc-400 hover:underline"
        >
          Emergency unlock ({emergencyLeft} left today)
        </button>
      )}
      {error && <p className="mt-4 text-center text-sm text-red-400">{error}</p>}
    </div>
  )
}
