'use client'

import { useEffect } from 'react'
import ServerStatusBanner from '@/src/components/shared/serverStatusBanner/ServerStatusBanner'
import {
  clearServerReadyCache,
  useServerWarmup,
} from '@/src/hooks/useServerWarmup'

export default function ErrorPage({
  reset,
}: {
  error: Error & { digest?: string }
  reset: () => void
}) {
  useEffect(() => {
    clearServerReadyCache()
  }, [])

  const { status, elapsedSeconds, wasWaking, retry } = useServerWarmup()

  useEffect(() => {
    if (status === 'ready') {
      reset()
    }
  }, [reset, status])

  return (
    <div className='w-full max-w-md mx-auto my-12 p-6 rounded-2xl bg-surface-card border border-surface-border shadow-lg flex flex-col gap-4 items-center text-center'>
      <h2 className='text-lg font-bold text-foreground'>
        Conectando con Homebanking
      </h2>
      <ServerStatusBanner
        status={status}
        elapsedSeconds={elapsedSeconds}
        wasWaking={wasWaking}
        onRetry={retry}
      />
      <button
        type='button'
        onClick={reset}
        className='px-4 py-2 rounded-md bg-primary-600 hover:bg-primary-700 text-white text-xs font-semibold transition-colors'
      >
        Reintentar ahora
      </button>
    </div>
  )
}
