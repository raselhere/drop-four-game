'use client'

import { Clock } from 'lucide-react'

import { TierBadge } from '@/components/game/tier-badge'
import { useApp } from '@/components/providers/app-provider'

/** Real, live info chips floating over the hero board. */
export function HeroChips() {
  const { profile, guest, guestReady } = useApp()

  return (
    <>
      <div className="glass-strong absolute -top-4 right-2 z-10 flex items-center gap-2.5 rounded-2xl px-3 py-2 sm:right-4">
        {profile ? (
          <>
            <TierBadge rp={profile.rp} size="sm" />
            <span className="text-[11px] font-medium text-muted-foreground">{profile.rp} RP</span>
          </>
        ) : (
          <>
            <span className="eyebrow">Guest pass</span>
            <span className="max-w-24 truncate text-xs font-semibold">
              {guestReady ? (guest?.name ?? 'Guest') : 'Guest'}
            </span>
          </>
        )}
      </div>

      <div className="glass-strong absolute -bottom-4 left-2 z-10 flex items-center gap-2 rounded-2xl px-3 py-2 sm:left-4">
        <Clock aria-hidden="true" className="size-3.5 text-accent" />
        <span className="text-[11px] font-semibold">30s turn clock</span>
        <span className="text-[11px] text-muted-foreground">· first to four</span>
      </div>
    </>
  )
}
