'use client'

import { useEffect, useState } from 'react'

export interface CountdownState {
  remaining: number
  progress: number
  expired: boolean
}

/**
 * Ticks a deadline down at 10fps. `skewMs` is the difference between server
 * time and local time (serverNow - Date.now()). Renders a safe full bar before
 * the first client tick so SSR and hydration match.
 */
export function useCountdown(deadlineIso: string | null, totalSeconds: number, skewMs = 0): CountdownState {
  const [now, setNow] = useState<number | null>(null)

  useEffect(() => {
    if (!deadlineIso) {
      setNow(null)
      return
    }
    setNow(Date.now())
    const timer = window.setInterval(() => setNow(Date.now()), 100)
    return () => window.clearInterval(timer)
  }, [deadlineIso])

  if (!deadlineIso || now === null) {
    return { remaining: totalSeconds, progress: 1, expired: false }
  }

  const deadline = new Date(deadlineIso).getTime()
  const remainingMs = Math.max(0, deadline - (now + skewMs))
  const totalMs = Math.max(1, totalSeconds * 1000)

  return {
    remaining: remainingMs / 1000,
    progress: Math.min(1, remainingMs / totalMs),
    expired: remainingMs <= 0,
  }
}
