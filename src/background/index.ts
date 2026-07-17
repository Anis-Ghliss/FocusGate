import type { Cooldown, Message, StatusResponse } from '@/types'
import { matchBlocked } from '@/core/matcher'
import {
  activeUnlock,
  awardEmergencyForStreak,
  canUseEmergency,
  clearUnlock,
  dropSessionUnlocks,
  emergencyBalance,
  finishedCooldown,
  grantUnlock,
  pruneState,
  spendEmergency,
  startCooldown,
} from '@/core/sessions'
import {
  currentStreak,
  recordBlocked,
  recordCooldownCompleted,
  recordEmergency,
  recordSolved,
  summarize,
} from '@/core/stats'
import { getSettings, getState, getStats, updateState, updateStats } from '@/storage'

const ALARM_COOLDOWN = 'cooldown:'
const ALARM_UNLOCK = 'unlock:'

function challengeUrl(pattern: string, targetUrl: string): string {
  const params = new URLSearchParams({ pattern, target: targetUrl })
  return chrome.runtime.getURL(`challenge.html?${params}`)
}

// ---------------------------------------------------------------------------
// Navigation guard. Runs on every top-frame navigation, before the request is
// sent, and again on commit/history updates as an anti-cheat backstop. State
// is always read fresh from storage, never from memory.
// ---------------------------------------------------------------------------

async function guard(tabId: number, url: string): Promise<void> {
  if (!/^https?:/.test(url)) return
  const settings = await getSettings()
  const pattern = matchBlocked(url, settings.blockedPatterns)
  if (!pattern) return

  const now = Date.now()
  const state = pruneState(await getState(), now)

  if (activeUnlock(state, pattern, now)) return

  // A finished cooldown that hasn't been claimed yet still requires the user
  // to press Continue on the challenge page, so the redirect stands.
  await updateStats((s) => recordBlocked(s, now))
  try {
    await chrome.tabs.update(tabId, { url: challengeUrl(pattern, url) })
  } catch {
    // Tab may be gone; nothing to do.
  }
}

chrome.webNavigation.onBeforeNavigate.addListener((details) => {
  if (details.frameId !== 0) return
  void guard(details.tabId, details.url)
})

// Backstops: SPA route changes and anything that slipped past onBeforeNavigate.
chrome.webNavigation.onHistoryStateUpdated.addListener((details) => {
  if (details.frameId !== 0) return
  void guardWithoutStats(details.tabId, details.url)
})
chrome.webNavigation.onCommitted.addListener((details) => {
  if (details.frameId !== 0) return
  void guardWithoutStats(details.tabId, details.url)
})

/** Same check as guard() but doesn't double-count the blocked attempt. */
async function guardWithoutStats(tabId: number, url: string): Promise<void> {
  if (!/^https?:/.test(url)) return
  const settings = await getSettings()
  const pattern = matchBlocked(url, settings.blockedPatterns)
  if (!pattern) return
  const now = Date.now()
  const state = await getState()
  if (activeUnlock(state, pattern, now)) return
  try {
    await chrome.tabs.update(tabId, { url: challengeUrl(pattern, url) })
  } catch {
    /* tab gone */
  }
}

// ---------------------------------------------------------------------------
// Message router: the challenge page and popup talk to the worker so that all
// state transitions happen in exactly one place.
// ---------------------------------------------------------------------------

chrome.runtime.onMessage.addListener((message: Message, _sender, sendResponse) => {
  handleMessage(message)
    .then(sendResponse)
    .catch((err) => sendResponse({ error: String(err) }))
  return true // async response
})

async function handleMessage(message: Message): Promise<unknown> {
  const now = Date.now()
  switch (message.type) {
    case 'status:query': {
      const settings = await getSettings()
      const state = pruneState(await getState(), now)
      const pattern = matchBlocked(message.url, settings.blockedPatterns)
      const res: StatusResponse = {
        blockedPattern: pattern,
        unlock: pattern ? activeUnlock(state, pattern, now) : null,
        cooldown: pattern ? (state.cooldowns[pattern] ?? null) : null,
      }
      return res
    }

    case 'cooldown:start': {
      const settings = await getSettings()
      const state = await updateState((s) =>
        startCooldown(s, message.pattern, message.targetUrl, settings.cooldownMinutes, now),
      )
      const cd = state.cooldowns[message.pattern]
      if (cd) {
        chrome.alarms.create(ALARM_COOLDOWN + message.pattern, { when: cd.endsAt })
      }
      return { cooldown: cd ?? null }
    }

    case 'cooldown:finish': {
      // User pressed Continue after the timer hit zero.
      const state = await getState()
      const cd = finishedCooldown(state, message.pattern, now)
      if (!cd) return { granted: false }
      await completeCooldown(cd, now)
      return { granted: true }
    }

    case 'challenge:solved': {
      const settings = await getSettings()
      const minutes = message.rewardMinutes ?? settings.unlockMinutes
      await updateState((s) => grantUnlock(s, message.pattern, 'challenge', minutes, now))
      // A cooldown may have been running when the user switched to a
      // challenge; its completion alarm is now stale.
      await chrome.alarms.clear(ALARM_COOLDOWN + message.pattern)
      await updateStats((s) => recordSolved(s, message.solveTimeMs, now))
      await awardStreakTokens(now)
      await scheduleUnlockExpiry(message.pattern)
      return { granted: true }
    }

    case 'emergency:use': {
      const settings = await getSettings()
      if (!settings.emergency.enabled) return { granted: false, reason: 'disabled' }
      const state = await getState()
      if (!canUseEmergency(state, settings.emergency.enabled)) {
        return { granted: false, reason: 'exhausted' }
      }
      await updateState((s) =>
        grantUnlock(spendEmergency(s), message.pattern, 'emergency', settings.unlockMinutes, now),
      )
      await chrome.alarms.clear(ALARM_COOLDOWN + message.pattern)
      await updateStats((s) => recordEmergency(s, now))
      await scheduleUnlockExpiry(message.pattern)
      return { granted: true }
    }
  }
}

/**
 * Awards emergency tokens for any streak milestone reached by today's
 * productive activity. Called after a solve or a completed cooldown is
 * recorded, so the streak reflects today.
 */
async function awardStreakTokens(now: number): Promise<void> {
  const streak = currentStreak(await getStats(), now)
  let earned = 0
  await updateState((s) => {
    const before = emergencyBalance(s)
    const next = awardEmergencyForStreak(s, streak)
    earned = emergencyBalance(next) - before
    return next
  })
  if (earned > 0) {
    const settings = await getSettings()
    if (settings.notifications) {
      notify(
        'Emergency unlock earned',
        `${streak}-day streak! You've banked an emergency unlock for a rainy day.`,
      )
    }
  }
}

async function completeCooldown(cd: Cooldown, now: number): Promise<void> {
  const settings = await getSettings()
  await updateState((s) => grantUnlock(s, cd.pattern, 'cooldown', settings.unlockMinutes, now))
  await updateStats((s) => recordCooldownCompleted(s, cd.endsAt - cd.startedAt, now))
  await awardStreakTokens(now)
  await scheduleUnlockExpiry(cd.pattern)
}

async function scheduleUnlockExpiry(pattern: string): Promise<void> {
  const state = await getState()
  const unlock = state.unlocks[pattern]
  if (unlock?.expiresAt) {
    chrome.alarms.create(ALARM_UNLOCK + pattern, { when: unlock.expiresAt })
  }
}

// ---------------------------------------------------------------------------
// Alarms: cooldown completion notifications and unlock expiry re-blocking.
// ---------------------------------------------------------------------------

chrome.alarms.onAlarm.addListener((alarm) => {
  void handleAlarm(alarm.name)
})

async function handleAlarm(name: string): Promise<void> {
  if (name.startsWith(ALARM_COOLDOWN)) {
    const pattern = name.slice(ALARM_COOLDOWN.length)
    // The cooldown may have been superseded by a solved challenge or an
    // emergency unlock; only announce it if the record still exists.
    const state = await getState()
    if (!state.cooldowns[pattern]) return
    const settings = await getSettings()
    if (settings.notifications) {
      notify(
        'Cooldown finished',
        `Your wait for ${pattern.replace('*.', '')} is over. Open the tab to continue.`,
      )
    }
    return
  }

  if (name.startsWith(ALARM_UNLOCK)) {
    const pattern = name.slice(ALARM_UNLOCK.length)
    const now = Date.now()
    const state = await getState()
    const unlock = state.unlocks[pattern]
    if (!unlock || unlock.expiresAt === null || unlock.expiresAt > now) return
    await updateState((s) => clearUnlock(s, pattern))
    await reblockOpenTabs(pattern)
  }
}

/** When an unlock expires, any open tab on that site is sent back to the gate. */
async function reblockOpenTabs(pattern: string): Promise<void> {
  const settings = await getSettings()
  const tabs = await chrome.tabs.query({})
  for (const tab of tabs) {
    if (tab.id === undefined || !tab.url) continue
    if (matchBlocked(tab.url, settings.blockedPatterns) === pattern) {
      try {
        await chrome.tabs.update(tab.id, { url: challengeUrl(pattern, tab.url) })
      } catch {
        /* tab gone */
      }
    }
  }
}

function notify(title: string, message: string): void {
  chrome.notifications.create({
    type: 'basic',
    iconUrl: chrome.runtime.getURL('icons/icon128.png'),
    title,
    message,
  })
}

// ---------------------------------------------------------------------------
// Lifecycle. On browser startup, until-close unlocks are dropped and alarms
// (which do survive restarts, but not always reliably) are re-seeded from
// persisted state so countdowns keep working after a reboot.
// ---------------------------------------------------------------------------

chrome.runtime.onStartup.addListener(() => {
  void (async () => {
    await updateState((s) => dropSessionUnlocks(pruneState(s, Date.now())))
    await reseedAlarms()
  })()
})

chrome.runtime.onInstalled.addListener(() => {
  void reseedAlarms()
})

async function reseedAlarms(): Promise<void> {
  const now = Date.now()
  const state = await getState()
  for (const cd of Object.values(state.cooldowns)) {
    if (cd.endsAt > now) chrome.alarms.create(ALARM_COOLDOWN + cd.pattern, { when: cd.endsAt })
  }
  for (const unlock of Object.values(state.unlocks)) {
    if (unlock.expiresAt && unlock.expiresAt > now) {
      chrome.alarms.create(ALARM_UNLOCK + unlock.pattern, { when: unlock.expiresAt })
    }
  }
}

// Daily encouragement notification (fires at most once per day of use).
chrome.alarms.create('daily-summary', { periodInMinutes: 60 * 24 })
chrome.alarms.onAlarm.addListener((alarm) => {
  if (alarm.name !== 'daily-summary') return
  void (async () => {
    const settings = await getSettings()
    if (!settings.notifications) return
    const summary = summarize(await getStats(), Date.now())
    if (summary.blockedAttempts > 0) {
      notify(
        'FocusGate',
        `You've avoided ${summary.blockedAttempts} distractions so far. Streak: ${summary.currentStreak} day(s).`,
      )
    }
  })()
})

// Expose cooldown completion to the challenge page: when it reports the timer
// done via 'cooldown:finish', completeCooldown grants the unlock. Nothing is
// granted from the page's own clock alone; the worker re-checks endsAt.
