'use client'

import ServerStatusBanner from '@/src/components/shared/serverStatusBanner/ServerStatusBanner'
import { useServerWarmup } from '@/src/hooks/useServerWarmup'
import FormMessage from '../formMessage/FormMessage'

type FormActionResult = { serverUnavailable?: boolean }

interface ILoginForm {
  formAction: (
    formData: FormData,
  ) => Promise<FormActionResult | undefined> | Promise<void>
  success: boolean | null
  message: string | null
  formTitle: string
}

export default function LoginForm({
  formAction,
  success,
  message,
  formTitle,
}: ILoginForm) {
  const { status, elapsedSeconds, wasWaking, retry, reportServerUnavailable } =
    useServerWarmup()
  const isWaitingForServer = status === 'checking' || status === 'waking'

  const handleAction = async (formData: FormData) => {
    const result = await formAction(formData)
    if (result && 'serverUnavailable' in result && result.serverUnavailable) {
      reportServerUnavailable()
    }
  }

  return (
    <div className='w-full max-w-sm mx-auto flex flex-col gap-4'>
      <ServerStatusBanner
        status={status}
        elapsedSeconds={elapsedSeconds}
        wasWaking={wasWaking}
        onRetry={retry}
      />

      <form action={handleAction} className='flex flex-col gap-5'>
        <div className='flex flex-col gap-1.5'>
          <label
            className='text-sm font-medium text-foreground/90'
            htmlFor='username'
          >
            Nombre de usuario
          </label>
          <input
            className='w-full h-11 px-3 rounded-md bg-surface-card border border-surface-border focus:ring-2 focus:ring-primary-500 focus:outline-none text-foreground text-base placeholder:text-foreground/40 transition-colors shadow-sm'
            id='username'
            name='username'
            type='text'
            placeholder='agus123'
          />
        </div>

        <div className='flex flex-col gap-1.5'>
          <label
            className='text-sm font-medium text-foreground/90'
            htmlFor='password'
          >
            Contraseña
          </label>
          <input
            className='w-full h-11 px-3 rounded-md bg-surface-card border border-surface-border focus:ring-2 focus:ring-primary-500 focus:outline-none text-foreground text-base placeholder:text-foreground/40 transition-colors shadow-sm'
            id='password'
            name='password'
            type='password'
            placeholder='123'
          />
        </div>

        <input
          className='w-full cursor-pointer uppercase font-semibold text-sm py-3 px-4 rounded-md bg-primary-600 hover:bg-primary-700 text-white transition-colors disabled:opacity-50 disabled:cursor-not-allowed shadow-md mt-2'
          type='submit'
          value={isWaitingForServer ? 'Esperando servidor...' : formTitle}
          disabled={Boolean(success) || isWaitingForServer}
        />
      </form>
      <FormMessage message={message} success={Boolean(success)} />
    </div>
  )
}
