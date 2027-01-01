'use client'

import Link from 'next/link'
import { useEffect, useState } from 'react'
import useSWR from 'swr'
import { ArrowRight, Clock, Users } from 'lucide-react'

import { TierBadge } from '@/components/game/tier-badge'
import { Avatar } from '@/components/ui/avatar'
import { timeAgo } from '@/lib/format'
import { createClient } from '@/lib/supabase/client'
import type { OpenRoom } from '@/lib/types'

async function fetchOpenRooms(): Promise<OpenRoom[]> {
  const { data, error } = await createClient().rpc('list_open_rooms')
  if (error) throw error
  return (data ?? []) as OpenRoom[]
}

export function OpenTables({ initialRooms }: { initialRooms: OpenRoom[] | null }) {
  const { data: rooms, error, mutate } = useSWR<OpenRoom[]>('open-tables', fetchOpenRooms, {
    fallbackData: initialRooms ?? undefined,
    refreshInterval: 6000,
    revalidateOnFocus: true,
  })
  const [now, setNow] = useState<number | null>(null)

  useEffect(() => {
    setNow(Date.now())
    const timer = window.setInterval(() => setNow(Date.now()), 30_000)
    return () => window.clearInterval(timer)
  }, [])

  const list = rooms ?? []

  return (
    <section aria-labelledby="open-tables-heading">
      <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="eyebrow">Live lobby</p>
          <h2 id="open-tables-heading" className="mt-1 font-display text-3xl font-semibold sm:text-4xl">
            Open tables
          </h2>
        </div>
        <p className="text-sm text-muted-foreground">Private rooms waiting for one more player.</p>
      </div>

      {error && !rooms ? (
        <div className="glass flex flex-col items-center gap-3 rounded-3xl px-6 py-10 text-center">
          <p className="text-sm text-muted-foreground">Open tables are taking a breather.</p>
          <button
            type="button"
            onClick={() => void mutate()}
            className="inline-flex h-9 items-center rounded-xl border border-border bg-secondary/60 px-4 text-xs font-semibold transition hover:bg-secondary"
          >
            Try again
          </button>
        </div>
      ) : !rooms ? (
        <div className="grid gap-3 md:grid-cols-2" aria-hidden="true">
          {[0, 1].map((index) => (
            <div key={index} className="glass h-[4.5rem] animate-pulse rounded-2xl opacity-60" />
          ))}
        </div>
      ) : list.length === 0 ? (
        <div className="flex flex-col items-center rounded-3xl border border-dashed border-border bg-card/25 px-6 py-10 text-center">
          <span className="flex size-12 items-center justify-center rounded-2xl bg-secondary text-muted-foreground">
            <Users aria-hidden="true" className="size-5" />
          </span>
          <p className="mt-3 font-display text-xl font-semibold">The lobby is quiet right now</p>
          <p className="mt-1 max-w-sm text-sm leading-relaxed text-muted-foreground">
            Open a table, share the six-character code, and your rival will show up here.
          </p>
          <Link
            href="#private"
            className="mt-4 inline-flex h-10 items-center gap-1.5 rounded-xl border border-border bg-secondary/60 px-4 text-sm font-semibold transition hover:bg-secondary"
          >
            Open a table
            <ArrowRight aria-hidden="true" className="size-4" />
          </Link>
        </div>
      ) : (
        <ul className="grid gap-3 md:grid-cols-2">
          {list.map((room) => (
            <li key={room.code}>
              <div className="glass flex items-center gap-3 rounded-2xl px-3 py-2.5 transition hover:border-primary/40 sm:px-4">
                <Avatar name={room.host_name} color={room.host_avatar} size="sm" />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-semibold">{room.host_name}</p>
                  <p className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-muted-foreground">
                    <TierBadge rp={room.host_rp} size="xs" />
                    <span aria-hidden="true" className="text-border">
                      /
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <Clock aria-hidden="true" className="size-3" />
                      {now ? timeAgo(room.created_at, now) : 'just now'}
                    </span>
                  </p>
                </div>
                <span className="hidden rounded-lg border border-border bg-background/40 px-2 py-1 text-xs font-semibold tracking-[0.18em] text-muted-foreground sm:inline">
                  {room.code}
                </span>
                <Link
                  href={`/match/${room.code}`}
                  className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-xl bg-secondary px-3.5 text-xs font-semibold text-secondary-foreground transition hover:bg-secondary/80"
                  aria-label={`Join ${room.host_name}'s table ${room.code}`}
                >
                  Join
                  <ArrowRight aria-hidden="true" className="size-3.5" />
                </Link>
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}
