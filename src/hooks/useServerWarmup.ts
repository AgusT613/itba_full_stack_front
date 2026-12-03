'use client'

import { useCallback, useEffect, useRef, useState } from 'react'

export type ServerWarmupStatus = 'checking' | 'waking' | 'ready' | 'error'

const READY_CACHE_KEY = 'itbank_server_ready_at'
const READY_CACHE_TTL_MS = 2 * 60 * 1000
const POLL_INTERVAL_MS = 5000
const MAX_WAIT_MS = 90_000
const SLOW_RESPONSE_THRESHOLD_MS = 1500

function hasRecentReadyCache(): boolean {
  if (typeof window === 'undefined') return false
  try {
    const raw = window.sessionStorage.getItem(READY_CACHE_KEY)
    if (!raw) return false
    const timestamp = Number(raw)
    return (
      Number.isFinite(timestamp) && Date.now() - timestamp < READY_CACHE_TTL_MS
    )
  } catch {
    return false
  }
}

function saveReadyCache(): void {
  if (typeof window === 'undefined') return
  try {
    window.sessionStorage.setItem(READY_CACHE_KEY, String(Date.now()))
  } catch {
    // Ignore sessionStorage quota or privacy-mode errors
  }
}

export function clearServerReadyCache(): void {
  if (typeof window === 'undefined') return
  try {
    window.sessionStorage.removeItem(READY_CACHE_KEY)
  } catch {
    // Ignore storage errors
  }
}

export function useServerWarmup() {
  const [status, setStatus] = useState<ServerWarmupStatus>(() =>
    hasRecentReadyCache() ? 'ready' : 'checking',
  )
  const [elapsedSeconds, setElapsedSeconds] = useState(0)
  const [wasWaking, setWasWaking] = useState(false)

  const startedAtRef = useRef<number>(Date.now())

  const retry = useCallback(() => {
    clearServerReadyCache()
    startedAtRef.current = Date.now()
    setElapsedSeconds(0)
    setWasWaking(false)
    setStatus('checking')
  }, [])

  useEffect(() => {
    if (status === 'ready' || status === 'error') return

    let isCancelled = false
    let pollTimeoutId: ReturnType<typeof setTimeout> | null = null
    let slowTimerId: ReturnType<typeof setTimeout> | null = null
    let elapsedIntervalId: ReturnType<typeof setInterval> | null = null
    const abortController = new AbortController()

    startedAtRef.current = Date.now()

    elapsedIntervalId = setInterval(() => {
      if (isCancelled) return
      const seconds = Math.floor((Date.now() - startedAtRef.current) / 1000)
      setElapsedSeconds(seconds)
    }, 1000)

    const markReady = () => {
      if (isCancelled) return
      saveReadyCache()
      setStatus('ready')
    }

    const checkHealth = async () => {
      if (isCancelled) return

      if (document.visibilityState === 'hidden') {
        pollTimeoutId = setTimeout(checkHealth, POLL_INTERVAL_MS)
        return
      }

      if (Date.now() - startedAtRef.current >= MAX_WAIT_MS) {
        setStatus('error')
        return
      }

      if (!slowTimerId) {
        slowTimerId = setTimeout(() => {
          if (!isCancelled) {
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

      if (Date.now() - startedAtRef.current >= MAX_WAIT_MS) {
        setStatus('error')
        return
      }

      setWasWaking(true)
      setStatus('waking')
      pollTimeoutId = setTimeout(checkHealth, POLL_INTERVAL_MS)
    }

    checkHealth()

    return () => {
      isCancelled = true
      abortController.abort()
      if (pollTimeoutId) clearTimeout(pollTimeoutId)
      if (slowTimerId) clearTimeout(slowTimerId)
      if (elapsedIntervalId) clearInterval(elapsedIntervalId)
    }
  }, [status])

  return {
    status,
    elapsedSeconds,
    wasWaking,
    retry,
  }
}
