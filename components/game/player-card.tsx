import type { ReactNode } from 'react'

import { Avatar } from '@/components/ui/avatar'
import type { AvatarColor, Seat } from '@/lib/types'
import { cn } from '@/lib/utils'

export interface EmoteBubble {
  text: string
  id: number
}

interface PlayerCardProps {
  name: string
  seat: Seat
  avatarColor?: AvatarColor | null
  subtitle?: ReactNode
  active?: boolean
  you?: boolean
  trailing?: ReactNode
  emote?: EmoteBubble | null
  className?: string
}

/** Seat-aware player strip used by online, AI and pass-and-play screens. */
export function PlayerCard({
  name,
  seat,
  avatarColor,
  subtitle,
  active = false,
  you = false,
  trailing,
  emote,
  className,
}: PlayerCardProps) {
  const seatColor = seat === 1 ? 'var(--coral)' : 'var(--amber)'

  return (
    <div
      className={cn(
        'relative flex min-w-0 items-center gap-3 rounded-2xl border px-3 py-2.5 transition-colors duration-200',
        active
          ? 'border-[color:var(--seat-color)] bg-secondary/70 shadow-[0_0_26px_-12px_var(--seat-color)]'
          : 'border-border/70 bg-card/40',
        className,
      )}
      style={{ '--seat-color': seatColor } as React.CSSProperties}
    >
      <div className="relative shrink-0">
        <Avatar name={name} color={avatarColor ?? (seat === 1 ? 'coral' : 'amber')} size="md" />
        <span
          aria-hidden="true"
          className="absolute -bottom-0.5 -right-0.5 size-3.5 rounded-full border-2 border-card"
          style={{ backgroundColor: seatColor }}
        />
      </div>

      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-2">
          <p className="truncate text-sm font-semibold leading-tight">{name}</p>
          {you ? (
            <span className="shrink-0 rounded-full bg-accent/15 px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-accent">
              You
            </span>
          ) : null}
        </div>
        {subtitle ? (
          <div className="mt-0.5 flex items-center gap-1.5 truncate text-xs text-muted-foreground">{subtitle}</div>
        ) : null}
      </div>

      {trailing ? <div className="shrink-0 text-right">{trailing}</div> : null}

      {emote ? (
        <div
          key={emote.id}
          role="status"
          className="emote-bubble pointer-events-none absolute -top-3 right-3 z-10 rounded-2xl rounded-br-sm border border-border bg-popover px-2.5 py-1 text-xs font-semibold text-popover-foreground shadow-lg"
        >
          {emote.text}
        </div>
      ) : null}
    </div>
  )
}
