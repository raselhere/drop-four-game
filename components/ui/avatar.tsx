import { AVATAR_STYLES } from '@/lib/constants'
import type { AvatarColor } from '@/lib/types'
import { cn } from '@/lib/utils'

const SIZES = {
  xs: 'size-6 text-[10px]',
  sm: 'size-8 text-[11px]',
  md: 'size-10 text-sm',
  lg: 'size-14 text-lg',
  xl: 'size-20 text-2xl',
  '2xl': 'size-24 text-3xl',
} as const

interface AvatarProps {
  name: string
  color?: AvatarColor | null
  size?: keyof typeof SIZES
  className?: string
}

/** Decorative initials badge. Pair it with the visible player name or an aria-label. */
export function Avatar({ name, color, size = 'md', className }: AvatarProps) {
  const style = AVATAR_STYLES[color ?? 'slate'] ?? AVATAR_STYLES.slate
  const initials = name.trim().slice(0, 2).toUpperCase() || '?'

  return (
    <span
      aria-hidden="true"
      className={cn(
        'inline-flex shrink-0 select-none items-center justify-center rounded-full font-semibold tracking-wide',
        'shadow-[inset_0_1px_0_rgba(255,255,255,0.38),inset_0_-3px_6px_rgba(0,0,0,0.22),0_6px_14px_-6px_rgba(0,0,0,0.6)]',
        SIZES[size],
        className,
      )}
      style={{ backgroundColor: style.bg, color: style.fg }}
    >
      {initials}
    </span>
  )
}
