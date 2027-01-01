'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { useEffect, useState } from 'react'
import {
  Gamepad2,
  Home,
  LogIn,
  Moon,
  Pencil,
  Sun,
  Trophy,
  User,
  Volume2,
  VolumeX,
  type LucideIcon,
} from 'lucide-react'

import { TierIcon } from '@/components/game/tier-badge'
import { Logo } from '@/components/layout/logo'
import { useApp } from '@/components/providers/app-provider'
import { Avatar } from '@/components/ui/avatar'
import { useSound } from '@/hooks/use-sound'
import { THEME_STORAGE_KEY } from '@/lib/constants'
import { getRank } from '@/lib/connect4/ranks'
import { cn } from '@/lib/utils'

type ThemeName = 'dark' | 'light' | 'arcade'

const THEME_ORDER: ThemeName[] = ['dark', 'light', 'arcade']

const THEME_META: Record<ThemeName, { label: string; icon: LucideIcon }> = {
  dark: { label: 'Dark', icon: Moon },
  light: { label: 'Light', icon: Sun },
  arcade: { label: 'Retro Arcade', icon: Gamepad2 },
}

const NAV_ITEMS: Array<{ href: string; label: string; icon: LucideIcon; isActive: (path: string) => boolean }> = [
  {
    href: '/',
    label: 'Play',
    icon: Home,
    isActive: (path) => path === '/' || path.startsWith('/match') || path.startsWith('/play'),
  },
  { href: '/leaderboard', label: 'Leaderboard', icon: Trophy, isActive: (path) => path.startsWith('/leaderboard') },
  { href: '/profile', label: 'Profile', icon: User, isActive: (path) => path.startsWith('/profile') },
]

const ICON_BUTTON =
  'inline-flex size-9 items-center justify-center rounded-full border border-border bg-secondary/40 text-muted-foreground transition hover:bg-secondary hover:text-foreground'

function applyTheme(theme: ThemeName) {
  const root = document.documentElement
  root.classList.remove('dark', 'light', 'arcade')
  root.classList.add(theme)
  try {
    window.localStorage.setItem(THEME_STORAGE_KEY, theme)
  } catch {
    // Theme still changes for this visit if storage is blocked.
  }
}

export function Header() {
  const pathname = usePathname()
  const { profile, guest, openGuestDialog } = useApp()
  const { muted, toggleMuted, play } = useSound()
  const [theme, setTheme] = useState<ThemeName>('dark')

  useEffect(() => {
    const root = document.documentElement
    const active = THEME_ORDER.find((name) => root.classList.contains(name))
    if (active) setTheme(active)
  }, [])

  const activeTheme = THEME_META[theme]
  const nextTheme = THEME_ORDER[(THEME_ORDER.indexOf(theme) + 1) % THEME_ORDER.length]
  const ActiveThemeIcon = activeTheme.icon
  const rank = profile ? getRank(profile.rp) : null
  const authNext = pathname.startsWith('/match') || pathname.startsWith('/auth') ? '/' : pathname || '/'

  const handleThemeToggle = () => {
    const next = THEME_ORDER[(THEME_ORDER.indexOf(theme) + 1) % THEME_ORDER.length]
    applyTheme(next)
    setTheme(next)
    play('click')
  }

  return (
    <header className="sticky top-0 z-40 border-b border-border/70 bg-background/70 backdrop-blur-xl">
      <div className="mx-auto flex h-16 max-w-6xl items-center gap-1.5 px-3 sm:gap-3 sm:px-6">
        <Logo />

        <nav aria-label="Primary" className="ml-1 hidden items-center gap-1 md:flex">
          {NAV_ITEMS.map((item) => {
            const active = item.isActive(pathname)
            return (
              <Link
                key={item.href}
                href={item.href}
                aria-current={active ? 'page' : undefined}
                onClick={() => play('click')}
                className={cn(
                  'inline-flex h-9 items-center rounded-full px-3.5 text-sm font-medium transition',
                  active
                    ? 'bg-secondary/80 text-foreground shadow-[inset_0_1px_0_var(--glass-highlight)]'
                    : 'text-muted-foreground hover:bg-secondary/50 hover:text-foreground',
                )}
              >
                {item.label}
              </Link>
            )
          })}
        </nav>

        <div className="ml-auto flex shrink-0 items-center gap-1 sm:gap-2">
          {profile && rank ? (
            <Link
              href="/profile"
              onClick={() => play('click')}
              className="group inline-flex h-9 shrink-0 items-center gap-2 rounded-full border border-border bg-secondary/40 p-0.5 pr-0.5 transition hover:bg-secondary/70 sm:h-10 sm:p-1 sm:pr-3.5"
              aria-label={`${profile.username}, ${rank.label}, ${profile.rp} RP. Open profile`}
            >
              <Avatar name={profile.username} color={profile.avatar_color} size="sm" />
              <span className="hidden min-w-0 flex-col justify-center leading-tight sm:flex">
                <span className="max-w-28 truncate text-[0.8rem] font-semibold">{profile.username}</span>
                <span
                  className={cn(
                    'flex items-center gap-1 text-[0.68rem] font-semibold',
                    `tier-${rank.tier.toLowerCase()}`,
                  )}
                >
                  <TierIcon rp={profile.rp} size="xs" />
                  {rank.label}
                  <span className="font-medium text-muted-foreground">· {profile.rp} RP</span>
                </span>
              </span>
            </Link>
          ) : (
            <button
              type="button"
              onClick={openGuestDialog}
              className="group inline-flex h-9 shrink-0 items-center gap-2 rounded-full border border-border bg-secondary/40 p-0.5 transition hover:bg-secondary/70 sm:h-10 sm:p-1 sm:pr-3"
              aria-label={`Guest player: ${guest?.name ?? 'Guest'}. Edit guest name`}
            >
              <Avatar name={guest?.name ?? 'Guest'} color={guest?.avatar} size="sm" />
              <span className="hidden max-w-24 truncate text-xs font-medium sm:inline">{guest?.name ?? 'Guest'}</span>
              <Pencil
                aria-hidden="true"
                className="hidden size-3 text-muted-foreground transition group-hover:text-foreground sm:inline"
              />
            </button>
          )}

          <button
            type="button"
            onClick={toggleMuted}
            aria-label={muted ? 'Unmute sound effects' : 'Mute sound effects'}
            aria-pressed={muted}
            title={muted ? 'Sound off' : 'Sound on'}
            className={ICON_BUTTON}
          >
            {muted ? <VolumeX aria-hidden="true" className="size-4" /> : <Volume2 aria-hidden="true" className="size-4" />}
          </button>

          <button
            type="button"
            onClick={handleThemeToggle}
            aria-label={`Theme: ${activeTheme.label}. Switch to ${THEME_META[nextTheme].label}`}
            title={`Theme: ${activeTheme.label}`}
            className={ICON_BUTTON}
          >
            <ActiveThemeIcon aria-hidden="true" className="size-4" />
          </button>

          {!profile ? (
            <Link
              href={`/auth?next=${encodeURIComponent(authNext)}`}
              onClick={() => play('click')}
              className="cta-glow ml-0.5 inline-flex h-9 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full bg-primary px-3 text-xs font-semibold text-primary-foreground transition hover:brightness-105 sm:px-4 sm:text-sm"
            >
              <LogIn aria-hidden="true" className="hidden size-4 sm:block" />
              <span>Sign In</span>
            </Link>
          ) : null}
        </div>
      </div>
    </header>
  )
}
