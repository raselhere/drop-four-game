'use client'

import Link from 'next/link'
import { useState } from 'react'
import useSWR from 'swr'
import { Flame, RefreshCw, Trophy } from 'lucide-react'

import { TierBadge } from '@/components/game/tier-badge'
import { useApp } from '@/components/providers/app-provider'
import { Avatar } from '@/components/ui/avatar'
import { useSound } from '@/hooks/use-sound'
import { daysBetween, formatNumber, formatPercent, formatSigned } from '@/lib/format'
import { createClient } from '@/lib/supabase/client'
import type { LeaderboardFilter, LeaderboardRow, Season } from '@/lib/types'
import { cn } from '@/lib/utils'

const FILTERS: Array<{ id: LeaderboardFilter; label: string; caption: string }> = [
  { id: 'global', label: 'All players', caption: 'Everyone ranked by current RP.' },
  { id: 'season', label: 'This season', caption: 'RP earned since the season began.' },
  { id: 'streak', label: 'Win streak', caption: 'Who is hottest right now.' },
]

async function fetchLeaderboard(filter: LeaderboardFilter): Promise<LeaderboardRow[]> {
  const { data, error } = await createClient().rpc('get_leaderboard', { p_filter: filter })
  if (error) throw error
  return (data ?? []) as LeaderboardRow[]
}

function normalizeRow(row: LeaderboardRow): LeaderboardRow {
  return {
    ...row,
    rank: Number(row.rank),
    rp: Number(row.rp),
    points: Number(row.points),
    wins: Number(row.wins),
    losses: Number(row.losses),
    draws: Number(row.draws),
    win_rate: Number(row.win_rate),
    streak: Number(row.streak),
    best_streak: Number(row.best_streak),
  }
}

function PointsLabel({ filter }: { filter: LeaderboardFilter }) {
  return <>{filter === 'season' ? 'Season RP' : 'RP'}</>
}

function pointsText(row: LeaderboardRow, filter: LeaderboardFilter) {
  return filter === 'season' ? formatSigned(row.points) : formatNumber(row.points)
}

function RankBadge({ rank }: { rank: number }) {
  return (
    <span
      className={cn(
        'inline-flex size-8 items-center justify-center rounded-xl font-display text-base font-semibold tabular-nums',
        rank === 1
          ? 'bg-accent/20 text-accent'
          : rank <= 3
            ? 'bg-secondary text-foreground'
            : 'text-muted-foreground',
      )}
    >
      {rank}
    </span>
  )
}

function StreakCell({ streak }: { streak: number }) {
  return (
    <span className="inline-flex items-center gap-1 font-semibold tabular-nums">
      <Flame
        aria-hidden="true"
        className={cn('size-3.5', streak >= 2 ? 'text-primary' : 'text-muted-foreground/50')}
      />
      {streak}
    </span>
  )
}

interface LeaderboardViewProps {
  initialRows: LeaderboardRow[] | null
  initialSeason: Season | null
}

export function LeaderboardView({ initialRows, initialSeason }: LeaderboardViewProps) {
  const { profile } = useApp()
  const { play } = useSound()
  const [filter, setFilter] = useState<LeaderboardFilter>('global')

  const { data, error, mutate } = useSWR<LeaderboardRow[]>(['leaderboard', filter], () =>
    fetchLeaderboard(filter), {
    fallbackData: filter === 'global' && initialRows ? initialRows : undefined,
    refreshInterval: 20_000,
    revalidateOnFocus: true,
  })

  const rows = data ? data.map(normalizeRow) : undefined
  const top50 = rows ? rows.slice(0, 50) : []
  const podium = rows ? rows.slice(0, 3) : []
  const myRow = profile && rows ? (rows.find((row) => row.user_id === profile.id) ?? null) : null
  const showPinned = Boolean(myRow && myRow.rank > 50)
  const daysLeft = initialSeason ? daysBetween(initialSeason.ends_at) : null
  const activeFilter = FILTERS.find((item) => item.id === filter) ?? FILTERS[0]

  return (
    <div className="mx-auto">
      <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="eyebrow">Hall of fame</p>
          <h1 className="mt-1 font-display text-4xl font-semibold tracking-[-0.02em] sm:text-5xl">Leaderboard</h1>
          <p className="mt-2 max-w-md text-sm leading-relaxed text-muted-foreground">
            Every four counts. Filter by overall RP, this season&apos;s race, or the hottest win streaks.
          </p>
        </div>
        {initialSeason ? (
          <div className="glass flex items-center gap-3 rounded-2xl px-4 py-3">
            <span
              aria-hidden="true"
              className="flex size-10 items-center justify-center rounded-xl bg-accent/15 text-accent"
            >
              <Trophy className="size-5" />
            </span>
            <div>
              <p className="text-sm font-semibold">{initialSeason.name}</p>
              <p className="mt-0.5 text-[11px] text-muted-foreground">
                Season {initialSeason.number}
                {daysLeft !== null ? ` · ${daysLeft} ${daysLeft === 1 ? 'day' : 'days'} left` : ''}
              </p>
            </div>
          </div>
        ) : null}
      </div>

      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div
          role="group"
          aria-label="Leaderboard filter"
          className="inline-flex flex-wrap rounded-2xl border border-border/70 bg-card/40 p-1"
        >
          {FILTERS.map((item) => (
            <button
              key={item.id}
              type="button"
              aria-pressed={filter === item.id}
              onClick={() => {
                setFilter(item.id)
                play('click')
              }}
              className={cn(
                'h-9 rounded-xl px-3.5 text-xs font-semibold transition sm:text-sm',
                filter === item.id
                  ? 'bg-secondary text-foreground shadow-[inset_0_1px_0_var(--glass-highlight)]'
                  : 'text-muted-foreground hover:text-foreground',
              )}
            >
              {item.label}
            </button>
          ))}
        </div>
        <p className="text-xs text-muted-foreground">{activeFilter.caption}</p>
      </div>

      {profile ? (
        myRow ? (
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-accent/25 bg-accent/[0.06] px-4 py-3">
            <div className="flex min-w-0 items-center gap-2.5">
              <TierBadge rp={myRow.rp} showLabel={false} size="sm" />
              <p className="truncate text-sm font-semibold">
                You&apos;re ranked <span className="text-accent">#{myRow.rank}</span>
              </p>
              <span className="hidden text-xs text-muted-foreground sm:inline">
                · {pointsText(myRow, filter)} {filter === 'season' ? 'season RP' : 'RP'}
              </span>
            </div>
            <Link href="/profile" className="rounded-lg text-xs font-semibold text-accent hover:underline">
              View profile
            </Link>
          </div>
        ) : (
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-border/70 bg-card/40 px-4 py-3">
            <p className="text-sm leading-relaxed text-muted-foreground">
              {filter === 'season'
                ? "You haven't played a ranked match this season yet. Finish one to enter the race."
                : 'Play a ranked match to enter this board.'}
            </p>
            <Link
              href="/#ranked"
              className="cta-glow inline-flex h-9 items-center rounded-xl bg-primary px-3.5 text-xs font-semibold text-primary-foreground transition hover:brightness-105"
            >
              Find a match
            </Link>
          </div>
        )
      ) : (
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-border/70 bg-card/40 px-4 py-3">
          <p className="text-sm leading-relaxed text-muted-foreground">
            Sign in to claim your spot on the board.
          </p>
          <Link
            href="/auth?next=%2Fleaderboard"
            className="cta-glow inline-flex h-9 items-center rounded-xl bg-primary px-3.5 text-xs font-semibold text-primary-foreground transition hover:brightness-105"
          >
            Sign in
          </Link>
        </div>
      )}

      {!rows && !error ? (
        <div className="glass space-y-3 rounded-[2rem] p-4 sm:p-5" aria-hidden="true">
          {[0, 1, 2, 3, 4, 5, 6].map((item) => (
            <div key={item} className="h-12 animate-pulse rounded-xl bg-secondary/50" />
          ))}
        </div>
      ) : null}

      {error && !rows ? (
        <div className="glass flex flex-col items-center rounded-[2rem] px-6 py-10 text-center">
          <p className="text-sm text-muted-foreground">The leaderboard is taking a breather.</p>
          <button
            type="button"
            onClick={() => void mutate()}
            className="mt-3 inline-flex h-9 items-center gap-1.5 rounded-xl border border-border bg-secondary/60 px-4 text-xs font-semibold transition hover:bg-secondary"
          >
            <RefreshCw aria-hidden="true" className="size-3.5" />
            Try again
          </button>
        </div>
      ) : null}

      {rows && rows.length === 0 ? (
        <div className="glass flex flex-col items-center rounded-[2rem] px-6 py-12 text-center">
          <span
            aria-hidden="true"
            className="flex size-14 items-center justify-center rounded-2xl bg-accent/15 text-accent"
          >
            <Trophy className="size-6" />
          </span>
          <p className="mt-3 font-display text-2xl font-semibold">
            {filter === 'season' ? 'No ranked games yet this season' : 'No players on the board yet'}
          </p>
          <p className="mt-1 max-w-sm text-sm leading-relaxed text-muted-foreground">
            {filter === 'season'
              ? 'Be the first name in the season race. Queue for a ranked match and finish one game.'
              : 'Create an account, queue for a ranked match, and your name will be the first one up here.'}
          </p>
          <Link
            href="/#ranked"
            className="cta-glow mt-4 inline-flex h-10 items-center rounded-xl bg-primary px-4 text-sm font-semibold text-primary-foreground transition hover:brightness-105"
          >
            Find a ranked match
          </Link>
        </div>
      ) : null}

      {rows && rows.length > 0 ? (
        <>
          <div className="mb-4 grid gap-3 md:grid-cols-3">
            {podium.map((row) => {
              const isMe = profile?.id === row.user_id
              return (
                <div
                  key={row.user_id}
                  className={cn(
                    'glass flex items-center gap-3.5 rounded-[1.5rem] p-4',
                    row.rank === 1 && 'border-accent/45 bg-accent/[0.07]',
                    isMe && 'ring-1 ring-accent/50',
                  )}
                >
                  <RankBadge rank={row.rank} />
                  <Avatar name={row.username} color={row.avatar_color} size="lg" />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5">
                      <p className="truncate font-semibold">{row.username}</p>
                      {isMe ? (
                        <span className="shrink-0 rounded-full bg-accent/20 px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-accent">
                          You
                        </span>
                      ) : null}
                    </div>
                    <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted-foreground">
                      <TierBadge rp={row.rp} size="xs" />
                      <span className="font-semibold tabular-nums text-foreground">
                        {pointsText(row, filter)} {filter === 'season' ? 'season RP' : 'RP'}
                      </span>
                    </div>
                  </div>
                </div>
              )
            })}
          </div>

          <div className="glass overflow-hidden rounded-[2rem]">
            <div className="table-scroll overflow-x-auto">
              <table className="w-full text-left text-sm">
                <caption className="sr-only">
                  Top 50 players{filter === 'season' ? ' this season' : filter === 'streak' ? ' by win streak' : ' by RP'}
                </caption>
                <thead>
                  <tr className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                    <th scope="col" className="w-14 py-3 pl-4 pr-2 font-semibold">
                      Rank
                    </th>
                    <th scope="col" className="py-3 pr-3 font-semibold">
                      Player
                    </th>
                    <th scope="col" className="hidden py-3 pr-3 font-semibold md:table-cell">
                      Tier
                    </th>
                    <th scope="col" className="py-3 pr-4 text-right font-semibold">
                      <PointsLabel filter={filter} />
                    </th>
                    <th scope="col" className="hidden py-3 pr-3 font-semibold md:table-cell">
                      W / L / D
                    </th>
                    <th scope="col" className="hidden py-3 pr-3 font-semibold md:table-cell">
                      Win rate
                    </th>
                    <th scope="col" className="hidden py-3 pr-4 font-semibold md:table-cell">
                      Streak
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {top50.map((row) => {
                    const isMe = profile?.id === row.user_id
                    return (
                      <tr
                        key={row.user_id}
                        className={cn('border-t border-border/60', isMe && 'bg-accent/[0.08]')}
                      >
                        <td className="py-3 pl-4 pr-2 align-middle">
                          <RankBadge rank={row.rank} />
                        </td>
                        <td className="py-3 pr-3">
                          <div className="flex min-w-0 items-center gap-2.5">
                            <Avatar name={row.username} color={row.avatar_color} size="sm" />
                            <div className="min-w-0">
                              <div className="flex items-center gap-1.5">
                                <span className="truncate font-semibold">{row.username}</span>
                                {isMe ? (
                                  <span className="shrink-0 rounded-full bg-accent/20 px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-accent">
                                    You
                                  </span>
                                ) : null}
                              </div>
                              <p className="mt-0.5 text-[11px] text-muted-foreground md:hidden">
                                {row.wins}W {row.losses}L {row.draws}D · {formatPercent(row.win_rate)} · streak{' '}
                                {row.streak}
                              </p>
                            </div>
                          </div>
                        </td>
                        <td className="hidden py-3 pr-3 md:table-cell">
                          <TierBadge rp={row.rp} size="sm" />
                        </td>
                        <td className="py-3 pr-4 text-right font-semibold tabular-nums">
                          {pointsText(row, filter)}
                        </td>
                        <td className="hidden py-3 pr-3 text-muted-foreground tabular-nums md:table-cell">
                          {row.wins} / {row.losses} / {row.draws}
                        </td>
                        <td className="hidden py-3 pr-3 tabular-nums md:table-cell">
                          {formatPercent(row.win_rate)}
                        </td>
                        <td className="hidden py-3 pr-4 md:table-cell">
                          <StreakCell streak={row.streak} />
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>

            {showPinned && myRow ? (
              <div className="border-t border-border/70 bg-accent/[0.06] px-4 py-3.5">
                <p className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-accent">
                  Your position
                </p>
                <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
                  <RankBadge rank={myRow.rank} />
                  <div className="flex min-w-0 items-center gap-2.5">
                    <Avatar name={myRow.username} color={myRow.avatar_color} size="sm" />
                    <span className="truncate text-sm font-semibold">{myRow.username}</span>
                  </div>
                  <TierBadge rp={myRow.rp} size="sm" />
                  <span className="text-sm font-semibold tabular-nums">
                    {pointsText(myRow, filter)} {filter === 'season' ? 'season RP' : 'RP'}
                  </span>
                  <span className="text-xs text-muted-foreground tabular-nums">
                    {myRow.wins}W {myRow.losses}L {myRow.draws}D · {formatPercent(myRow.win_rate)}
                  </span>
                  <span className="text-xs text-muted-foreground">
                    Streak <StreakCell streak={myRow.streak} />
                  </span>
                </div>
              </div>
            ) : (
              <p className="border-t border-border/70 px-4 py-3 text-[11px] text-muted-foreground">
                Showing the top {Math.min(50, rows.length)} {filter === 'season' ? 'this season' : 'players'}.
              </p>
            )}
          </div>
        </>
      ) : null}
    </div>
  )
}
