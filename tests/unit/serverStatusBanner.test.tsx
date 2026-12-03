import { act, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import LoginForm from '@/src/components/features/auth/login/loginForm/LoginForm'
import ServerStatusBanner from '@/src/components/shared/serverStatusBanner/ServerStatusBanner'
import { clearServerWarmupCaches } from '@/src/hooks/useServerWarmup'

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
    clearServerWarmupCaches()
    vi.restoreAllMocks()
  })

  afterEach(() => {
    vi.useRealTimers()
    clearServerWarmupCaches()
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

  it('preserves elapsed wake-up time across route remounts without immediate duplicate poll', async () => {
    const now = Date.now()
    window.sessionStorage.setItem(
      'itbank_server_waking_since',
      String(now - 22_000),
    )
    window.sessionStorage.setItem(
      'itbank_server_last_poll_at',
      String(now - 1_000),
    )

    const fetchMock = vi.fn().mockResolvedValue({
      ok: false,
      status: 503,
      json: async () => ({ status: 'waking' }),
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
      expect(screen.getByText(/despertando el servidor/i)).toBeInTheDocument()
    })

    expect(screen.getByText(/2[23]s \/ ~60s/)).toBeInTheDocument()
    expect(
      screen.getByRole('button', { name: /esperando servidor/i }),
    ).toBeDisabled()
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('does not trigger an extra immediate poll when transitioning from checking to waking', async () => {
    vi.useFakeTimers()

    let resolveFirstFetch: ((value: unknown) => void) | null = null
    const fetchMock = vi
      .fn()
      .mockImplementationOnce(
        () =>
          new Promise((resolve) => {
            resolveFirstFetch = resolve
          }),
      )
      .mockResolvedValue({
        ok: false,
        status: 503,
        json: async () => ({ status: 'waking' }),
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

    await act(async () => {
      await vi.advanceTimersByTimeAsync(100)
    })
    expect(fetchMock).toHaveBeenCalledTimes(1)

    // Slow threshold (1.5s) switches checking -> waking without re-running the effect
    await act(async () => {
      await vi.advanceTimersByTimeAsync(1600)
    })
    expect(fetchMock).toHaveBeenCalledTimes(1)
    expect(screen.getByText(/despertando el servidor/i)).toBeInTheDocument()

    // Resolve the hanging first request with 503 -> schedules next poll in 5s
    await act(async () => {
      resolveFirstFetch?.({
        ok: false,
        status: 503,
        json: async () => ({ status: 'waking' }),
      })
      await vi.advanceTimersByTimeAsync(100)
    })
    expect(fetchMock).toHaveBeenCalledTimes(1)

    // Advance past 5s poll interval -> second poll fires
    await act(async () => {
      await vi.advanceTimersByTimeAsync(5000)
    })
    expect(fetchMock).toHaveBeenCalledTimes(2)
  })

  it('invalidates cached ready banner when submit detects backend unavailable', async () => {
    window.sessionStorage.setItem(
      'itbank_server_ready_at',
      String(Date.now() - 2_000),
    )

    const fetchMock = vi.fn().mockResolvedValue({
      ok: false,
      status: 503,
      json: async () => ({ status: 'waking' }),
    })
    vi.stubGlobal('fetch', fetchMock)

    render(
      <LoginForm
        formAction={vi.fn(async () => ({ serverUnavailable: true }))}
        success={false}
        message='El servidor no está disponible.'
        formTitle='Iniciar Sesión'
      />,
    )

    await waitFor(() => {
      expect(
        screen.getByText(/servidor conectado y listo/i),
      ).toBeInTheDocument()
    })

    const submitButton = screen.getByRole('button', { name: /iniciar sesión/i })
    fireEvent.click(submitButton)

    await waitFor(() => {
      expect(screen.getByText(/despertando el servidor/i)).toBeInTheDocument()
    })
    expect(
      screen.queryByText(/servidor conectado y listo/i),
    ).not.toBeInTheDocument()
  })
})
