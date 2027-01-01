'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { Home, Trophy, User } from 'lucide-react'

import { cn } from '@/lib/utils'

const ITEMS = [
  {
    href: '/',
    label: 'Play',
    icon: Home,
    isActive: (path: string) => path === '/' || path.startsWith('/match') || path.startsWith('/play'),
  },
  { href: '/leaderboard', label: 'Leaderboard', icon: Trophy, isActive: (path: string) => path.startsWith('/leaderboard') },
  { href: '/profile', label: 'Profile', icon: User, isActive: (path: string) => path.startsWith('/profile') },
]

export function MobileNav() {
  const pathname = usePathname()

  return (
    <nav
      aria-label="Primary mobile"
      className="fixed inset-x-0 bottom-0 z-40 border-t border-border/70 bg-background/85 backdrop-blur-xl md:hidden"
      style={{ paddingBottom: 'max(env(safe-area-inset-bottom), 0.4rem)' }}
    >
      <div className="mx-auto grid max-w-md grid-cols-3 gap-1 px-3 pt-1.5">
        {ITEMS.map((item) => {
          const active = item.isActive(pathname)
          const Icon = item.icon
          return (
            <Link
              key={item.href}
              href={item.href}
              aria-current={active ? 'page' : undefined}
              className={cn(
                'flex min-h-12 flex-col items-center justify-center gap-0.5 rounded-xl text-[11px] font-medium transition',
                active ? 'bg-secondary/70 text-foreground' : 'text-muted-foreground hover:text-foreground',
              )}
            >
              <Icon aria-hidden="true" className="size-5" strokeWidth={active ? 2.3 : 2} />
              {item.label}
            </Link>
          )
        })}
      </div>
    </nav>
  )
}
