import type { Metadata } from 'next'

import { AIGame } from '@/components/game/ai-game'

export const metadata: Metadata = {
  title: 'Play vs AI',
  description:
    'Play Drop Four against Mochi, a Connect Four AI with Easy, Medium, and Hard levels, undo, and your choice of who opens.',
}

export default function PlayAIPage() {
  return <AIGame />
}
