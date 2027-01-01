'use client'

import { EMOTES, type Emote } from '@/lib/constants'

interface EmoteBarProps {
  onEmote: (emote: Emote) => void
  disabled?: boolean
}

/** Preset reaction bubbles for online tables — no free-text chat. */
export function EmoteBar({ onEmote, disabled = false }: EmoteBarProps) {
  return (
    <div role="group" aria-label="Quick reactions" className="grid grid-cols-2 gap-2">
      {EMOTES.map((emote) => (
        <button
          key={emote}
          type="button"
          disabled={disabled}
          onClick={() => onEmote(emote)}
          className="inline-flex h-9 items-center justify-center rounded-xl border border-border bg-secondary/40 px-2 text-xs font-semibold text-secondary-foreground transition hover:bg-secondary active:translate-y-px disabled:pointer-events-none disabled:opacity-40"
        >
          {emote}
        </button>
      ))}
    </div>
  )
}
