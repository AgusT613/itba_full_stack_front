'use client'

import { AlertCircle, CheckCircle2, Loader2, RefreshCw } from 'lucide-react'
import type { ServerWarmupStatus } from '@/src/hooks/useServerWarmup'

interface ServerStatusBannerProps {
  status: ServerWarmupStatus
  elapsedSeconds: number
  wasWaking?: boolean
  onRetry: () => void
}

const ESTIMATED_WAKEUP_SECONDS = 60

export default function ServerStatusBanner({
  status,
  elapsedSeconds,
  wasWaking = false,
  onRetry,
}: ServerStatusBannerProps) {
  const progressPercent = Math.min(
    Math.max(Math.round((elapsedSeconds / ESTIMATED_WAKEUP_SECONDS) * 100), 8),
    95,
  )

  if (status === 'ready') {
    return (
      <output
        aria-live='polite'
        className='w-full flex items-center justify-center gap-2 px-3 py-2 rounded-lg bg-success-500/10 border border-success-500/30 text-success-600 dark:text-success-500 text-xs font-medium'
      >
        <CheckCircle2 className='w-4 h-4 shrink-0' />
        <span>
          {wasWaking
            ? '¡Servidor listo! Ya puedes ingresar.'
            : 'Servidor conectado y listo.'}
        </span>
      </output>
    )
  }

  if (status === 'error') {
    return (
      <div
        role='alert'
        className='w-full flex flex-col gap-2.5 p-3.5 rounded-xl bg-danger-500/10 border border-danger-500/30 text-xs text-foreground'
      >
        <div className='flex items-start gap-2 text-danger-600 dark:text-danger-500 font-semibold'>
          <AlertCircle className='w-4 h-4 shrink-0 mt-0.5' />
          <span>
            No pudimos conectar con el servidor tras {elapsedSeconds}s.
          </span>
        </div>
        <p className='text-foreground/75 leading-relaxed'>
          Es posible que el servicio gratuito esté tardando un poco más en
          iniciar.
        </p>
        <button
          type='button'
          onClick={onRetry}
          className='inline-flex items-center justify-center gap-1.5 self-start px-3 py-1.5 rounded-md bg-primary-600 hover:bg-primary-700 text-white font-medium transition-colors'
        >
          <RefreshCw className='w-3.5 h-3.5' />
          <span>Reintentar conexión</span>
        </button>
      </div>
    )
  }

  if (status === 'checking') {
    return (
      <output
        aria-live='polite'
        className='w-full flex items-center gap-2.5 px-3.5 py-2.5 rounded-xl bg-surface border border-surface-border text-xs text-foreground/80'
      >
        <Loader2 className='w-4 h-4 animate-spin text-primary-600 dark:text-primary-300 shrink-0' />
        <span>Verificando conexión con el servidor...</span>
      </output>
    )
  }

  return (
    <output
      aria-live='polite'
      className='w-full flex flex-col gap-2.5 p-3.5 rounded-xl bg-primary-50 border border-primary-500/30 text-xs text-foreground shadow-sm'
    >
      <div className='flex items-center justify-between gap-2'>
        <div className='flex items-center gap-2 font-semibold text-primary-600 dark:text-primary-300'>
          <Loader2 className='w-4 h-4 animate-spin shrink-0' />
          <span>Despertando el servidor...</span>
        </div>
        <span className='tabular-nums font-medium text-foreground/75'>
          {elapsedSeconds}s / ~{ESTIMATED_WAKEUP_SECONDS}s
        </span>
      </div>

      <div className='w-full h-1.5 rounded-full bg-surface-border overflow-hidden'>
        <div
          className='h-full rounded-full bg-primary-600 dark:bg-primary-400 transition-all duration-700 ease-out'
          style={{ width: `${progressPercent}%` }}
        />
      </div>

      <p className='text-foreground/75 leading-relaxed'>
        Esta demo usa servidores gratuitos que se pausan cuando no hay uso.
        Puedes completar tus datos mientras termina de iniciar.
      </p>
    </output>
  )
}
