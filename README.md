<img src="assets/wordmark.svg" alt="FocusGate" width="360" />

A Chrome extension (Manifest V3) that adds **productive friction** before distracting websites.
When you try to open YouTube, Reddit, X, etc., you never reach the site directly — you land on a
gate where you must either **solve a coding challenge** or **wait out a cooldown**. Only then is
the site unlocked, and only for a configurable window.

## Features

- **Website blocking** with wildcard patterns (`*.youtube.com`, `reddit.com`, custom domains).
  Blocking happens in the service worker on `webNavigation.onBeforeNavigate`, so the site never
  renders; SPA route changes and committed navigations are re-checked as backstops.
- **Challenges (pluggable)**
  - *LeetCode*: a random problem from a curated offline catalog filtered by difficulty
    (easy/medium/hard) and category (arrays, DP, graphs, trees, strings, random). Opens on
    leetcode.com. **Verification is real**: the default `SubmissionVerifier` queries LeetCode's
    GraphQL API (using the browser's leetcode.com session — sign-in required) and only accepts
    if the account has an *Accepted* submission for the exact assigned problem slug timestamped
    after the challenge started. It fails closed on sign-out, mismatch, or network errors.
    Strategies are abstracted behind a `LeetCodeVerifier` interface (a `ManualVerifier` exists
    for offline development only).
  - *Study session*: name any subject ("System design", "Rust ownership", …) — saved quick-picks
    in Settings or typed ad-hoc at the gate. Gemini generates a diverse 4-question set: multiple
    choice with teaching explanations, at least one realistic scenario, and open-ended questions
    **evaluated by the AI** against key points, with a score, feedback, what you missed, and a
    model answer. Learning-first: average ≥60 earns the full unlock, evaluation outages fail open,
    and a per-subject history steers the generator away from repeating questions across sessions.
    Requires a Gemini API key; the card is disabled with a hint without one.
  - *Quiz*: 5 questions, 4+ correct to pass. Trivia and vocabulary questions are
    **AI-generated when a Gemini API key is set** (Settings → AI question generation) so there's
    nothing to memorize, with the static built-in banks as the always-works fallback — all behind
    a pluggable `QuestionSource` chain. The model id is discovered from the key's ListModels
    (free-tier-friendly flash-lite preferred, self-heals if Google retires an id). Batches are
    pre-generated and cached (`fg:quizCache`) so the gate page never waits on a model and API
    quota is conserved; generation is deadline-bounded so a slow model can't stall the gate.
    Math stays procedurally generated (verifiable by construction) and custom JSON banks are
    user-authored — neither touches AI. Model output is validated and choices are re-shuffled
    locally to remove positional bias. A quiz earns a shorter unlock than a real problem.
- **Cooldown mode**: configurable 15 min – 2 h (+ custom). The countdown is a persisted absolute
  timestamp, so it survives refreshes, new tabs, extension reloads, browser restarts and reboots.
  Re-choosing "wait" never restarts a running cooldown.
- **Unlock sessions**: 15 min / 30 min / 1 h / until-browser-close. Expiry re-blocks *already
  open* tabs of that site via `chrome.alarms`. Until-close unlocks are purged on browser startup.
- **Emergency unlocks**: an earned, scarce currency rather than a daily allowance. You start with
  one token; spending it at the gate uses it up permanently, and you bank another for every 3-day
  productive streak (solving a challenge or completing a cooldown), capped at 3. Loss aversion
  then discourages casual use. Can be disabled. (Earning/spending logic is pure in
  `core/sessions.ts` and unit-tested; tokens are awarded in the background worker right after a
  solve or cooldown is recorded.)
- **Statistics dashboard**: blocked attempts, challenges solved, average solve time, cooldown
  hours, estimated time saved, emergency unlocks, current/longest streak, 14-day charts.
- **Settings**: everything above, plus dark/light mode, notifications, JSON import/export.
- **Anti-cheat**: no security state lives in memory — every navigation decision reads fresh
  from `chrome.storage.local`; refresh/new-tab/multi-window/restart all funnel through the same
  persisted state. (Incognito is covered when the user enables the extension in incognito.)

## Getting started

```sh
npm install
npm run build          # outputs the loadable extension to dist/
```

Then open `chrome://extensions`, enable *Developer mode*, click *Load unpacked* and select the
`dist/` folder.

```sh
npm test               # unit tests (vitest) — pure core logic, no Chrome mocks needed
npm run e2e            # end-to-end (playwright): loads dist/ into Chromium, real block flow
npm run lint           # eslint
```

`npm run e2e` requires a build first and `npx playwright install chromium` once.

## Architecture

```
src/
  background/   MV3 service worker: navigation guard, message router, alarms, notifications
  core/         Pure business logic (no React, no chrome.*): matcher, sessions, stats, time
  storage/      Typed chrome.storage.local wrapper with defaults + queued read-modify-write
  providers/    Challenge plugins (leetcode/, quiz/) + registry
  challenge/    Gate page React app (choice → challenge/cooldown → unlock), zustand flow state
  popup/        Toolbar popup: current-site status + today's stats
  options/      Dashboard + Settings (react-router)
  hooks/        Live chrome.storage views, ticking clock, theme
  lib/          Typed runtime messaging helpers
  types/        Shared domain types
```

Key decisions:

- **All state transitions happen in the service worker.** Pages send typed messages
  (`cooldown:start`, `challenge:solved`, …); the worker validates against persisted state (e.g. a
  cooldown "finish" is only granted if `endsAt` really passed) and writes results. Pages can lie
  about their own clocks; the worker doesn't care.
- **Core logic is pure.** `core/` functions take `now` and state as arguments and return new
  state, which makes the tricky parts (streaks, cooldown refresh-resistance, session expiry)
  trivially unit-testable without Chrome mocks.
- **Providers are plugins.** `ChallengeProvider { start, verify, estimateTime, reward }` is the
  entire contract; the registry maps IDs to implementations, and new providers (Codeforces,
  chess puzzles, Anki…) appear on the gate automatically once registered.
- **Absolute timestamps, never durations.** Cooldowns/unlocks store `endsAt`/`expiresAt`;
  restarts change nothing. `chrome.alarms` are conveniences (notifications, tab re-blocking) and
  are re-seeded from storage on startup — they are not the source of truth.

## Notes & known trade-offs

- "Time saved" is an estimate: 20 min per blocked attempt that didn't end in an unlock, plus
  completed cooldown time. The dashboard labels it as such.
- LeetCode verification checks *recent* accepted submissions (last 20). Known loophole: someone
  who already solved the assigned problem long ago could resubmit their old accepted code — the
  timestamp check can't distinguish that from a fresh solve. Closing it would require comparing
  against the account's pre-challenge accepted set, a natural next step for the verifier seam.
- A challenge session lives in the page; refreshing the gate mid-challenge picks a fresh problem
  (nothing is granted by refreshing, so this is friction-neutral).

## Roadmap

Codeforces/HackerRank/AoC providers · daily challenges · chess/sudoku · Anki · AI-generated
quizzes · team accountability · cloud sync · Firefox/Edge/Safari ports.
