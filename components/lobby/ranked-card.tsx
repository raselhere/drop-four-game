'use client'

import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useEffect, useRef, useState } from 'react'
import type { RealtimeChannel } from '@supabase/supabase-js'
import { Swords, X } from 'lucide-react'
import { toast } from 'sonner'

import { TierGlyph, TierIcon } from '@/components/game/tier-badge'
import { useApp } from '@/components/providers/app-provider'
import { Button } from '@/components/ui/button'
import { useSound } from '@/hooks/use-sound'
import { TIERS, getRank } from '@/lib/connect4/ranks'
import { createClient, syncRealtimeAuth } from '@/lib/supabase/client'
import type { FindMatchResult, Profile } from '@/lib/types'
import { cn } from '@/lib/utils'

interface RankedCardProps {
  className?: string
}

function TierLadder({ currentIndex }: { currentIndex: number | null }) {
  return (
    <ol aria-label="Rank ladder from Iron to Legend" className="grid grid-cols-8 gap-1">
      {TIERS.map((tier, index) => {
        const current = currentIndex === index
        return (
          <li
            key={tier.name}
            aria-current={current ? 'step' : undefined}
            className="flex min-w-0 flex-col items-center gap-1 text-center"
          >
            <span
              className={cn(
                'flex h-9 w-full items-center justify-center rounded-xl border transition-colors',
                current ? 'border-accent/60 bg-accent/10' : 'border-transparent bg-background/25',
              )}
            >
              <TierGlyph index={index} size="md" className={cn(!current && 'opacity-55')} />
            </span>
            <span
              className={cn(
                'hidden w-full truncate text-[9px] font-semibold uppercase tracking-wide sm:block',
                current ? 'text-foreground' : 'text-muted-foreground/70',
              )}
            >
              {tier.name}
            </span>
            <span className="sr-only sm:hidden">{tier.name}</span>
          </li>
        )
      })}
    </ol>
  )
}

function RankPanel({ profile }: { profile: Profile }) {
  const rank = getRank(profile.rp)

  return (
    <div className="rounded-2xl border border-border/70 bg-background/30 p-4">
      <div className="flex items-center justify-between gap-3">
        <div className="flex min-w-0 items-center gap-2.5">
          <TierIcon rp={profile.rp} size="lg" />
          <div className="min-w-0">
            <p className={cn('truncate text-sm font-semibold', `tier-${rank.tier.toLowerCase()}`)}>{rank.label}</p>
            <p className="mt-0.5 text-xs text-muted-foreground">
              {rank.toNext > 0 ? `${rank.toNext} RP to ${rank.nextLabel}` : 'Apex of the ladder'}
            </p>
          </div>
        </div>
        <div className="shrink-0 text-right">
          <p className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">RP</p>
          <p className="font-display text-2xl font-semibold leading-none tabular-nums">{profile.rp}</p>
        </div>
      </div>
      <div
        role="progressbar"
        aria-label={`Progress toward ${rank.nextLabel}`}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={Math.round(rank.progress)}
        className="mt-3.5 h-1.5 overflow-hidden rounded-full bg-secondary"
      >
        <div
          className="h-full rounded-full bg-accent"
          style={{ width: `${Math.max(4, Math.min(100, rank.progress))}%` }}
        />
      </div>
    </div>
  )
}

function GuestPrompt() {
  return (
    <div className="rounded-2xl border border-border/70 bg-background/30 p-4">
      <p className="text-sm font-semibold">Ranked needs an account</p>
      <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
        Create a free username to queue live, earn RP every match, and see where you land on the season leaderboard. No
        email required.
      </p>
      <div className="mt-3.5 flex flex-wrap gap-2">
        <Link
          href="/auth?next=%2F"
          className="cta-glow inline-flex h-9 items-center justify-center rounded-xl bg-primary px-4 text-xs font-semibold text-primary-foreground transition hover:brightness-105"
        >
          Sign in
        </Link>
        <Link
          href="/auth?mode=signup&next=%2F"
          className="inline-flex h-9 items-center justify-center rounded-xl border border-border bg-secondary/60 px-4 text-xs font-semibold transition hover:bg-secondary"
        >
          Create account
        </Link>
      </div>
    </div>
  )
}

export function RankedCard({ className }: RankedCardProps) {
  const router = useRouter()
  const { profile } = useApp()
  const { play } = useSound()
  const [searching, setSearching] = useState(false)
  const [queueSize, setQueueSize] = useState(1)
  const [elapsed, setElapsed] = useState(0)

  const foundRef = useRef(false)
  const playRef = useRef(play)
  const userId = profile?.id ?? null
  const rp = profile?.rp ?? 0
  const rank = profile ? getRank(profile.rp) : null

  useEffect(() => {
    playRef.current = play
  }, [play])

  useEffect(() => {
    if (!searching || !userId) return

    const supabase = createClient()
    let cancelled = false
    let tickBusy = false
    let channel: RealtimeChannel | null = null
    foundRef.current = false

    const began = Date.now()
    setElapsed(0)

    const run = async () => {
      if (cancelled || tickBusy) return
      tickBusy = true
      try {
        const { data, error } = await supabase.rpc('find_ranked_match')
        if (cancelled) return
        if (error) throw error

        const result = data as FindMatchResult
        if (!result?.ok) {
          toast.error(result?.message ?? 'Matchmaking is unavailable right now.')
          setSearching(false)
          return
        }
        if (result.matched && result.code) {
          foundRef.current = true
          cancelled = true
          playRef.current('match')
          router.push(`/match/${result.code}`)
          return
        }
        setQueueSize(Math.max(1, result.queue_size ?? 1))
      } catch (error) {
        if (cancelled) return
        console.error('[v0] find_ranked_match failed', error)
        toast.error('Could not reach matchmaking. Check your connection and try again.')
        setSearching(false)
      } finally {
        tickBusy = false
      }
    }

    void run()
    const pollId = window.setInterval(() => void run(), 1800)
    const clockId = window.setInterval(() => setElapsed(Math.floor((Date.now() - began) / 1000)), 300)

    syncRealtimeAuth()
      .then((client) => {
        if (cancelled) return
        channel = client
          .channel(`queue-${userId}`)
          .on(
            'postgres_changes',
            { event: '*', schema: 'public', table: 'matchmaking_queue', filter: `user_id=eq.${userId}` },
            () => void run(),
          )
          .subscribe()
      })
      .catch(() => {
        // Polling continues if the realtime socket cannot connect.
      })

    return () => {
      cancelled = true
      window.clearInterval(pollId)
      window.clearInterval(clockId)
      if (channel) {
        void supabase.removeChannel(channel)
      }
      if (!foundRef.current) {
        void (async () => {
          try {
            await supabase.rpc('leave_queue')
          } catch {
            // Leaving the queue is best-effort; stale rows expire automatically.
          }
        })()
      }
    }
  }, [searching, userId, router])

  const startSearch = () => {
    if (!profile) return
    play('click')
    setQueueSize(1)
    setSearching(true)
  }

  const cancelSearch = () => {
    play('click')
    setSearching(false)
  }

  return (
    <section
      id="ranked"
      aria-labelledby="ranked-heading"
      className={cn('glass relative flex scroll-mt-24 flex-col overflow-hidden rounded-[1.75rem] p-5 sm:p-6', className)}
    >
      <div className="flex items-start justify-between gap-4">
        <span
          aria-hidden="true"
          className="flex size-11 items-center justify-center rounded-2xl bg-primary/15 text-primary"
        >
          <Swords className="size-5" strokeWidth={2.2} />
        </span>
        <span className="inline-flex items-center gap-1.5 rounded-full border border-border/70 bg-background/30 px-2.5 py-1 text-[11px] font-semibold text-muted-foreground">
          <span className="live-dot" />
          Ranked · 1v1
        </span>
      </div>

      <h3 id="ranked-heading" className="mt-4 font-display text-[1.75rem] font-semibold leading-tight">
        Ranked Quick Play
      </h3>
      <p className="mt-1.5 max-w-md text-sm leading-relaxed text-muted-foreground">
        Live matchmaking against players near your RP. Win to climb from Iron to Legend — and beat a higher rank for a
        bigger jump.
      </p>

      <div className="mt-5">{profile ? <RankPanel profile={profile} /> : <GuestPrompt />}</div>

      <div className="mt-4">
        <TierLadder currentIndex={rank?.tierIndex ?? null} />
      </div>

      <div className="mt-5 flex-1" />

      {searching ? (
        <div className="rounded-2xl border border-border/70 bg-background/35 p-3.5" aria-live="polite">
          <div className="flex items-center justify-between gap-3">
            <div className="flex min-w-0 items-center gap-3">
              <span aria-hidden="true" className="flex shrink-0 gap-1">
                {[0, 1, 2].map((index) => (
                  <span
                    key={index}
                    className="size-2 animate-bounce rounded-full bg-accent"
                    style={{ animationDelay: `${index * 120}ms` }}
                  />
                ))}
              </span>
              <div className="min-w-0">
                <p className="truncate text-sm font-semibold">Looking for a rival…</p>
                <p className="mt-0.5 text-xs text-muted-foreground">
                  Near {rp} RP · ±300 · {queueSize} in queue · {elapsed}s
                </p>
              </div>
            </div>
            <Button
              type="button"
              variant="outline"
              onClick={cancelSearch}
              className="h-9 shrink-0 rounded-xl border-border bg-secondary/50 px-3 text-xs"
            >
              <X aria-hidden="true" />
              Cancel
            </Button>
          </div>
        </div>
      ) : profile ? (
        <div className="flex items-center gap-3">
          <Button
            type="button"
            onClick={startSearch}
            className="cta-glow h-11 flex-1 rounded-xl px-5 text-sm font-semibold hover:brightness-105"
          >
            <Swords aria-hidden="true" />
            Find a match
          </Button>
          <span className="hidden text-xs text-muted-foreground sm:block">30s per turn</span>
        </div>
      ) : null}
    </section>
  )
}
