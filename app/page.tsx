import Link from 'next/link'
import { ArrowRight, Bot, Brain, ChevronRight, Users } from 'lucide-react'

import { Board } from '@/components/game/board'
import { HeroChips } from '@/components/lobby/hero-chips'
import { LiveStats } from '@/components/lobby/live-stats'
import { OpenTables } from '@/components/lobby/open-tables'
import { PrivateRoomCard } from '@/components/lobby/private-room-card'
import { RankedCard } from '@/components/lobby/ranked-card'
import { getSessionProfile } from '@/lib/auth'
import { DIFFICULTY_LABELS } from '@/lib/constants'
import { HERO_BOARD, HERO_WINNING_CELLS } from '@/lib/connect4/samples'
import { daysBetween } from '@/lib/format'
import { isDynamicRenderSignal } from '@/lib/next-signals'
import { createClient } from '@/lib/supabase/server'
import type { OpenRoom, PublicStats, Season } from '@/lib/types'
import { cn } from '@/lib/utils'

async function getLobbyData(): Promise<{
  stats: PublicStats | null
  rooms: OpenRoom[] | null
  season: Season | null
}> {
  try {
    const supabase = await createClient()
    const [statsResult, roomsResult, seasonResult] = await Promise.all([
      supabase.rpc('get_public_stats'),
      supabase.rpc('list_open_rooms'),
      supabase
        .from('seasons')
        .select('id, name, number, starts_at, ends_at, is_active')
        .eq('is_active', true)
        .maybeSingle(),
    ])

    return {
      stats: (statsResult.data as PublicStats | null) ?? null,
      rooms: (roomsResult.data as OpenRoom[] | null) ?? [],
      season: (seasonResult.data as Season | null) ?? null,
    }
  } catch (error) {
    if (isDynamicRenderSignal(error)) throw error
    console.error('getLobbyData failed', error)
    return { stats: null, rooms: [], season: null }
  }
}

function AICard({ className }: { className?: string }) {
  return (
    <Link
      href="/play/ai"
      className={cn(
        'glass group relative flex flex-col overflow-hidden rounded-[1.75rem] p-5 transition duration-300 hover:-translate-y-0.5 hover:border-accent/45 sm:p-6',
        className,
      )}
    >
      <div className="flex items-start justify-between gap-4">
        <span
          aria-hidden="true"
          className="flex size-11 items-center justify-center rounded-2xl bg-accent/15 text-accent"
        >
          <Brain className="size-5" strokeWidth={2.1} />
        </span>
        <span className="rounded-full border border-border/70 bg-background/30 px-2.5 py-1 text-[11px] font-semibold text-muted-foreground">
          Solo · Offline
        </span>
      </div>

      <h3 className="mt-4 font-display text-[1.75rem] font-semibold leading-tight">Play vs AI</h3>
      <p className="mt-1.5 text-sm leading-relaxed text-muted-foreground">
        Three opponents, from forgiving to ruthless. Undo a round, choose who opens, and sharpen your fours.
      </p>

      <div className="mt-5 flex flex-1 items-end justify-between gap-3">
        <ul aria-label="AI difficulty levels" className="flex flex-wrap gap-1.5">
          {(['easy', 'medium', 'hard'] as const).map((level) => (
            <li
              key={level}
              className="rounded-full border border-border/70 bg-background/30 px-2.5 py-1 text-[11px] font-semibold text-secondary-foreground"
            >
              {DIFFICULTY_LABELS[level]}
            </li>
          ))}
        </ul>
        <span
          aria-hidden="true"
          className="flex size-10 shrink-0 items-center justify-center rounded-full border border-border bg-secondary/50 text-foreground transition group-hover:translate-x-0.5 group-hover:bg-secondary"
        >
          <ChevronRight className="size-4" />
        </span>
      </div>
    </Link>
  )
}

function LocalCard({ className }: { className?: string }) {
  return (
    <Link
      href="/play/local"
      className={cn(
        'glass group relative flex flex-col overflow-hidden rounded-[1.75rem] p-5 transition duration-300 hover:-translate-y-0.5 hover:border-primary/45 sm:p-6',
        className,
      )}
    >
      <div className="flex items-start justify-between gap-4">
        <span
          aria-hidden="true"
          className="flex size-11 items-center justify-center rounded-2xl bg-primary/15 text-primary"
        >
          <Users className="size-5" strokeWidth={2.1} />
        </span>
        <span className="rounded-full border border-border/70 bg-background/30 px-2.5 py-1 text-[11px] font-semibold text-muted-foreground">
          Local · Two players
        </span>
      </div>

      <h3 className="mt-4 font-display text-[1.75rem] font-semibold leading-tight">Pass &amp; Play</h3>
      <p className="mt-1.5 text-sm leading-relaxed text-muted-foreground">
        One device, two players, zero setup. Pick names, keep score across rounds, and settle it with a one-tap rematch.
      </p>

      <div className="mt-5 flex flex-1 items-end justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <span aria-hidden="true" className="flex items-center -space-x-1.5">
            <span className="disc disc-coral size-7 shadow-md" />
            <span className="disc disc-amber size-7 shadow-md" />
          </span>
          <span className="text-[11px] font-medium text-muted-foreground">Coral starts · Amber answers</span>
        </div>
        <span
          aria-hidden="true"
          className="flex size-10 shrink-0 items-center justify-center rounded-full border border-border bg-secondary/50 text-foreground transition group-hover:translate-x-0.5 group-hover:bg-secondary"
        >
          <ChevronRight className="size-4" />
        </span>
      </div>
    </Link>
  )
}

export default async function HomePage() {
  const [{ profile }, { stats, rooms, season }] = await Promise.all([getSessionProfile(), getLobbyData()])

  const seasonLabel = season?.name ?? 'Ember Season'
  const seasonMeta = season ? `Season ${season.number}` : 'Season 1'
  const daysLeft = season ? daysBetween(season.ends_at) : null

  return (
    <div className="space-y-16 sm:space-y-20 md:space-y-24">
      <section
        aria-labelledby="hero-heading"
        className="grid items-center gap-14 pb-2 md:grid-cols-[1.04fr_0.96fr] md:gap-6 md:pb-4 lg:gap-10"
      >
        <div className="rise-in">
          <p className="inline-flex flex-wrap items-center gap-2 rounded-full border border-border/70 bg-card/40 px-3 py-1.5 text-xs font-medium text-muted-foreground">
            <span className="live-dot" aria-hidden="true" />
            <span className="font-semibold text-foreground">{seasonLabel}</span>
            <span aria-hidden="true">·</span>
            <span>
              {seasonMeta}
              {daysLeft !== null ? ` · ${daysLeft} ${daysLeft === 1 ? 'day' : 'days'} left` : ''}
            </span>
          </p>

          <h1
            id="hero-heading"
            className="mt-5 font-display text-[clamp(2.85rem,6.4vw,4.8rem)] font-semibold leading-[0.93] tracking-[-0.035em]"
          >
            Four in a row,
            <span className="block text-primary">never gets old.</span>
          </h1>

          <p className="mt-5 max-w-lg text-base leading-relaxed text-muted-foreground sm:text-lg">
            A cozy-retro Connect Four table for quick ranked duels, private rooms with friends, and a bot that actually
            makes you think.
          </p>

          <div className="mt-7 flex flex-col gap-3 sm:flex-row sm:items-center">
            <Link
              href="#ranked"
              className="cta-glow inline-flex h-12 items-center justify-center gap-2 rounded-2xl bg-primary px-6 text-sm font-semibold text-primary-foreground transition hover:brightness-105"
            >
              {profile ? 'Find a ranked match' : 'See ranked play'}
              <ArrowRight aria-hidden="true" className="size-4" />
            </Link>
            <Link
              href="/play/ai"
              className="inline-flex h-12 items-center justify-center gap-2 rounded-2xl border border-border bg-secondary/50 px-6 text-sm font-semibold transition hover:bg-secondary"
            >
              <Bot aria-hidden="true" className="size-4" />
              Play the AI
            </Link>
          </div>

          <div className="mt-8 border-t border-border/70 pt-5">
            <LiveStats initialStats={stats} />
          </div>
        </div>

        <div
          className="rise-in relative mx-auto w-full max-w-[min(100%,430px)]"
          style={{ animationDelay: '120ms' }}
        >
          <div className="float-soft relative">
            <Board
              board={HERO_BOARD}
              winningCells={HERO_WINNING_CELLS}
              animateDrops={false}
              ariaLabel="A Drop Four board mid-game: coral has just connected four discs up the fourth column."
            />
            <HeroChips />
          </div>
        </div>
      </section>

      <section aria-labelledby="modes-heading" className="scroll-mt-24">
        <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
          <div>
            <p className="eyebrow">Pick your table</p>
            <h2 id="modes-heading" className="mt-1 font-display text-3xl font-semibold sm:text-4xl">
              Four ways to drop in
            </h2>
          </div>
          <p className="max-w-sm text-sm leading-relaxed text-muted-foreground">
            Same seven-by-six board, different pace. Ranked climbs are live; everything else starts instantly.
          </p>
        </div>

        <div className="grid gap-4 md:grid-cols-5">
          <RankedCard className="md:col-span-3" />
          <PrivateRoomCard className="md:col-span-2" />
          <AICard className="md:col-span-2" />
          <LocalCard className="md:col-span-3" />
        </div>
      </section>

      <OpenTables initialRooms={rooms} />
    </div>
  )
}
