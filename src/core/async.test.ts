import { describe, expect, it } from 'vitest'
import { withTimeout } from './async'

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms))

describe('withTimeout', () => {
  it('passes through a fast resolution', async () => {
    await expect(withTimeout(Promise.resolve(42), 50, 'x')).resolves.toBe(42)
  })

  it('passes through a fast rejection', async () => {
    await expect(withTimeout(Promise.reject(new Error('boom')), 50, 'x')).rejects.toThrow('boom')
  })

  it('rejects with a labeled error when the deadline passes', async () => {
    await expect(withTimeout(sleep(100), 10, 'slow model')).rejects.toThrow(
      /slow model timed out/,
    )
  })
})
