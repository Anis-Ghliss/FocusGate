import type { Cooldown } from '@/types'
import { formatCountdown } from '@/core/time'

interface Props {
  cooldown: Cooldown
  now: number
  siteName: string
  unlockLabel: string
  onDone: () => void
  onSolveInstead: () => void
}

export function CooldownScreen({ cooldown, now, siteName, unlockLabel, onDone, onSolveInstead }: Props) {
  const remaining = cooldown.endsAt - now
  const total = cooldown.endsAt - cooldown.startedAt
  const progress = Math.min(1, Math.max(0, 1 - remaining / total))
  const done = remaining <= 0

  return (
    <div className="text-center">
      <p className="mb-2 text-sm font-medium uppercase tracking-widest text-accent">FocusGate</p>
      <h1 className="text-2xl font-semibold text-zinc-50">
        {done ? 'Cooldown complete' : `Waiting for ${siteName}`}
      </h1>

      <p className="mt-10 font-mono text-7xl font-light tabular-nums tracking-tight text-zinc-50">
        {formatCountdown(remaining)}
      </p>

      <div className="mx-auto mt-10 h-1 w-full max-w-sm overflow-hidden rounded-full bg-surface-overlay">
        <div
          className="h-full rounded-full bg-accent transition-[width] duration-1000 ease-linear"
          style={{ width: `${progress * 100}%` }}
        />
      </div>

      {done ? (
        <button className="btn-primary mt-10" onClick={onDone}>
          Continue to {siteName} (unlocked {unlockLabel})
        </button>
      ) : (
        <>
          <p className="mt-10 text-sm text-zinc-500">
            The timer keeps running if you close this tab, restart the browser, or reboot.
            Refreshing won&rsquo;t reset it.
          </p>
          <button className="btn-secondary mt-6" onClick={onSolveInstead}>
            Changed my mind — solve a challenge instead
          </button>
          <p className="mt-2 text-xs text-zinc-600">
            Solving unlocks immediately. If you don&rsquo;t finish, the countdown just keeps going.
          </p>
        </>
      )}
    </div>
  )
}
