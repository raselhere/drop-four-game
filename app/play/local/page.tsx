import type { Metadata } from 'next'

import { LocalGame } from '@/components/game/local-game'

export const metadata: Metadata = {
  title: 'Pass & Play',
  description:
    'Play Drop Four with a friend on one device: editable names, a running score across rounds, undo, and one-tap rematches.',
}

export default function PlayLocalPage() {
  return <LocalGame />
}
