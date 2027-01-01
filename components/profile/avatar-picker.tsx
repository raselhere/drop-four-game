'use client'

import { useRouter } from 'next/navigation'
import { useId, useState } from 'react'
import { Check, Loader2 } from 'lucide-react'
import { toast } from 'sonner'

import { useSound } from '@/hooks/use-sound'
import { AVATAR_COLORS, AVATAR_STYLES } from '@/lib/constants'
import { createClient } from '@/lib/supabase/client'
import type { AvatarColor } from '@/lib/types'
import { cn } from '@/lib/utils'

interface AvatarPickerProps {
  current: AvatarColor
}

export function AvatarPicker({ current }: AvatarPickerProps) {
  const router = useRouter()
  const { play } = useSound()
  const labelId = useId()
  const [selected, setSelected] = useState<AvatarColor>(current)
  const [pending, setPending] = useState<AvatarColor | null>(null)

  const choose = (color: AvatarColor) => {
    if (pending || color === selected) return
    setPending(color)
    play('click')

    void (async () => {
      try {
        const { data, error } = await createClient().rpc('set_avatar_color', { p_color: color })
        if (error) throw error
        const result = data as { ok?: boolean; error?: string; message?: string }
        if (!result?.ok) {
          toast.error(result?.message ?? 'Could not update your badge color.')
          play('error')
          return
        }
        setSelected(color)
        toast.success('Badge color updated.')
        router.refresh()
      } catch (error) {
        console.error('[v0] set_avatar_color failed', error)
        toast.error('Could not update your badge color. Please try again.')
        play('error')
      } finally {
        setPending(null)
      }
    })()
  }

  return (
    <div role="group" aria-labelledby={labelId} className="flex flex-wrap items-center gap-3">
      <span id={labelId} className="text-xs font-semibold text-muted-foreground">
        Badge color
      </span>
      <div className="flex items-center gap-2">
        {AVATAR_COLORS.map((color) => {
          const active = selected === color
          const busy = pending === color
          return (
            <button
              key={color}
              type="button"
              aria-label={`${color} badge`}
              aria-pressed={active}
              disabled={pending !== null}
              onClick={() => choose(color)}
              className={cn(
                'inline-flex size-9 items-center justify-center rounded-full transition-transform hover:scale-105 disabled:pointer-events-none disabled:opacity-60',
                active && 'ring-2 ring-ring ring-offset-2 ring-offset-[var(--card)]',
              )}
              style={{ backgroundColor: AVATAR_STYLES[color].bg, color: AVATAR_STYLES[color].fg }}
            >
              {busy ? (
                <Loader2 aria-hidden="true" className="size-4 animate-spin" />
              ) : active ? (
                <Check aria-hidden="true" className="size-4" strokeWidth={3} />
              ) : null}
            </button>
          )
        })}
      </div>
    </div>
  )
}
