import type { Metadata } from 'next'

import { LeaderboardView } from '@/components/leaderboard/leaderboard-view'
import { isDynamicRenderSignal } from '@/lib/next-signals'
import { createClient } from '@/lib/supabase/server'
import type { LeaderboardRow, Season } from '@/lib/types'

export const metadata: Metadata = {
  title: 'Leaderboard',
  description:
    'Drop Four rankings: global RP standings, the current season race, and the hottest active win streaks.',
}

async function getInitialLeaderboard(): Promise<{ season: Season | null; rows: LeaderboardRow[] | null }> {
  try {
    const supabase = await createClient()
    const [seasonResult, rowsResult] = await Promise.all([
      supabase
        .from('seasons')
        .select('id, name, number, starts_at, ends_at, is_active')
        .eq('is_active', true)
        .maybeSingle(),
      supabase.rpc('get_leaderboard', { p_filter: 'global' }),
    ])

    return {
      season: (seasonResult.data as Season | null) ?? null,
      rows: Array.isArray(rowsResult.data) ? (rowsResult.data as LeaderboardRow[]) : null,
    }
  } catch (error) {
    if (isDynamicRenderSignal(error)) throw error
    console.error('getInitialLeaderboard failed', error)
    return { season: null, rows: null }
  }
}

export default async function LeaderboardPage() {
  const { season, rows } = await getInitialLeaderboard()

  return <LeaderboardView initialSeason={season} initialRows={rows} />
}
