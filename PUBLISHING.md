# Publishing FocusGate to the Chrome Web Store

Everything you need to submit, with paste-ready content. Legend:

- ✅ **PASTE** — copy the block as-is (tweak names/URLs where noted).
- ✍️ **YOU PROVIDE** — something only you can do (account, screenshots, hosting, a click).
- ⚙️ **DECIDE** — a choice to make before submitting.

---

## 0. One-time prerequisites (✍️ YOU PROVIDE)

- [ ] A Google account to own the listing.
- [ ] Register as a Chrome Web Store developer: <https://chrome.google.com/webstore/devconsole> — **one-time $5 USD** fee.
- [ ] Set a **publisher display name** (shown on the listing) and verify your contact email in the console.
- [ ] A place to **host the privacy policy** as a public URL (GitHub Pages, a Notion public page, your own site — any stable HTTPS URL). Content is in [`PRIVACY_POLICY.md`](./PRIVACY_POLICY.md); publish it and keep the URL for §4.

---

## 1. Build & package the upload (⚙️ + terminal)

1. Bump the version before every upload (the store rejects re-uploads of the same version). Edit **`package.json`** and **`public/manifest.json`** to the same value — recommend **`1.0.0`** for the first public release.
2. Build and zip the contents of `dist/` (the ZIP root must contain `manifest.json`, not a `dist/` folder):

```sh
npm run build
cd dist && zip -r ../focusgate-1.0.0.zip . && cd ..
```

3. Upload `focusgate-1.0.0.zip` in the Developer Dashboard → **New item**.

> Sanity check the ZIP: `unzip -l focusgate-1.0.0.zip | head` — the first entries should include `manifest.json`, `background.js`, `popup.html`, `challenge.html`, `options.html`, and `icons/`.

---

## 2. Store listing tab

### Item name (✅ PASTE)
```
FocusGate
```

### Summary / short description — manifest `description`, ≤132 chars (✅ PASTE — replaces the outdated current one)
```
Never open a distracting site on impulse: solve a LeetCode problem, do an AI study session, or wait out a cooldown first.
```
> Update this string in `public/manifest.json` too, so the store and the extension match, then rebuild.

### Category (⚙️ DECIDE)
```
Productivity  (recommended)
```

### Language (⚙️ DECIDE)
```
English (United States)
```

### Detailed description — up to 16,384 chars (✅ PASTE)
```
FocusGate turns opening a distracting website into an intentional decision instead of a reflex.

When you try to open YouTube, Reddit, X, Instagram, TikTok, Facebook, Twitch — or any site you add — you never land on it directly. Instead you reach a gate and must earn access:

• Solve a LeetCode problem — a random problem matched to your difficulty and categories, verified against your real LeetCode submissions (not the honor system).
• Do an AI study session — name any subject (System design, Rust ownership, French verbs…) and Gemini generates fresh scenario, multiple-choice, and open-ended questions, then grades your written answers with feedback and a model answer.
• Or just wait — start a cooldown timer that keeps running even if you close the tab, restart the browser, or reboot. No refresh or new tab bypasses it.

Succeed and the site unlocks for a window you choose (15 min, 30 min, 1 hour, or until the browser closes). When it expires, blocking resumes automatically.

EARNED EMERGENCY UNLOCKS
Everyone gets one emergency unlock. It's a scarce currency, not a daily freebie: spending it uses it up, and you earn another for every 3-day productive streak (capped at 3). Because you had to earn it, you think twice before spending it.

STATS & STREAKS
A dashboard tracks blocked attempts, challenges solved, average solve time, cooldown hours, estimated time saved, and your current and longest streaks, with 14-day charts.

PRIVATE BY DESIGN
All your settings, timers, streaks, and stats live in your browser — nothing is sent to us; there are no analytics and no accounts. AI study sessions use YOUR OWN Google Gemini API key, so those requests go directly from your browser to Google under your own API terms. LeetCode verification uses your existing LeetCode session in this browser.

Dark-mode-first, minimal, and fast.
```

### Graphic assets (✍️ YOU PROVIDE — the images; specs below)

| Asset | Spec | Required? | Notes |
|---|---|---|---|
| Store icon | **128×128 PNG** | Yes | Use **`assets/store/store-icon-128.png`** (generated from `assets/icon.svg`). |
| Screenshots | **1280×800 or 640×400**, PNG/JPEG, 24-bit no alpha | **Yes, ≥1 (up to 5)** | See shot list below. |
| Small promo tile | **440×280** PNG/JPEG | Optional | Ready-made: **`assets/store/promo-440x280.png`**. |
| Marquee promo tile | **1400×560** PNG/JPEG | Optional | Only if featured. |

**Recommended screenshots to capture** (load the unpacked extension, hit a blocked site):
1. The gate — "Stop." with the LeetCode / Study / Wait choices.
2. A study session — a scenario question with multiple choice.
3. A study session — an open answer graded with AI feedback + model answer.
4. The cooldown countdown.
5. The dashboard with stats and charts.

### Extra fields (⚙️ DECIDE / optional)
- **Homepage URL** — your repo or site (optional).
- **Support URL / email** — where users report issues (optional but recommended).
- **Mature content** — No.

---

## 3. Privacy tab

### Single purpose (✅ PASTE — required)
```
FocusGate adds intentional friction before distracting websites by requiring the user to solve a coding or study challenge, or wait out a timed cooldown, before the site will open.
```

### Permission justifications (✅ PASTE — one per permission)

**storage**
```
Persists the user's settings, block list, active cooldown timers, unlock sessions, emergency-token balance, streaks, and usage statistics locally so they survive tab closes, browser restarts, and reboots.
```

**alarms**
```
Fires cooldown-complete and unlock-expiry events reliably even when the service worker is asleep, and schedules an optional daily summary notification.
```

**notifications**
```
Notifies the user when a cooldown finishes, when a time-limited unlock expires, and when a new emergency unlock is earned from a streak.
```

**webNavigation**
```
Detects top-frame navigations to sites on the user's block list before they finish loading, so the extension can redirect the tab to its challenge page instead of showing the distracting site.
```

**tabs**
```
Redirects the offending tab to the challenge page, re-blocks already-open tabs when an unlock expires, and reads the active tab's URL in the toolbar popup to show the current site's status.
```

**Host permission — `https://leetcode.com/*`**
```
Calls LeetCode's GraphQL API using the user's existing signed-in session to confirm that the assigned problem was actually solved (an accepted submission), so the unlock can't be claimed without really solving it.
```

**Host permission — `https://generativelanguage.googleapis.com/*`**
```
Calls the Google Gemini API using the user's own API key to generate study-session questions and to grade the user's written answers. No key, no calls.
```

### Are you using remote code? (⚙️ answer)
```
No — all executable code is bundled in the package. The extension only makes data (fetch) requests to the APIs above; it never loads or evaluates remote scripts.
```

### Data usage disclosures (⚙️ check these in the console)

What the extension does with data — check the boxes that apply:
- [x] **Website content** — the user's typed study-session answers are sent to Google Gemini (with the user's own key) to be graded. Nothing is scraped from third-party pages.
- [x] **Authentication information** — LeetCode verification relies on the user's existing LeetCode session cookie, which the browser attaches to the verification request. FocusGate does not read, store, or transmit the cookie itself.
- [ ] Personally identifiable info, health, financial, location, personal communications, web history — **not collected.** (URLs are evaluated locally to decide blocking and are never transmitted off the device.)

Then certify (all three should be true for FocusGate):
- [x] I do not sell or transfer user data to third parties outside the approved use cases. *(Data sent to Google Gemini is processing to provide the feature, under the user's own API key — not a sale.)*
- [x] I do not use or transfer user data for purposes unrelated to the item's single purpose.
- [x] I do not use or transfer user data to determine creditworthiness or for lending.

### Privacy policy URL (✍️ YOU PROVIDE — required)
```
https://<where-you-hosted-PRIVACY_POLICY.md>
```

---

## 4. Distribution tab (⚙️ DECIDE)

- **Visibility:** Public (or **Unlisted** for a soft launch / sharing by link, or **Private** for a trusted-tester group).
- **Regions:** All regions (or restrict).
- **Pricing:** Free.

---

## 5. Pre-submission checklist

- [ ] Version bumped in `package.json` **and** `public/manifest.json`, rebuilt.
- [ ] `npm run build && npx vitest run && npm run e2e && npm run lint` all green.
- [ ] Manifest `description` updated to the study-sessions-aware summary (§2) and rebuilt.
- [ ] ZIP built from `dist/` contents (manifest at root), uploaded.
- [ ] Privacy policy published at a public HTTPS URL and pasted in §3.
- [ ] All permission justifications pasted (§3).
- [ ] ≥1 screenshot at 1280×800 or 640×400 uploaded (§2).
- [ ] Single purpose, category, language set.
- [ ] Data disclosures + three certifications completed.
- [ ] LICENSE added if you're making the repo public (see §7).

---

## 6. After you click Submit

- Review usually takes a few hours to a few days. **Broad permissions (`webNavigation`, `tabs`) can lengthen it**, and reviewers may ask for a short demo video or extra justification — the §3 texts are written to answer that preemptively.
- If rejected, the email cites a policy section; fix, bump the version, re-upload.
- Post-launch updates = bump version, rebuild, upload; each update is re-reviewed.

---

## 7. Nice-to-haves before a public launch (not blockers)

- **LICENSE** — none exists; add one (MIT is typical) before making the repo public.
- **Logo** — the brand mark (a checkpoint barrier) lives in `assets/*.svg`; edit those and run `npm run icons` to regenerate every PNG size.
- **Reconsider the bring-your-own-Gemini-key flow** — study sessions need the user's own key. It degrades gracefully (card disabled with a hint), but it's an adoption drop-off worth a deliberate decision. LeetCode + cooldown work with no key.
- **Cross-browser** — Chrome/Chromium only today. Edge would likely accept the same package; Firefox/Safari need porting (on the roadmap).

---

## 8. Field-by-field quick reference

| Where | Field | Value / source |
|---|---|---|
| Package | Version | `package.json` + `public/manifest.json` → `1.0.0` |
| Listing | Name | FocusGate |
| Listing | Summary (≤132) | §2 short description |
| Listing | Detailed description | §2 block |
| Listing | Category | Productivity |
| Listing | Language | English (US) |
| Listing | Store icon | `dist/icons/icon128.png` (128×128) |
| Listing | Screenshots | ✍️ 1–5 at 1280×800 / 640×400 |
| Privacy | Single purpose | §3 block |
| Privacy | Permission justifications | §3 blocks (×7) |
| Privacy | Remote code | No |
| Privacy | Data disclosures | Website content + Authentication info; nothing else |
| Privacy | Privacy policy URL | ✍️ your hosted URL |
| Distribution | Visibility / Regions / Price | Public / All / Free |
```
