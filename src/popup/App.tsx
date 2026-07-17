import { useEffect, useState } from 'react'
import type { StatusResponse } from '@/types'
import { queryStatus } from '@/lib/messages'
import { useAppState, useNow, useSettings, useStats, useTheme } from '@/hooks/useChromeData'
import { summarize } from '@/core/stats'
import { emergencyBalance, EMERGENCY_CAP, isoDate } from '@/core/sessions'
import { formatCountdown, formatDuration } from '@/core/time'

export default function App() {
  const { value: settings } = useSettings()
  const { value: stats } = useStats()
  const { value: appState } = useAppState()
  const now = useNow()
  const [status, setStatus] = useState<StatusResponse | null>(null)
  const [tabHost, setTabHost] = useState<string>('')
  useTheme(settings.theme)

  useEffect(() => {
    void chrome.tabs.query({ active: true, currentWindow: true }).then(async ([tab]) => {
      if (!tab?.url) return
      try {
        setTabHost(new URL(tab.url).hostname.replace(/^www\./, ''))
      } catch {
        /* chrome:// etc */
      }
      setStatus(await queryStatus(tab.url))
    })
  }, [])

  const today = stats.days[isoDate(now)]
  const summary = summarize(stats, now)

  return (
    <div className="p-4">
      <div className="mb-4 flex items-center justify-between">
        <p className="text-sm font-semibold tracking-tight text-zinc-50">
          <span className="mr-1.5 text-accent">●</span>FocusGate
        </p>
        <button
          className="btn-ghost px-2 py-1 text-xs"
          onClick={() => chrome.runtime.openOptionsPage()}
        >
          Dashboard ↗
        </button>
      </div>

      {status?.blockedPattern ? (
        <div className="card mb-4 p-3 text-sm">
          {status.unlock ? (
            <p className="text-zinc-300">
              <span className="text-accent">Unlocked</span> · {tabHost}
              {status.unlock.expiresAt && (
                <span className="float-right font-mono tabular-nums text-zinc-500">
                  {formatCountdown(status.unlock.expiresAt - now)}
                </span>
              )}
            </p>
          ) : status.cooldown && status.cooldown.endsAt > now ? (
            <p className="text-zinc-300">
              <span className="text-amber-400">Cooling down</span> · {tabHost}
              <span className="float-right font-mono tabular-nums text-zinc-500">
                {formatCountdown(status.cooldown.endsAt - now)}
              </span>
            </p>
          ) : (
            <p className="text-zinc-300">
              <span className="text-red-400">Blocked</span> · {tabHost}
            </p>
          )}
        </div>
      ) : (
        tabHost && (
          <div className="card mb-4 p-3 text-sm text-zinc-500">{tabHost} isn&rsquo;t blocked.</div>
        )
      )}

      <div className="grid grid-cols-2 gap-2">
        <Stat label="Blocked today" value={String(today?.blocked ?? 0)} />
        <Stat label="Solved today" value={String(today?.solved ?? 0)} />
        <Stat label="Time saved" value={formatDuration(summary.timeSavedMs)} />
        <Stat label="Streak" value={`${summary.currentStreak}d`} />
      </div>

      {settings.emergency.enabled && (
        <div className="card mt-2 flex items-center justify-between p-3 text-sm">
          <span className="text-zinc-400">Emergency unlocks</span>
          <span className="tabular-nums text-accent">
            {'★'.repeat(emergencyBalance(appState))}
            <span className="text-zinc-700">
              {'★'.repeat(Math.max(0, EMERGENCY_CAP - emergencyBalance(appState)))}
            </span>
          </span>
        </div>
      )}
    </div>
  )
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="card p-3">
      <p className="text-lg font-semibold tabular-nums text-zinc-50">{value}</p>
      <p className="mt-0.5 text-xs text-zinc-500">{label}</p>
    </div>
  )
}
