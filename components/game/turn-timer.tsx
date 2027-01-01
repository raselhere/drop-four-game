'use client'

import { useEffect, useRef } from 'react'
import { Timer } from 'lucide-react'

import { useCountdown } from '@/hooks/use-countdown'
import { cn } from '@/lib/utils'

interface TurnTimerProps {
  deadline: string | null
  totalSeconds: number
  skewMs?: number
  active: boolean
  label?: string
  onExpire?: () => void
}

/** Visual countdown bar for the active turn. Fires onExpire once per deadline. */
export function TurnTimer({ deadline, totalSeconds, skewMs = 0, active, label, onExpire }: TurnTimerProps) {
  const { remaining, progress, expired } = useCountdown(deadline, totalSeconds, skewMs)
  const onExpireRef = useRef(onExpire)
  const firedRef = useRef(false)

  useEffect(() => {
    onExpireRef.current = onExpire
  }, [onExpire])

  useEffect(() => {
    firedRef.current = false
  }, [deadline])

  useEffect(() => {
    if (active && deadline && expired && !firedRef.current) {
      firedRef.current = true
      onExpireRef.current?.()
    }
  }, [active, deadline, expired])

  const seconds = Math.max(0, Math.ceil(remaining))
  const low = remaining <= 8

  return (
    <div className="w-full">
      <div className="mb-1.5 flex items-center justify-between gap-3">
        <span className="inline-flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
          <Timer aria-hidden="true" className="size-3.5" />
          {label ?? 'Turn clock'}
        </span>
        <span
          className={cn(
            'text-xs font-semibold tabular-nums',
            low ? 'text-primary' : 'text-foreground',
            expired && 'text-primary',
          )}
        >
          {seconds}s
        </span>
      </div>
      <div
        role="progressbar"
        aria-label={label ?? 'Turn timer'}
        aria-valuemin={0}
        aria-valuemax={totalSeconds}
        aria-valuenow={seconds}
        className="h-2 w-full overflow-hidden rounded-full bg-secondary/80 shadow-[inset_0_1px_2px_rgba(0,0,0,0.35)]"
      >
        <div
          className={cn('h-full rounded-full', low ? 'bg-primary' : 'bg-accent')}
          style={{
            width: `${Math.max(0, Math.min(100, progress * 100))}%`,
            boxShadow: '0 0 14px color-mix(in oklab, currentColor 55%, transparent)',
          }}
        />
      </div>
    </div>
  )
}
