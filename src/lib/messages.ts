import type { Cooldown, Message, StatusResponse } from '@/types'

/** Typed helpers for talking to the background service worker. */

function send<T>(message: Message): Promise<T> {
  return chrome.runtime.sendMessage(message) as Promise<T>
}

export const queryStatus = (url: string) => send<StatusResponse>({ type: 'status:query', url })

export const startCooldown = (pattern: string, targetUrl: string) =>
  send<{ cooldown: Cooldown | null }>({ type: 'cooldown:start', pattern, targetUrl })

export const finishCooldown = (pattern: string) =>
  send<{ granted: boolean }>({ type: 'cooldown:finish', pattern })

export const reportSolved = (
  pattern: string,
  targetUrl: string,
  providerId: string,
  solveTimeMs: number,
  rewardMinutes?: number,
) =>
  send<{ granted: boolean }>({
    type: 'challenge:solved',
    pattern,
    targetUrl,
    providerId,
    solveTimeMs,
    ...(rewardMinutes !== undefined ? { rewardMinutes } : {}),
  })

export const useEmergency = (pattern: string, targetUrl: string) =>
  send<{ granted: boolean; reason?: string }>({ type: 'emergency:use', pattern, targetUrl })
