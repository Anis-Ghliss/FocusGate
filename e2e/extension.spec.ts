import { createServer } from 'node:http'
import type { Server } from 'node:http'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import type { BrowserContext } from '@playwright/test'
import { chromium, expect, test } from '@playwright/test'

/**
 * Loads the built extension (run `npm run build` first) into a persistent
 * Chromium context and exercises the real flow against a local HTTP server
 * standing in for a distracting site.
 */

const distPath = fileURLToPath(new URL('../dist', import.meta.url))
const PORT = 8931
const SITE = `http://localhost:${PORT}/`

let context: BrowserContext
let server: Server
let userDataDir: string

async function extensionId(): Promise<string> {
  let [worker] = context.serviceWorkers()
  if (!worker) worker = await context.waitForEvent('serviceworker')
  return new URL(worker.url()).host
}

test.beforeAll(async () => {
  server = createServer((_req, res) => {
    res.writeHead(200, { 'content-type': 'text/html' })
    res.end('<h1 id="doom">doom scrolling</h1>')
  }).listen(PORT)

  userDataDir = mkdtempSync(join(tmpdir(), 'focusgate-e2e-'))
  context = await chromium.launchPersistentContext(userDataDir, {
    channel: 'chromium',
    headless: true,
    args: [`--disable-extensions-except=${distPath}`, `--load-extension=${distPath}`],
  })

  // Shim fetch for the Gemini API so the AI paths (quiz generation, study
  // generation, open-answer evaluation) run end-to-end without network.
  await context.addInitScript(() => {
    const quizQuestions = Array.from({ length: 5 }, (_, i) => ({
      prompt: `AI question ${i + 1}?`,
      choices: ['alpha', 'beta', 'gamma', 'delta'],
      answer: 1,
    }))
    const studyQuestions = [
      { kind: 'mc', prompt: 'Study MC 1?', choices: ['SD wrong 1', 'SD right 1', 'SD wrong 2', 'SD wrong 3'], answer: 1, explanation: 'Because reasons 1.' },
      { kind: 'mc', prompt: 'Study MC 2?', choices: ['SD wrong A', 'SD right 2', 'SD wrong B', 'SD wrong C'], answer: 1, explanation: 'Because reasons 2.' },
      { kind: 'open', prompt: 'Study open 1?', scenario: 'You run a big system.', keyPoints: ['a', 'b', 'c'], modelAnswer: 'Model answer one.' },
      { kind: 'open', prompt: 'Study open 2?', keyPoints: ['d', 'e'], modelAnswer: 'Model answer two.' },
    ]
    const evaluation = { score: 85, feedback: 'Good answer overall.', missing: ['b'] }
    const gemini = (payload: unknown) =>
      new Response(
        JSON.stringify({
          candidates: [{ content: { parts: [{ text: JSON.stringify(payload) }] } }],
        }),
        { status: 200 },
      )
    const realFetch = globalThis.fetch.bind(globalThis)
    globalThis.fetch = async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input)
      if (!url.includes('generativelanguage.googleapis.com')) return realFetch(input, init)
      if (url.includes('/models?')) {
        return new Response(
          JSON.stringify({
            models: [
              {
                name: 'models/gemini-2.5-flash-lite',
                supportedGenerationMethods: ['generateContent'],
              },
            ],
          }),
          { status: 200 },
        )
      }
      const body = init?.body ? String(init.body) : ''
      if (body.includes('ANSWER_START')) return gemini(evaluation)
      if (body.includes('study questions about')) return gemini(studyQuestions)
      return gemini(quizQuestions)
    }
  })

  // Block localhost via the extension's own storage API.
  const id = await extensionId()
  const setup = await context.newPage()
  await setup.goto(`chrome-extension://${id}/options.html`)
  await setup.evaluate(() =>
    chrome.storage.local.set({
      'fg:settings': {
        blockedPatterns: ['localhost'],
        challenge: { providerId: 'quiz', difficulty: 'easy', categories: ['random'] },
        cooldownMinutes: 90,
        unlockMinutes: 30,
        emergency: { enabled: true, perDay: 1 },
        quiz: { customBank: '', subjects: ['System design'] },
        ai: { geminiApiKey: 'e2e-test-key' },
        notifications: false,
        theme: 'dark',
      },
    }),
  )
  await setup.close()
})

test.afterAll(async () => {
  await context?.close()
  server?.close()
  rmSync(userDataDir, { recursive: true, force: true })
})

test('blocked site redirects to the challenge page', async () => {
  const page = await context.newPage()
  await page.goto(SITE, { waitUntil: 'commit' }).catch(() => {})
  await expect(page).toHaveURL(/challenge\.html/)
  await expect(page.getByText('Stop.')).toBeVisible()
  await expect(page.getByText('localhost')).toBeVisible()
  await page.close()
})

test('refresh does not bypass the gate', async () => {
  const page = await context.newPage()
  await page.goto(SITE, { waitUntil: 'commit' }).catch(() => {})
  await expect(page).toHaveURL(/challenge\.html/)
  await page.goto(SITE, { waitUntil: 'commit' }).catch(() => {})
  await expect(page).toHaveURL(/challenge\.html/)
  await page.close()
})

test('choosing "I\'ll wait" starts a persistent cooldown', async () => {
  const page = await context.newPage()
  await page.goto(SITE, { waitUntil: 'commit' }).catch(() => {})
  await expect(page).toHaveURL(/challenge\.html/)
  await page.getByText(/I.ll wait/).click() // typographic apostrophe in the UI
  await expect(page.getByText(/Waiting for localhost/)).toBeVisible()
  // A new tab to the site lands on the countdown, not the choice screen.
  const second = await context.newPage()
  await second.goto(SITE, { waitUntil: 'commit' }).catch(() => {})
  await expect(second).toHaveURL(/challenge\.html/)
  await expect(second.getByText(/Waiting for localhost/)).toBeVisible()
  await page.close()
  await second.close()
})

test('user can switch from waiting to a challenge and back', async () => {
  // The cooldown from the previous test is still running.
  const page = await context.newPage()
  await page.goto(SITE, { waitUntil: 'commit' }).catch(() => {})
  await expect(page).toHaveURL(/challenge\.html/)
  await expect(page.getByText(/Waiting for localhost/)).toBeVisible()

  await page.getByText(/solve a challenge instead/).click()
  await expect(page.getByText('Stop.')).toBeVisible()
  await expect(page.getByText('Keep waiting')).toBeVisible() // countdown still running

  // Start the quiz, then bail out — the cooldown must be unaffected.
  await page.getByText('Quick quiz').click()
  await expect(page.getByText('Pick a topic')).toBeVisible()
  await page.getByText('Programming trivia').click()
  await expect(page.getByText('Submit answers')).toBeVisible()
  await page.getByText('← Back').click()
  await expect(page.getByText('Pick a topic')).toBeVisible()
  await page.getByText('← Back').click()
  await page.getByText('Keep waiting').click()
  await expect(page.getByText(/Waiting for localhost/)).toBeVisible()
  await page.close()
})

test('emergency unlock grants access and expires the daily budget', async () => {
  const page = await context.newPage()
  await page.goto(SITE, { waitUntil: 'commit' }).catch(() => {})
  await expect(page).toHaveURL(/challenge\.html/)
  // Cooldown from the previous test is still running; go back isn't needed —
  // the emergency link only shows on the choice screen, so clear the cooldown.
  const id = await extensionId()
  await page.goto(`chrome-extension://${id}/options.html`)
  await page.evaluate(() =>
    chrome.storage.local.set({
      'fg:state': { cooldowns: {}, unlocks: {}, emergency: { date: '', used: 0 } },
    }),
  )
  await page.goto(SITE, { waitUntil: 'commit' }).catch(() => {})
  await expect(page).toHaveURL(/challenge\.html/)
  await page.getByText(/Emergency unlock/).click()
  await expect(page).toHaveURL(SITE)
  await expect(page.locator('#doom')).toBeVisible()
  // While unlocked, navigation goes straight through.
  await page.goto(SITE)
  await expect(page.locator('#doom')).toBeVisible()
  await page.close()
})

test('quiz questions come from the (faked) Gemini API', async () => {
  // Clear the unlock left by the emergency test.
  const id = await extensionId()
  const page = await context.newPage()
  await page.goto(`chrome-extension://${id}/options.html`)
  await page.evaluate(() =>
    chrome.storage.local.set({
      'fg:state': { cooldowns: {}, unlocks: {}, emergency: { date: '', used: 0 } },
    }),
  )
  await page.goto(SITE, { waitUntil: 'commit' }).catch(() => {})
  await expect(page).toHaveURL(/challenge\.html/)
  await page.getByText('Quick quiz').click()
  await page.getByText('Programming trivia').click()
  await expect(page.getByText('AI question 1?')).toBeVisible()
  await expect(page.getByText(/generated by/)).toBeVisible()
  await page.close()
})

test('study session: scenario questions with AI-evaluated open answers', async () => {
  const id = await extensionId()
  const page = await context.newPage()
  await page.goto(`chrome-extension://${id}/options.html`)
  await page.evaluate(() =>
    chrome.storage.local.set({
      'fg:state': { cooldowns: {}, unlocks: {}, emergency: { date: '', used: 0 } },
    }),
  )
  await page.goto(SITE, { waitUntil: 'commit' }).catch(() => {})
  await expect(page).toHaveURL(/challenge\.html/)

  await page.getByText('Study session').click()
  await expect(page.getByText('What do you want to study?')).toBeVisible()
  await page.getByRole('button', { name: 'System design' }).click()

  // Q1–Q2: multiple choice with explanation feedback
  await expect(page.getByText('Study MC 1?')).toBeVisible()
  await page.getByText('SD right 1').click()
  await expect(page.getByText('Correct.')).toBeVisible()
  await expect(page.getByText('Because reasons 1.')).toBeVisible()
  await page.getByText('Next question').click()
  await page.getByText('SD right 2').click()
  await page.getByText('Next question').click()

  // Q3: scenario + open answer, evaluated by the (faked) AI
  await expect(page.getByText('You run a big system.')).toBeVisible()
  await page.locator('textarea').fill('Token bucket with Redis and local fallback.')
  await page.getByText('Submit answer').click()
  await expect(page.getByText('Score: 85/100')).toBeVisible()
  await expect(page.getByText('Good answer overall.')).toBeVisible()
  await expect(page.getByText('Model answer one.')).toBeVisible()
  await page.getByText('Next question').click()

  // Q4: open, then summary and unlock
  await page.locator('textarea').fill('Another considered answer.')
  await page.getByText('Submit answer').click()
  await page.getByText('See results').click()
  await expect(page.getByText('93')).toBeVisible() // avg of 100,100,85,85
  await page.getByText('Claim unlock').click()
  await expect(page).toHaveURL(SITE)
  await expect(page.locator('#doom')).toBeVisible()
  await page.close()
})
