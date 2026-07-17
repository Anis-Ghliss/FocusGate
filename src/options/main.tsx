import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { HashRouter, NavLink, Navigate, Route, Routes } from 'react-router-dom'
import { Dashboard } from './pages/Dashboard'
import { SettingsPage } from './pages/Settings'
import { useSettings, useTheme } from '@/hooks/useChromeData'
import { installErrorReporter } from '@/lib/errorReporter'
import '@/styles/global.css'

installErrorReporter('options')

function Shell() {
  const { value: settings } = useSettings()
  useTheme(settings.theme)

  const tab = ({ isActive }: { isActive: boolean }) =>
    `rounded-lg px-3 py-1.5 text-sm font-medium transition-colors ${
      isActive ? 'bg-surface-overlay text-zinc-50' : 'text-zinc-500 hover:text-zinc-300'
    }`

  return (
    <div className="mx-auto max-w-3xl px-6 py-10">
      <header className="mb-8 flex items-center justify-between">
        <p className="text-lg font-semibold tracking-tight text-zinc-50">
          <span className="mr-2 text-accent">●</span>FocusGate
        </p>
        <nav className="flex gap-1">
          <NavLink to="/dashboard" className={tab}>
            Dashboard
          </NavLink>
          <NavLink to="/settings" className={tab}>
            Settings
          </NavLink>
        </nav>
      </header>
      <Routes>
        <Route path="/dashboard" element={<Dashboard />} />
        <Route path="/settings" element={<SettingsPage />} />
        <Route path="*" element={<Navigate to="/dashboard" replace />} />
      </Routes>
    </div>
  )
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <HashRouter>
      <Shell />
    </HashRouter>
  </StrictMode>,
)
