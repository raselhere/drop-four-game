'use client'

import { Toaster } from 'sonner'

import { Header } from '@/components/layout/header'
import { MobileNav } from '@/components/layout/mobile-nav'
import { AppProvider } from '@/components/providers/app-provider'
import { SoundProvider } from '@/hooks/use-sound'
import type { Profile } from '@/lib/types'

export function AppShell({ profile, children }: { profile: Profile | null; children: React.ReactNode }) {
  return (
    <AppProvider profile={profile}>
      <SoundProvider>
        <div className="flex min-h-svh flex-col">
          <a
            href="#main"
            className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-[60] focus:rounded-lg focus:bg-primary focus:px-3 focus:py-2 focus:text-sm focus:font-semibold focus:text-primary-foreground"
          >
            Skip to content
          </a>
          <Header />
          <main id="main" className="mx-auto w-full max-w-6xl flex-1 px-4 pb-28 pt-6 sm:px-6 md:pb-16 md:pt-8">
            {children}
          </main>
          <MobileNav />
          <Toaster
            position="top-center"
            offset={80}
            toastOptions={{
              duration: 3200,
              className: 'font-sans',
            }}
          />
        </div>
      </SoundProvider>
    </AppProvider>
  )
}
