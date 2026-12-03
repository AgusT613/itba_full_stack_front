'use client'

import { useCallback, useEffect, useRef, useState } from 'react'

export type ServerWarmupStatus = 'checking' | 'waking' | 'ready' | 'error'

interface UseServerWarmupOptions {
  bypassCache?: boolean
}

const READY_CACHE_KEY = 'itbank_server_ready_at'
const WAKING_SINCE_KEY = 'itbank_server_waking_since'
const LAST_POLL_AT_KEY = 'itbank_server_last_poll_at'

const READY_CACHE_TTL_MS = 20 * 1000
const WAKING_CACHE_TTL_MS = 2 * 60 * 1000
const POLL_INTERVAL_MS = 5000
const MAX_WAIT_MS = 90_000
const SLOW_RESPONSE_THRESHOLD_MS = 1500

function readStorageNumber(key: string): number | null {
  if (typeof window === 'undefined') return null
  try {
    const raw = window.sessionStorage.getItem(key)
    if (!raw) return null
    const parsed = Number(raw)
    return Number.isFinite(parsed) ? parsed : null
  } catch {
    return null
  }
}

function writeStorageNumber(key: string, value: number): void {
  if (typeof window === 'undefined') return
  try {
    window.sessionStorage.setItem(key, String(value))
  } catch {
    // Ignore sessionStorage quota or privacy-mode errors
  }
}

function removeStorageKey(key: string): void {
  if (typeof window === 'undefined') return
  try {
    window.sessionStorage.removeItem(key)
  } catch {
    // Ignore storage errors
  }
}

function hasRecentReadyCache(): boolean {
  const timestamp = readStorageNumber(READY_CACHE_KEY)
  return timestamp !== null && Date.now() - timestamp < READY_CACHE_TTL_MS
}

function saveReadyCache(): void {
  writeStorageNumber(READY_CACHE_KEY, Date.now())
}

function getActiveWakingSince(): number | null {
  const wakingSince = readStorageNumber(WAKING_SINCE_KEY)
  if (wakingSince === null) return null
  if (Date.now() - wakingSince >= WAKING_CACHE_TTL_MS) {
    removeStorageKey(WAKING_SINCE_KEY)
    return null
  }
  return wakingSince
}

function saveWakingSince(timestamp: number): void {
  if (readStorageNumber(WAKING_SINCE_KEY) === null) {
    writeStorageNumber(WAKING_SINCE_KEY, timestamp)
  }
}

function getLastPollAt(): number | null {
  return readStorageNumber(LAST_POLL_AT_KEY)
}

function saveLastPollAt(timestamp: number): void {
  writeStorageNumber(LAST_POLL_AT_KEY, timestamp)
}

export function clearServerReadyCache(): void {
  removeStorageKey(READY_CACHE_KEY)
}

export function clearServerWarmupCaches(): void {
  removeStorageKey(READY_CACHE_KEY)
  removeStorageKey(WAKING_SINCE_KEY)
  removeStorageKey(LAST_POLL_AT_KEY)
}

export function useServerWarmup(options: UseServerWarmupOptions = {}) {
  const { bypassCache = false } = options

  const [status, setStatus] = useState<ServerWarmupStatus>('checking')
  const [elapsedSeconds, setElapsedSeconds] = useState(0)
  const [wasWaking, setWasWaking] = useState(false)

  const startedAtRef = useRef<number>(0)
  const cleanupRef = useRef<(() => void) | null>(null)

  const startWarmup = useCallback((shouldBypass: boolean) => {
    cleanupRef.current?.()
    cleanupRef.current = null

    if (shouldBypass) {
      clearServerWarmupCaches()
    } else if (hasRecentReadyCache()) {
      setStatus('ready')
      return
    }

    let isCancelled = false
    let pollTimeoutId: ReturnType<typeof setTimeout> | null = null
    let slowTimerId: ReturnType<typeof setTimeout> | null = null
    let elapsedIntervalId: ReturnType<typeof setInterval> | null = null
    const abortController = new AbortController()

    const existingWakingSince = shouldBypass ? null : getActiveWakingSince()
    const now = Date.now()

    if (existingWakingSince !== null) {
      startedAtRef.current = existingWakingSince
      setElapsedSeconds(Math.floor((now - existingWakingSince) / 1000))
      setWasWaking(true)
      setStatus('waking')
    } else {
      startedAtRef.current = now
      setElapsedSeconds(0)
      setWasWaking(false)
      setStatus('checking')
    }

    const clearTimers = () => {
      if (pollTimeoutId) {
        clearTimeout(pollTimeoutId)
        pollTimeoutId = null
      }
      if (slowTimerId) {
        clearTimeout(slowTimerId)
        slowTimerId = null
      }
      if (elapsedIntervalId) {
        clearInterval(elapsedIntervalId)
        elapsedIntervalId = null
      }
    }

    elapsedIntervalId = setInterval(() => {
      if (isCancelled) return
      const seconds = Math.floor((Date.now() - startedAtRef.current) / 1000)
      setElapsedSeconds(seconds)
    }, 1000)

    const markReady = () => {
      if (isCancelled) return
      clearTimers()
      removeStorageKey(WAKING_SINCE_KEY)
      removeStorageKey(LAST_POLL_AT_KEY)
      saveReadyCache()
      setStatus('ready')
    }

    const markError = () => {
      if (isCancelled) return
      clearTimers()
      setStatus('error')
    }

    const scheduleNextPoll = (delayMs: number) => {
      if (isCancelled) return
      pollTimeoutId = setTimeout(checkHealth, delayMs)
    }

    const checkHealth = async () => {
      if (isCancelled) return

      if (document.visibilityState === 'hidden') {
        scheduleNextPoll(POLL_INTERVAL_MS)
        return
      }

      if (
        existingWakingSince === null &&
        Date.now() - startedAtRef.current >= MAX_WAIT_MS
      ) {
        markError()
        return
      }

      saveLastPollAt(Date.now())

      if (existingWakingSince === null && !slowTimerId) {
        slowTimerId = setTimeout(() => {
          if (!isCancelled) {
            saveWakingSince(startedAtRef.current)
            setWasWaking(true)
            setStatus((current) =>
              current === 'checking' ? 'waking' : current,
            )
          }
        }, SLOW_RESPONSE_THRESHOLD_MS)
      }

      try {
        const res = await fetch('/api/health', {
          method: 'GET',
          cache: 'no-store',
          signal: abortController.signal,
        })

        if (isCancelled) return

        if (res.ok) {
          const data = (await res.json().catch(() => null)) as {
            status?: string
          } | null
          if (data?.status === 'ready') {
            markReady()
            return
          }
        }
      } catch (err) {
        if (
          isCancelled ||
          (err instanceof Error && err.name === 'AbortError')
        ) {
          return
        }
      }

      if (isCancelled) return

      if (slowTimerId) {
        clearTimeout(slowTimerId)
        slowTimerId = null
      }

      saveWakingSince(startedAtRef.current)

      if (Date.now() - startedAtRef.current >= MAX_WAIT_MS) {
        markError()
        return
      }

      setWasWaking(true)
      setStatus('waking')
      scheduleNextPoll(POLL_INTERVAL_MS)
    }

    const lastPollAt = shouldBypass ? null : getLastPollAt()
    const msSinceLastPoll = lastPollAt !== null ? now - lastPollAt : null

    if (
      existingWakingSince !== null &&
      msSinceLastPoll !== null &&
      msSinceLastPoll >= 0 &&
      msSinceLastPoll < POLL_INTERVAL_MS
    ) {
      scheduleNextPoll(POLL_INTERVAL_MS - msSinceLastPoll)
    } else {
      checkHealth()
    }

    cleanupRef.current = () => {
      isCancelled = true
      abortController.abort()
      clearTimers()
    }
  }, [])

  useEffect(() => {
    startWarmup(bypassCache)
    return () => {
      cleanupRef.current?.()
      cleanupRef.current = null
    }
  }, [bypassCache, startWarmup])

  const retry = useCallback(() => {
    startWarmup(true)
  }, [startWarmup])

  const reportServerUnavailable = useCallback(() => {
    startWarmup(true)
  }, [startWarmup])

  return {
    status,
    elapsedSeconds,
    wasWaking,
    retry,
    reportServerUnavailable,
  }
}
