import { create } from 'zustand'
import type { ChallengeSession } from '@/providers/types'

export type Step = 'loading' | 'choice' | 'subject' | 'challenge' | 'cooldown' | 'granted'

interface ChallengeFlow {
  step: Step
  session: ChallengeSession | null
  studySubject: string | null
  error: string | null
  setStep: (step: Step) => void
  setSession: (session: ChallengeSession | null) => void
  setStudySubject: (subject: string) => void
  setError: (error: string | null) => void
}

export const useFlow = create<ChallengeFlow>((set) => ({
  step: 'loading',
  session: null,
  studySubject: null,
  error: null,
  setStep: (step) => set({ step, error: null }),
  setSession: (session) => set({ session }),
  setStudySubject: (studySubject) => set({ studySubject }),
  setError: (error) => set({ error }),
}))
