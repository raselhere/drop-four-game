import type { ReactNode } from 'react'
import { Flag, Minus, Star, Trophy } from 'lucide-react'

import { cn } from '@/lib/utils'

type Tone = 'win' | 'lose' | 'draw' | 'neutral'

const TONE_ICON: Record<Tone, typeof Trophy> = {
  win: Trophy,
  lose: Flag,
  draw: Minus,
  neutral: Star,
}

const TONE_STYLES: Record<Tone, string> = {
  win: 'bg-accent/15 text-accent',
  lose: 'bg-primary/15 text-primary',
  draw: 'bg-secondary text-muted-foreground',
  neutral: 'bg-secondary text-foreground',
}

interface ResultOverlayProps {
  title: string
  subtitle?: ReactNode
  eyebrow?: string
  tone?: Tone
  children?: ReactNode
  className?: string
}

/** Glass result card layered over the board when a round ends. */
export function ResultOverlay({ title, subtitle, eyebrow, tone = 'neutral', children, className }: ResultOverlayProps) {
  const Icon = TONE_ICON[tone]

  return (
    <div
      role="dialog"
      aria-label={title}
      className={cn(
        'absolute inset-0 z-20 flex items-center justify-center rounded-[clamp(1.35rem,5vw,2.25rem)] bg-background/55 p-3 backdrop-blur-[6px]',
        className,
      )}
    >
      <div className="rise-in glass-strong w-full max-w-[19rem] rounded-3xl px-5 py-6 text-center">
        <div
          aria-hidden="true"
          className={cn('mx-auto mb-3 flex size-12 items-center justify-center rounded-2xl', TONE_STYLES[tone])}
        >
          <Icon className="size-6" strokeWidth={2.2} />
        </div>
        {eyebrow ? <p className="eyebrow">{eyebrow}</p> : null}
        <h3 className="mt-1 font-display text-[1.85rem] font-semibold leading-[1.05]">{title}</h3>
        {subtitle ? <div className="mt-2 text-sm leading-relaxed text-muted-foreground">{subtitle}</div> : null}
        {children ? <div className="mt-5 flex flex-col gap-2">{children}</div> : null}
      </div>
    </div>
  )
}
