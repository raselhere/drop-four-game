import 'server-only'

import { isDynamicRenderSignal } from '@/lib/next-signals'
import { createClient } from '@/lib/supabase/server'
import type { Profile } from '@/lib/types'

export const PROFILE_COLUMNS =
  'id, username, avatar_color, rp, peak_rp, wins, losses, draws, streak, best_streak, created_at'

/**
 * Reads the signed-in user's profile on the server. Returns nulls for guests
 * and never throws, so public pages still render if auth is unreachable.
 */
export async function getSessionProfile(): Promise<{
  userId: string | null
  profile: Profile | null
}> {
  try {
    const supabase = await createClient()
    const {
      data: { user },
    } = await supabase.auth.getUser()

    if (!user) {
      return { userId: null, profile: null }
    }

    const { data } = await supabase.from('profiles').select(PROFILE_COLUMNS).eq('id', user.id).maybeSingle()

    return { userId: user.id, profile: (data as Profile | null) ?? null }
  } catch (error) {
    // Next signals "this route needs cookies, render it dynamically" by throwing.
    // Let that signal through; only log genuine failures.
    if (isDynamicRenderSignal(error)) throw error
    console.error('getSessionProfile failed', error)
    return { userId: null, profile: null }
  }
}
