import type { AvatarColor } from '@/lib/types'

export const APP_NAME = 'Drop Four'
export const ROWS = 6
export const COLS = 7
export const CELL_COUNT = ROWS * COLS
export const TURN_SECONDS = 30
export const START_RP = 1000

export const AVATAR_COLORS: AvatarColor[] = ['coral', 'amber', 'slate', 'cream']

export const AVATAR_STYLES: Record<AvatarColor, { bg: string; fg: string }> = {
  coral: { bg: 'var(--coral)', fg: 'var(--disc-ink)' },
  amber: { bg: 'var(--amber)', fg: 'var(--disc-ink)' },
  slate: { bg: 'var(--avatar-slate)', fg: 'var(--foreground)' },
  cream: { bg: 'var(--foreground)', fg: 'var(--background)' },
}

export const GUEST_STORAGE_KEYS = {
  token: 'dropfour_guest_token',
  name: 'dropfour_guest_name',
  avatar: 'dropfour_guest_avatar',
} as const

export const THEME_STORAGE_KEY = 'dropfour_theme'
export const SOUND_STORAGE_KEY = 'dropfour_sound_muted'

export const EMOTES = ['GG', 'Nice move', 'Rematch?', 'Thinking...'] as const
export type Emote = (typeof EMOTES)[number]

export const DIFFICULTY_LABELS = {
  easy: 'Easy',
  medium: 'Medium',
  hard: 'Hard',
} as const
