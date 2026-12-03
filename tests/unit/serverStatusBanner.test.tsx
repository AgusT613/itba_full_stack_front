import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import LoginForm from '@/src/components/features/auth/login/loginForm/LoginForm'
import ServerStatusBanner from '@/src/components/shared/serverStatusBanner/ServerStatusBanner'
import { clearServerReadyCache } from '@/src/hooks/useServerWarmup'

describe('ServerStatusBanner component', () => {
  it('displays live wake-up progress banner with elapsed seconds', () => {
    render(
      <ServerStatusBanner
        status='waking'
        elapsedSeconds={24}
        wasWaking
        onRetry={vi.fn()}
      />,
    )

    expect(screen.getByText(/despertando el servidor/i)).toBeInTheDocument()
    expect(screen.getByText('24s / ~60s')).toBeInTheDocument()
    expect(
      screen.getByText(
        /puedes completar tus datos mientras termina de iniciar/i,
      ),
    ).toBeInTheDocument()
  })

  it('displays ready confirmation after waking up', () => {
    render(
      <ServerStatusBanner
        status='ready'
        elapsedSeconds={18}
        wasWaking
        onRetry={vi.fn()}
      />,
    )

    expect(
      screen.getByText(/servidor listo! ya puedes ingresar/i),
    ).toBeInTheDocument()
  })

  it('calls onRetry when retry button is clicked on error state', () => {
    const onRetry = vi.fn()
    render(
      <ServerStatusBanner
        status='error'
        elapsedSeconds={90}
        onRetry={onRetry}
      />,
    )

    fireEvent.click(
      screen.getByRole('button', { name: /reintentar conexión/i }),
    )
    expect(onRetry).toHaveBeenCalledTimes(1)
  })
})

describe('LoginForm warmup integration', () => {
  beforeEach(() => {
    clearServerReadyCache()
    vi.restoreAllMocks()
  })

  afterEach(() => {
    clearServerReadyCache()
  })

  it('disables submit button while server is checking/waking and enables it when ready', async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ status: 'ready' }),
    })
    vi.stubGlobal('fetch', fetchMock)

    render(
      <LoginForm
        formAction={vi.fn(async () => {})}
        success={false}
        message={null}
        formTitle='Iniciar Sesión'
      />,
    )

    await waitFor(() => {
      expect(
        screen.getByRole('button', { name: /iniciar sesión/i }),
      ).toBeEnabled()
    })

    expect(screen.getByText(/servidor conectado y listo/i)).toBeInTheDocument()
    expect(fetchMock).toHaveBeenCalledTimes(1)
  })
})
