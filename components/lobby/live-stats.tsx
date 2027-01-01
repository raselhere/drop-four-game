'use client'

import useSWR from 'swr'

import { createClient } from '@/lib/supabase/client'
import { formatNumber } from '@/lib/format'
import type { PublicStats } from '@/lib/types'

async function fetchStats(): Promise<PublicStats> {
  const { data, error } = await createClient().rpc('get_public_stats')
  if (error) throw error
  return data as PublicStats
}

function Stat({ label, value, live = false }: { label: string; value: number | null; live?: boolean }) {
  return (
    <div className="flex items-baseline gap-2">
      <dt className="order-2 text-xs font-medium text-muted-foreground">{label}</dt>
      <dd className="order-1 flex items-center gap-1.5 font-display text-2xl font-semibold leading-none tabular-nums">
        {live && value ? <span aria-hidden="true" className="live-dot" /> : null}
        {value === null ? '—' : formatNumber(value)}
      </dd>
    </div>
  )
}

export function LiveStats({ initialStats }: { initialStats: PublicStats | null }) {
  const { data } = useSWR<PublicStats>('public-stats', fetchStats, {
    fallbackData: initialStats ?? undefined,
    refreshInterval: 8000,
    revalidateOnFocus: true,
  })

  return (
    <dl aria-label="Live lobby stats" className="flex flex-wrap items-center gap-x-7 gap-y-3">
      <Stat label="players" value={data ? data.players : null} />
      <Stat label="games today" value={data ? data.games_today : null} />
      <Stat label="searching now" value={data ? data.queued : null} live />
    </dl>
  )
}
