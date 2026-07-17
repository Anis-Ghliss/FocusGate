import { useMemo } from 'react'
import { useNow, useStats } from '@/hooks/useChromeData'
import { lastDays, summarize } from '@/core/stats'
import { formatDuration } from '@/core/time'

export function Dashboard() {
  const { value: stats } = useStats()
  const now = useNow(60_000)
  const summary = useMemo(() => summarize(stats, now), [stats, now])
  const days = useMemo(() => lastDays(stats, 14, now), [stats, now])

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <Card label="Blocked attempts" value={String(summary.blockedAttempts)} />
        <Card label="Challenges solved" value={String(summary.challengesSolved)} />
        <Card label="Time saved (est.)" value={formatDuration(summary.timeSavedMs)} />
        <Card label="Cooldown hours" value={summary.cooldownHours.toFixed(1)} />
        <Card
          label="Avg solve time"
          value={summary.avgSolveTimeMs > 0 ? formatDuration(summary.avgSolveTimeMs) : '—'}
        />
        <Card label="Emergency unlocks" value={String(summary.emergenciesUsed)} />
        <Card label="Current streak" value={`${summary.currentStreak}d`} accent />
        <Card label="Longest streak" value={`${summary.longestStreak}d`} />
      </div>

      <BarChart
        title="Blocked attempts — last 14 days"
        data={days.map((d) => ({ label: d.date.slice(5), value: d.blocked }))}
      />
      <BarChart
        title="Unlocks earned (challenges + cooldowns) — last 14 days"
        data={days.map((d) => ({ label: d.date.slice(5), value: d.solved + (d.cooldownMs > 0 ? 1 : 0) }))}
      />
    </div>
  )
}

function Card({ label, value, accent }: { label: string; value: string; accent?: boolean }) {
  return (
    <div className="card p-4">
      <p className={`text-2xl font-semibold tabular-nums ${accent ? 'text-accent' : 'text-zinc-50'}`}>
        {value}
      </p>
      <p className="mt-1 text-xs text-zinc-500">{label}</p>
    </div>
  )
}

/** Dependency-free SVG bar chart, sized for a settings page. */
function BarChart({ title, data }: { title: string; data: { label: string; value: number }[] }) {
  const max = Math.max(1, ...data.map((d) => d.value))
  const W = 640
  const H = 120
  const gap = 6
  const bw = (W - gap * (data.length - 1)) / data.length

  return (
    <div className="card p-5">
      <p className="mb-4 text-sm font-medium text-zinc-300">{title}</p>
      <svg viewBox={`0 0 ${W} ${H + 18}`} className="w-full">
        {data.map((d, i) => {
          const h = Math.max(d.value > 0 ? 3 : 1, (d.value / max) * H)
          const x = i * (bw + gap)
          return (
            <g key={d.label}>
              <rect
                x={x}
                y={H - h}
                width={bw}
                height={h}
                rx={3}
                className={d.value > 0 ? 'fill-accent/80' : 'fill-zinc-800'}
              >
                <title>{`${d.label}: ${d.value}`}</title>
              </rect>
              {i % 2 === 0 && (
                <text
                  x={x + bw / 2}
                  y={H + 14}
                  textAnchor="middle"
                  className="fill-zinc-600 text-[10px]"
                >
                  {d.label}
                </text>
              )}
            </g>
          )
        })}
      </svg>
    </div>
  )
}
