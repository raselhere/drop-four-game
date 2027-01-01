'use client'

import { createBrowserClient } from '@supabase/ssr'
import type { SupabaseClient } from '@supabase/supabase-js'

let browserClient: SupabaseClient | null = null

/**
 * Singleton browser client. Created lazily so it is only instantiated in the
 * browser, where cookies are available.
 */
export function createClient(): SupabaseClient {
  if (!browserClient) {
    browserClient = createBrowserClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL!,
      process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
      {
        cookieOptions: { secure: process.env.NODE_ENV === 'production' },
      },
    )
  }
  return browserClient
}

/**
 * Realtime postgres_changes respects RLS, so the socket needs the current
 * access token whenever a user is signed in.
 */
export async function syncRealtimeAuth(): Promise<SupabaseClient> {
  const supabase = createClient()
  try {
    const { data } = await supabase.auth.getSession()
    if (data.session?.access_token) {
      await supabase.realtime.setAuth(data.session.access_token)
    }
  } catch {
    // A guest socket still works for public tables; nothing to recover here.
  }
  return supabase
}
