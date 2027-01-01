import type { Metadata } from 'next'

import { OnlineMatch } from '@/components/game/online-match'

function normalizeCode(value: string) {
  try {
    return decodeURIComponent(value).replace(/[^a-zA-Z0-9]/g, '').toUpperCase().slice(0, 6)
  } catch {
    return value.replace(/[^a-zA-Z0-9]/g, '').toUpperCase().slice(0, 6)
  }
}

export async function generateMetadata({ params }: { params: Promise<{ code: string }> }): Promise<Metadata> {
  const { code } = await params
  const normalized = normalizeCode(code)
  return {
    title: `Table ${normalized || 'Match'}`,
    description: 'A live Drop Four table. Take your seat, drop a disc, and connect four.',
  }
}

export default async function MatchPage({ params }: { params: Promise<{ code: string }> }) {
  const { code } = await params
  return <OnlineMatch code={normalizeCode(code)} />
}
