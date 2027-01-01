import { Analytics } from '@vercel/analytics/next'
import type { Metadata, Viewport } from 'next'
import { DM_Sans, Fraunces } from 'next/font/google'

import { AppShell } from '@/components/layout/app-shell'
import { getSessionProfile } from '@/lib/auth'
import { THEME_STORAGE_KEY } from '@/lib/constants'

import './globals.css'

const dmSans = DM_Sans({
  subsets: ['latin'],
  variable: '--font-dm-sans',
  display: 'swap',
})

const fraunces = Fraunces({
  subsets: ['latin'],
  variable: '--font-fraunces',
  display: 'swap',
})

export const metadata: Metadata = {
  title: {
    default: 'Drop Four — Four in a row, one more game',
    template: '%s · Drop Four',
  },
  description:
    'Drop Four is a tactile online Connect Four game: ranked seasons, private rooms with invite links, a sharp minimax AI, and pass-and-play on one device.',
  applicationName: 'Drop Four',
  keywords: ['Connect Four', 'Drop Four', 'browser game', 'ranked multiplayer', 'Connect 4 online'],
  icons: {
    icon: [{ url: '/icon.png', type: 'image/png' }],
    apple: '/icon.png',
  },
  openGraph: {
    title: 'Drop Four — Four in a row, one more game',
    description:
      'Ranked Connect Four with seasons, private tables, a three-level AI, and pass-and-play. Cozy-retro, fast, and free to play.',
    siteName: 'Drop Four',
    type: 'website',
  },
  twitter: {
    card: 'summary',
    title: 'Drop Four — Four in a row, one more game',
    description: 'Ranked Connect Four with seasons, private tables, a three-level AI, and pass-and-play.',
  },
}

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  colorScheme: 'dark light',
  themeColor: [
    { media: '(prefers-color-scheme: dark)', color: '#101218' },
    { media: '(prefers-color-scheme: light)', color: '#f2ede4' },
  ],
}

const themeInitScript = `(function(){try{var t=localStorage.getItem('${THEME_STORAGE_KEY}');var d=document.documentElement;d.classList.remove('dark','light','arcade');if(t==='light'){d.classList.add('light')}else if(t==='arcade'){d.classList.add('arcade')}else{d.classList.add('dark')}}catch(e){}})();`

export default async function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  const { profile } = await getSessionProfile()

  return (
    <html
      lang="en"
      className={`${dmSans.variable} ${fraunces.variable} dark`}
      suppressHydrationWarning
    >
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeInitScript }} />
      </head>
      <body className="font-sans antialiased">
        <AppShell profile={profile}>{children}</AppShell>
        {process.env.NODE_ENV === 'production' ? <Analytics /> : null}
      </body>
    </html>
  )
}
