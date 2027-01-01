import type { Metadata } from 'next'
import Link from 'next/link'
import { redirect } from 'next/navigation'
import { Flame, Trophy } from 'lucide-react'

import { TierBadge } from '@/components/game/tier-badge'
import { AvatarPicker } from '@/components/profile/avatar-picker'
import { SignOutButton } from '@/components/profile/sign-out-button'
import { Avatar } from '@/components/ui/avatar'
import { getSessionProfile } from '@/lib/auth'
import { getRank } from '@/lib/connect4/ranks'
import { formatDate, formatNumber, formatPercent, formatSigned } from '@/lib/format'
import { isDynamicRenderSignal } from '@/lib/next-signals'
import { createClient } from '@/lib/supabase/server'
import type { MatchHistoryRow } from '@/lib/types'
import { cn } from '@/lib/utils'

export const metadata: Metadata = {
  title: 'Profile',
  description: 'Your Drop Four rank, RP progress, win record, streaks, and recent match history.',
}

type Outcome = 'win' | 'loss' | 'draw'

function outcomeFor(row: MatchHistoryRow, userId: string): Outcome {
  if (row.result === 'draw') return 'draw'
  const mySide = row.player1_id === userId ? 'p1' : 'p2'
  return row.result === mySide ? 'win' : 'loss'
}

function reasonTitle(reason: MatchHistoryRow['win_reason']) {
  if (reason === 'timeout') return 'Decided on the turn clock'
  if (reason === 'resign') return 'Won by resignation'
  if (reason === 'connect4') return 'Connected four'
  return undefined
}

const OUTCOME_PILL: Record<Outcome, string> = {
  win: 'bg-accent/15 text-accent',
  loss: 'bg-primary/15 text-primary',
  draw: 'bg-secondary text-secondary-foreground',
}

const OUTCOME_LABEL: Record<Outcome, string> = {
  win: 'Win',
  loss: 'Loss',
  draw: 'Draw',
}

export default async function ProfilePage() {
  const { userId, profile } = await getSessionProfile()

  if (!userId) {
    redirect('/auth?next=/profile')
  }

  if (!profile) {
    return (
      <div className="glass mx-auto max-w-md rounded-[2rem] p-8 text-center">
        <h1 className="font-display text-3xl font-semibold">We couldn&apos;t load your profile.</h1>
        <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
          Your session is active, but the player card is missing. Sign out and back in to rebuild it.
        </p>
        <div className="mt-5 flex justify-center">
          <SignOutButton />
        </div>
      </div>
    )
  }

  let matches: MatchHistoryRow[] = []
  try {
    const supabase = await createClient()
    const { data, error } = await supabase
      .from('matches')
      .select(
        'id, code, mode, player1_id, player2_id, player1_name, player2_name, player1_avatar, player2_avatar, player1_rp, player2_rp, result, win_reason, p1_rp_delta, p2_rp_delta, finished_at, created_at',
      )
      .or(`player1_id.eq.${userId},player2_id.eq.${userId}`)
      .eq('status', 'finished')
      .order('finished_at', { ascending: false })
      .limit(15)

    if (error) {
      console.error('profile match history query failed', error.message)
    }
    matches = (data as MatchHistoryRow[] | null) ?? []
  } catch (error) {
    if (isDynamicRenderSignal(error)) throw error
    console.error('profile match history query failed', error)
  }

  const rank = getRank(profile.rp)
  const totalGames = profile.wins + profile.losses + profile.draws
  const winRate = totalGames > 0 ? (profile.wins / totalGames) * 100 : 0
  const recentForm = matches.slice(0, 5).map((row) => outcomeFor(row, userId))

  const statTiles: Array<{ label: string; value: string; className?: string; icon?: typeof Flame }> = [
    { label: 'Wins', value: formatNumber(profile.wins), className: 'text-accent' },
    { label: 'Losses', value: formatNumber(profile.losses), className: 'text-primary' },
    { label: 'Draws', value: formatNumber(profile.draws) },
    { label: 'Win rate', value: totalGames > 0 ? formatPercent(winRate) : '—' },
    { label: 'Current streak', value: formatNumber(profile.streak), icon: Flame },
    { label: 'Best streak', value: formatNumber(profile.best_streak), icon: Trophy },
  ]

  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="eyebrow">Your season</p>
          <h1 className="mt-1 font-display text-4xl font-semibold tracking-[-0.02em] sm:text-5xl">Profile</h1>
        </div>
        <p className="max-w-sm text-sm leading-relaxed text-muted-foreground">
          Every drop, rank, and result — all in one place.
        </p>
      </header>

      <div className="grid items-start gap-4 lg:grid-cols-[1.15fr_0.85fr]">
        <section aria-label="Player card" className="glass relative overflow-hidden rounded-[2rem] p-6 sm:p-7">
          <div className="flex flex-col gap-5 sm:flex-row sm:items-center">
            <Avatar
              name={profile.username}
              color={profile.avatar_color}
              size="2xl"
              className="ring-4 ring-background/50"
            />
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1.5">
                <h2 className="font-display text-3xl font-semibold leading-none sm:text-4xl">{profile.username}</h2>
                <TierBadge rp={profile.rp} size="md" />
              </div>
              <p className="mt-2.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-muted-foreground">
                <span>Joined {formatDate(profile.created_at)}</span>
                <span aria-hidden="true">·</span>
                <span>
                  {formatNumber(totalGames)} ranked {totalGames === 1 ? 'game' : 'games'}
                </span>
                <span aria-hidden="true">·</span>
                <span>Peak {formatNumber(profile.peak_rp)} RP</span>
              </p>

              <div className="mt-5 max-w-md">
                <div className="flex items-center justify-between gap-3 text-xs">
                  <span className="font-semibold tabular-nums">{formatNumber(profile.rp)} RP</span>
                  <span className="text-muted-foreground">
                    {rank.toNext > 0 ? `${formatNumber(rank.toNext)} RP to ${rank.nextLabel}` : 'Apex of the ladder'}
                  </span>
                </div>
                <div
                  role="progressbar"
                  aria-label={`Progress toward ${rank.nextLabel}`}
                  aria-valuemin={0}
                  aria-valuemax={100}
                  aria-valuenow={Math.round(rank.progress)}
                  className="mt-1.5 h-2 overflow-hidden rounded-full bg-secondary shadow-[inset_0_1px_2px_rgba(0,0,0,0.3)]"
                >
                  <div
                    className="h-full rounded-full bg-accent"
                    style={{ width: `${Math.max(4, Math.min(100, rank.progress))}%` }}
                  />
                </div>
                <div className="mt-1.5 flex items-center justify-between text-[11px] text-muted-foreground">
                  <span>{rank.label}</span>
                  <span>{rank.isMax ? 'Legend apex' : rank.nextLabel}</span>
                </div>
              </div>

              <div className="mt-4 flex flex-wrap items-center gap-2">
                <span className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                  Last five
                </span>
                {recentForm.length > 0 ? (
                  recentForm.map((outcome, index) => (
                    <span
                      key={index}
                      title={OUTCOME_LABEL[outcome]}
                      className={cn(
                        'inline-flex size-6 items-center justify-center rounded-full text-[10px] font-bold',
                        OUTCOME_PILL[outcome],
                      )}
                    >
                      {OUTCOME_LABEL[outcome].charAt(0)}
                    </span>
                  ))
                ) : (
                  <span className="text-[11px] text-muted-foreground">No completed games yet.</span>
                )}
              </div>
            </div>
          </div>

          <div className="mt-6 flex flex-wrap items-center justify-between gap-4 border-t border-border/70 pt-5">
            <AvatarPicker current={profile.avatar_color} />
            <SignOutButton />
          </div>
        </section>

        <div>
          <dl className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-2 xl:grid-cols-3">
            {statTiles.map((tile) => {
              const Icon = tile.icon
              return (
                <div key={tile.label} className="glass rounded-2xl p-4">
                  <dt className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                    {Icon ? <Icon aria-hidden="true" className="size-3.5" /> : null}
                    {tile.label}
                  </dt>
                  <dd
                    className={cn(
                      'mt-2 font-display text-3xl font-semibold leading-none tabular-nums',
                      tile.className,
                    )}
                  >
                    {tile.value}
                  </dd>
                </div>
              )
            })}
          </dl>
          <p className="mt-3 text-[11px] leading-relaxed text-muted-foreground">
            Ranked record only — private tables appear in your history but never change RP, wins, or streaks.
          </p>
        </div>
      </div>

      <section aria-labelledby="history-heading" className="glass rounded-[2rem] p-5 sm:p-6">
        <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
          <div>
            <p className="eyebrow">Recent results</p>
            <h2 id="history-heading" className="mt-1 font-display text-3xl font-semibold">
              Match history
            </h2>
          </div>
          <p className="text-xs text-muted-foreground">
            {matches.length > 0 ? `Last ${matches.length} finished ${matches.length === 1 ? 'game' : 'games'}` : 'Nothing on the books yet'}
          </p>
        </div>

        {matches.length === 0 ? (
          <div className="flex flex-col items-center rounded-3xl border border-dashed border-border bg-card/25 px-6 py-10 text-center">
            <span
              aria-hidden="true"
              className="flex size-12 items-center justify-center rounded-2xl bg-secondary text-muted-foreground"
            >
              <Trophy className="size-5" />
            </span>
            <p className="mt-3 font-display text-2xl font-semibold">No matches on the books yet</p>
            <p className="mt-1 max-w-sm text-sm leading-relaxed text-muted-foreground">
              Play a ranked duel or open a private table, and every result will land right here.
            </p>
            <div className="mt-4 flex flex-wrap justify-center gap-2">
              <Link
                href="/#ranked"
                className="cta-glow inline-flex h-10 items-center rounded-xl bg-primary px-4 text-sm font-semibold text-primary-foreground transition hover:brightness-105"
              >
                Find a ranked match
              </Link>
              <Link
                href="/#private"
                className="inline-flex h-10 items-center rounded-xl border border-border bg-secondary/50 px-4 text-sm font-semibold transition hover:bg-secondary"
              >
                Open a private table
              </Link>
            </div>
          </div>
        ) : (
          <div className="table-scroll overflow-x-auto">
            <table className="w-full text-left text-sm">
              <caption className="sr-only">Your last {matches.length} finished matches</caption>
              <thead>
                <tr className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                  <th scope="col" className="py-2 pr-3 font-semibold">
                    Result
                  </th>
                  <th scope="col" className="py-2 pr-3 font-semibold">
                    Opponent
                  </th>
                  <th scope="col" className="hidden py-2 pr-3 font-semibold sm:table-cell">
                    Mode
                  </th>
                  <th scope="col" className="py-2 pr-3 text-right font-semibold">
                    RP
                  </th>
                  <th scope="col" className="hidden py-2 text-right font-semibold sm:table-cell">
                    Played
                  </th>
                </tr>
              </thead>
              <tbody>
                {matches.map((row) => {
                  const isP1 = row.player1_id === userId
                  const outcome = outcomeFor(row, userId)
                  const opponentName = isP1 ? (row.player2_name ?? 'Opponent') : row.player1_name
                  const opponentAvatar = isP1 ? row.player2_avatar : row.player1_avatar
                  const delta = row.mode === 'ranked' ? (isP1 ? row.p1_rp_delta : row.p2_rp_delta) : null
                  const playedAt = row.finished_at ?? row.created_at
                  return (
                    <tr key={row.id} className="border-t border-border/60">
                      <td className="py-3 pr-3 align-middle">
                        <span
                          title={reasonTitle(row.win_reason)}
                          className={cn(
                            'inline-flex items-center rounded-full px-2.5 py-1 text-[11px] font-semibold',
                            OUTCOME_PILL[outcome],
                          )}
                        >
                          {OUTCOME_LABEL[outcome]}
                        </span>
                      </td>
                      <td className="py-3 pr-3">
                        <div className="flex min-w-0 items-center gap-2.5">
                          <Avatar name={opponentName} color={opponentAvatar} size="sm" />
                          <div className="min-w-0">
                            <p className="truncate font-medium">{opponentName}</p>
                            <p className="mt-0.5 text-[11px] text-muted-foreground sm:hidden">
                              {row.mode === 'ranked' ? 'Ranked' : 'Private'} · {formatDate(playedAt)}
                            </p>
                          </div>
                        </div>
                      </td>
                      <td className="hidden py-3 pr-3 sm:table-cell">
                        <span className="text-xs text-muted-foreground">
                          {row.mode === 'ranked' ? 'Ranked' : 'Private'}
                        </span>
                      </td>
                      <td className="py-3 pr-3 text-right font-semibold tabular-nums">
                        {delta === null ? (
                          <span className="text-muted-foreground">—</span>
                        ) : (
                          <span
                            className={cn(
                              delta > 0 ? 'text-accent' : delta < 0 ? 'text-primary' : 'text-muted-foreground',
                            )}
                          >
                            {formatSigned(delta)}
                          </span>
                        )}
                      </td>
                      <td className="hidden py-3 text-right text-xs text-muted-foreground sm:table-cell">
                        {formatDate(playedAt)}
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  )
}
