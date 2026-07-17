import { create } from 'zustand'
import type { QuizTopic } from '@/types'
import type { ChallengeSession } from '@/providers/types'

export type Step = 'loading' | 'choice' | 'topic' | 'subject' | 'challenge' | 'cooldown' | 'granted'

interface ChallengeFlow {
  step: Step
  session: ChallengeSession | null
  quizTopic: QuizTopic | null
  studySubject: string | null
  error: string | null
  setStep: (step: Step) => void
  setSession: (session: ChallengeSession | null) => void
  setQuizTopic: (topic: QuizTopic) => void
  setStudySubject: (subject: string) => void
  setError: (error: string | null) => void
}

export const useFlow = create<ChallengeFlow>((set) => ({
  step: 'loading',
  session: null,
  quizTopic: null,
  studySubject: null,
  error: null,
  setStep: (step) => set({ step, error: null }),
  setSession: (session) => set({ session }),
  setQuizTopic: (quizTopic) => set({ quizTopic }),
  setStudySubject: (studySubject) => set({ studySubject }),
  setError: (error) => set({ error }),
}))
