import { useCallback, useEffect, useMemo } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import type { ChallengeProvider } from '@/providers/types'
import { getProvider, registerDefaults } from '@/providers/registry'
import { finishCooldown, queryStatus, startCooldown, useEmergency } from '@/lib/messages'
import { useAppState, useNow, useSettings, useTheme } from '@/hooks/useChromeData'
import { activeCooldown, emergencyRemaining, finishedCooldown } from '@/core/sessions'
import { warmQuiz } from '@/providers/quiz/service'
import { QUIZ_SIZE } from '@/providers/quiz'
import { formatDuration } from '@/core/time'
import type { QuizTopic } from '@/types'
import { QuizProvider } from '@/providers/quiz'
import { StudyProvider } from '@/providers/study'
import { useFlow } from './store'
import { ChoiceScreen } from './views/ChoiceScreen'
import { TopicScreen } from './views/TopicScreen'
import { SubjectScreen } from './views/SubjectScreen'
import { ChallengeScreen } from './views/ChallengeScreen'
import { CooldownScreen } from './views/CooldownScreen'

registerDefaults()

const params = new URLSearchParams(window.location.search)
const PATTERN = params.get('pattern') ?? ''
const TARGET = params.get('target') ?? ''

const fade = {
  initial: { opacity: 0, y: 8 },
  animate: { opacity: 1, y: 0 },
  exit: { opacity: 0, y: -8 },
  transition: { duration: 0.18, ease: 'easeOut' as const },
}

export default function App() {
  const { value: settings, loaded } = useSettings()
  const { value: appState } = useAppState()
  const now = useNow()
  const {
    step,
    session,
    quizTopic,
    studySubject,
    error,
    setStep,
    setSession,
    setQuizTopic,
    setStudySubject,
    setError,
  } = useFlow()
  useTheme(settings.theme)

  const siteName = useMemo(() => PATTERN.replace(/^\*\./, ''), [])

  const goToTarget = useCallback(() => {
    window.location.href = TARGET
  }, [])

  // Initial routing: already unlocked → go; cooldown running → countdown.
  useEffect(() => {
    if (!loaded || step !== 'loading') return
    if (!PATTERN || !TARGET) {
      setStep('choice')
      return
    }
    void queryStatus(TARGET).then((status) => {
      if (status.unlock) {
        goToTarget()
      } else if (status.cooldown) {
        setStep('cooldown')
      } else {
        setStep('choice')
      }
    })
  }, [loaded, step, setStep, goToTarget])

  const running = activeCooldown(appState, PATTERN, now)
  const cooldown = running ?? finishedCooldown(appState, PATTERN, now)

  // Pre-generate AI quiz questions (and trigger the on-device model download
  // if needed) so choosing the quiz never waits on a model.
  useEffect(() => {
    if (loaded) warmQuiz(settings, settings.challenge.difficulty, QUIZ_SIZE)
  }, [loaded, settings])

  const handleChooseChallenge = async (provider: ChallengeProvider) => {
    if (provider.id === 'quiz') {
      setStep('topic') // quiz topic is chosen at the moment of use
      return
    }
    if (provider.id === 'study') {
      setStep('subject')
      return
    }
    const session = await provider.start(settings.challenge)
    setSession(session)
    setStep('challenge')
  }

  const handleSubjectPick = async (subject: string) => {
    const provider = getProvider('study') as StudyProvider
    const session = await provider.start(settings.challenge, subject)
    setStudySubject(subject)
    setSession(session)
    setStep('challenge')
  }

  const handleTopicPick = async (topic: QuizTopic) => {
    const provider = getProvider('quiz') as QuizProvider
    const session = await provider.start(settings.challenge, topic)
    setQuizTopic(topic)
    setSession(session)
    setStep('challenge')
  }

  const handleChooseWait = async () => {
    await startCooldown(PATTERN, TARGET)
    setStep('cooldown')
  }

  const handleEmergency = async () => {
    const res = await useEmergency(PATTERN, TARGET)
    if (res.granted) goToTarget()
    else setError(res.reason === 'exhausted' ? 'No emergency unlocks left today.' : 'Emergency unlock is disabled.')
  }

  const handleCooldownDone = async () => {
    const res = await finishCooldown(PATTERN)
    if (res.granted) goToTarget()
  }

  const emergencyLeft = settings.emergency.enabled
    ? emergencyRemaining(appState, settings.emergency.perDay, now)
    : 0

  return (
    <div className="flex min-h-screen items-center justify-center p-6">
      <div className="w-full max-w-xl">
        <AnimatePresence mode="wait">
          {step === 'loading' && (
            <motion.div key="loading" {...fade} className="text-center text-zinc-600">
              …
            </motion.div>
          )}

          {step === 'choice' && (
            <motion.div key="choice" {...fade}>
              <ChoiceScreen
                siteName={siteName}
                settings={settings}
                emergencyLeft={emergencyLeft}
                cooldownRemaining={running ? running.endsAt - now : null}
                onChallenge={handleChooseChallenge}
                onWait={handleChooseWait}
                onEmergency={handleEmergency}
                error={error}
              />
            </motion.div>
          )}

          {step === 'topic' && (
            <motion.div key="topic" {...fade}>
              <TopicScreen
                settings={settings}
                onPick={handleTopicPick}
                onBack={() => setStep('choice')}
              />
            </motion.div>
          )}

          {step === 'subject' && (
            <motion.div key="subject" {...fade}>
              <SubjectScreen
                settings={settings}
                onPick={handleSubjectPick}
                onBack={() => setStep('choice')}
              />
            </motion.div>
          )}

          {step === 'challenge' && session && (
            <motion.div key="challenge" {...fade}>
              <ChallengeScreen
                session={session}
                provider={getProvider(session.providerId)!}
                settings={settings}
                pattern={PATTERN}
                target={TARGET}
                onSolved={goToTarget}
                onBack={() =>
                  setStep(
                    session.providerId === 'quiz'
                      ? 'topic'
                      : session.providerId === 'study'
                        ? 'subject'
                        : 'choice',
                  )
                }
                onRetry={async () => {
                  const provider = getProvider(session.providerId)!
                  setSession(
                    provider instanceof QuizProvider
                      ? await provider.start(settings.challenge, quizTopic ?? 'trivia')
                      : provider instanceof StudyProvider
                        ? await provider.start(settings.challenge, studySubject ?? 'general knowledge')
                        : await provider.start(settings.challenge),
                  )
                }}
              />
            </motion.div>
          )}

          {step === 'cooldown' && cooldown && (
            <motion.div key="cooldown" {...fade}>
              <CooldownScreen
                cooldown={cooldown}
                now={now}
                siteName={siteName}
                unlockLabel={
                  settings.unlockMinutes > 0
                    ? formatDuration(settings.unlockMinutes * 60_000)
                    : 'until the browser closes'
                }
                onDone={handleCooldownDone}
                onSolveInstead={() => setStep('choice')}
              />
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </div>
  )
}
