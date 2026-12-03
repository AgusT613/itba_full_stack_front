import { NextResponse } from 'next/server'

export const dynamic = 'force-dynamic'

const HEALTH_TIMEOUT_MS = 4000

export async function GET() {
  const baseUrl = process.env.API_URL?.replace(/\/+$/, '')

  if (!baseUrl) {
    return NextResponse.json(
      { status: 'misconfigured', message: 'API_URL is not configured' },
      { status: 500 },
    )
  }

  try {
    const response = await fetch(`${baseUrl}/api/health`, {
      method: 'GET',
      cache: 'no-store',
      signal: AbortSignal.timeout(HEALTH_TIMEOUT_MS),
    })

    if (!response.ok) {
      return NextResponse.json(
        { status: 'waking' },
        { status: 503, headers: { 'Cache-Control': 'no-store' } },
      )
    }

    const contentType = response.headers.get('content-type') || ''
    if (!contentType.includes('application/json')) {
      return NextResponse.json(
        { status: 'waking' },
        { status: 503, headers: { 'Cache-Control': 'no-store' } },
      )
    }

    const data = (await response.json()) as { status?: string }
    if (data?.status === 'ok') {
      return NextResponse.json(
        { status: 'ready' },
        { status: 200, headers: { 'Cache-Control': 'no-store' } },
      )
    }

    return NextResponse.json(
      { status: 'waking' },
      { status: 503, headers: { 'Cache-Control': 'no-store' } },
    )
  } catch {
    return NextResponse.json(
      { status: 'waking' },
      { status: 503, headers: { 'Cache-Control': 'no-store' } },
    )
  }
}
