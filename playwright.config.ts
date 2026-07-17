import { defineConfig } from '@playwright/test'

export default defineConfig({
  testDir: './e2e',
  timeout: 60_000,
  // Extension tests need a persistent context; workers share profiles poorly.
  workers: 1,
  use: {
    trace: 'retain-on-failure',
  },
})
