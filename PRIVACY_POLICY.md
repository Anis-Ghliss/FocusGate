# FocusGate — Privacy Policy

**Effective date:** [FILL IN, e.g. 2026-07-18]
**Contact:** [YOUR EMAIL]

FocusGate is a Chrome extension that adds intentional friction before distracting
websites. This policy explains exactly what data it handles. The short version:
**everything stays on your device except two requests you explicitly opt into, and
both go directly from your browser to services you already use — never to us.**

We (the developer) operate no servers, run no analytics, and have no accounts. We
receive **none** of your data.

## What FocusGate stores on your device

Saved locally via the browser's storage (`chrome.storage.local`) and never
transmitted anywhere:

- Your settings: blocked sites, difficulty, challenge preferences, cooldown and
  unlock durations, theme, notification preference.
- Your Google Gemini API key, if you choose to enter one (used only as described
  below).
- Session state: active cooldown timers, current unlock sessions, and your
  emergency-unlock token balance.
- Usage statistics: blocked attempts, challenges solved, solve times, cooldown
  hours, and streaks — used to draw your own dashboard.
- Recently generated study-question prompts, so study sessions don't repeat.

You can erase all of it at any time by removing the extension, or via the
browser's site-data/extension-storage controls.

## URLs of sites you visit

To decide whether a site is blocked, FocusGate checks the address of pages you
navigate to against your block list. **This check happens entirely on your device.**
Your browsing history and the URLs you visit are **never collected, logged, or
transmitted.**

## Data sent off your device (only when you opt in)

FocusGate makes exactly two kinds of outbound request, both optional and both to
services you already use with your own credentials:

1. **Google Gemini API — AI study sessions.**
   If, and only if, you enter your own Gemini API key and start a study session,
   FocusGate sends the study subject, the generated questions, and the answers you
   type to Google's Gemini API to generate questions and grade your answers.
   Because the request uses **your own API key**, it goes directly from your browser
   to Google under **your own agreement with Google**. FocusGate adds no
   intermediary and keeps no copy. Google's handling is governed by Google's
   privacy terms.

2. **LeetCode — solution verification.**
   If you choose a LeetCode challenge and press "Verify," FocusGate queries
   LeetCode's public GraphQL API to confirm you have an accepted submission for the
   assigned problem. The request uses the LeetCode session already signed in to your
   browser; FocusGate does not read, store, or transmit your LeetCode credentials.
   This request goes directly from your browser to LeetCode.

If you never enter a Gemini key and never use LeetCode challenges, FocusGate makes
no outbound network requests at all.

## What we do not do

- We do not sell or rent your data. (We never receive it.)
- We do not use analytics, tracking, or advertising.
- We do not transfer data for creditworthiness or lending decisions.
- We do not use your data for any purpose beyond the extension's single purpose:
  gating distracting sites behind a challenge or cooldown.

## Children

FocusGate is a general-purpose productivity tool and is not directed at children
under 13.

## Changes

If this policy changes, the effective date above will be updated and the new
version published at this URL.

## Contact

Questions? Contact [YOUR EMAIL].
