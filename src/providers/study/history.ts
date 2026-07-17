/**
 * Recently asked study questions per subject, used to steer the generator
 * away from repeats across sessions.
 */

const STORAGE_KEY = 'fg:studyHistory'
const MAX_PER_SUBJECT = 30

type StudyHistory = Record<string, string[]>

const keyOf = (subject: string) => subject.trim().toLowerCase()

async function read(): Promise<StudyHistory> {
  const raw = await chrome.storage.local.get(STORAGE_KEY)
  return (raw[STORAGE_KEY] as StudyHistory | undefined) ?? {}
}

export async function recentPrompts(subject: string): Promise<string[]> {
  return (await read())[keyOf(subject)] ?? []
}

export async function rememberPrompts(subject: string, prompts: string[]): Promise<void> {
  const history = await read()
  const key = keyOf(subject)
  const next = [...(history[key] ?? []), ...prompts].slice(-MAX_PER_SUBJECT)
  await chrome.storage.local.set({ [STORAGE_KEY]: { ...history, [key]: next } })
}
