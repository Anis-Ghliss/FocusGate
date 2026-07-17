import { create } from 'zustand'
import type { ChallengeSession } from '@/providers/types'

export type Step = 'loading' | 'choice' | 'challenge' | 'cooldown' | 'granted'

interface ChallengeFlow {
  step: Step
  session: ChallengeSession | null
  error: string | null
  setStep: (step: Step) => void
  setSession: (session: ChallengeSession | null) => void
  setError: (error: string | null) => void
}

export const useFlow = create<ChallengeFlow>((set) => ({
  step: 'loading',
  session: null,
  error: null,
  setStep: (step) => set({ step, error: null }),
  setSession: (session) => set({ session }),
  setError: (error) => set({ error }),
}))
