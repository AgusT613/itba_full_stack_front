'use client'

import { useServerWarmup } from '@/src/hooks/useServerWarmup'

export default function ServerWarmupTrigger() {
  useServerWarmup()
  return null
}
