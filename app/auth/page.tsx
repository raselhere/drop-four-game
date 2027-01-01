import type { Metadata } from 'next'
import { redirect } from 'next/navigation'
import { Flame, Swords, Trophy } from 'lucide-react'

import { AuthForm } from '@/components/auth/auth-form'
import { TierBadge } from '@/components/game/tier-badge'
import { getSessionProfile } from '@/lib/auth'

export const metadata: Metadata = {
  title: 'Sign In',
  description: 'Create a Drop Four username to save ranked progress, match history, and your place on the season leaderboard.',
}

const FEATURES = [
  {
    icon: Swords,
    title: 'Ranked that counts',
    description: 'ELO-style RP, 30-second turn clocks, and a forfeit penalty that keeps games moving.',
  },
  {
    icon: Trophy,
    title: 'Season leaderboard',
    description: 'Climb the global table, the current-season RP race, or the win-streak board.',
  },
  {
    icon: Flame,
    title: 'Match history and streaks',
    description: 'Every result, opponent, and RP swing is saved to your profile.',
  },
]

export default async function AuthPage({
  searchParams,
}: {
  searchParams: Promise<{ next?: string | string[]; mode?: string | string[] }>
}) {
  const params = await searchParams
  const rawNext = Array.isArray(params.next) ? params.next[0] : params.next
  const next = typeof rawNext === 'string' && rawNext.startsWith('/') && !rawNext.startsWith('//') ? rawNext : '/'
  const rawMode = Array.isArray(params.mode) ? params.mode[0] : params.mode

  const { userId } = await getSessionProfile()
  if (userId) redirect(next)

  return (
    <div className="grid items-center gap-10 py-2 md:grid-cols-[1.02fr_0.98fr] md:gap-8 lg:gap-14">
      <section aria-labelledby="auth-heading" className="rise-in">
        <p className="eyebrow">Accounts</p>
        <h1
          id="auth-heading"
          className="mt-2 font-display text-[clamp(2.5rem,5vw,3.9rem)] font-semibold leading-[0.95] tracking-[-0.03em]"
        >
          Save your streak.
          <span className="block text-accent">Climb the ladder.</span>
        </h1>
        <p className="mt-4 max-w-md text-base leading-relaxed text-muted-foreground">
          Usernames only — no email, no inbox clutter. One name and a password keeps your RP, match history, and seat at
          every table.
        </p>

        <ul className="mt-7 space-y-4">
          {FEATURES.map((feature) => {
            const Icon = feature.icon
            return (
              <li key={feature.title} className="flex gap-3.5">
                <span
                  aria-hidden="true"
                  className="mt-0.5 flex size-10 shrink-0 items-center justify-center rounded-2xl border border-border/70 bg-card/50 text-accent"
                >
                  <Icon className="size-5" strokeWidth={2.1} />
                </span>
                <div>
                  <p className="text-sm font-semibold">{feature.title}</p>
                  <p className="mt-0.5 max-w-sm text-sm leading-relaxed text-muted-foreground">{feature.description}</p>
                </div>
              </li>
            )
          })}
        </ul>

        <div className="mt-8 rounded-2xl border border-border/70 bg-card/35 p-4">
          <p className="eyebrow">Your first rank</p>
          <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1.5">
            <TierBadge rp={1000} size="lg" />
            <span className="text-sm text-muted-foreground">
              Everyone starts at <span className="font-semibold text-foreground">1,000 RP</span> — Gold II, with eight
              tiers of room above.
            </span>
          </div>
        </div>
      </section>

      <div className="rise-in" style={{ animationDelay: '100ms' }}>
        <AuthForm next={next} initialMode={rawMode === 'signup' ? 'signup' : 'signin'} />
      </div>
    </div>
  )
}
