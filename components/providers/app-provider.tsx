'use client'

import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react'

import { GuestDialog } from '@/components/layout/guest-dialog'
import { AVATAR_COLORS, GUEST_STORAGE_KEYS } from '@/lib/constants'
import { sanitizeDisplayName } from '@/lib/format'
import type { AvatarColor, Profile } from '@/lib/types'

export interface GuestIdentity {
  token: string
  name: string
  avatar: AvatarColor
}

interface AppContextValue {
  profile: Profile | null
  userId: string | null
  guest: GuestIdentity | null
  guestReady: boolean
  updateGuest: (updates: Partial<Pick<GuestIdentity, 'name' | 'avatar'>>) => void
  openGuestDialog: () => void
}

const AppContext = createContext<AppContextValue | null>(null)

function generateGuestToken(): string {
  try {
    return crypto.randomUUID()
  } catch {
    const bytes = crypto.getRandomValues(new Uint8Array(16))
    return Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('')
  }
}

function readStoredAvatar(value: string | null): AvatarColor {
  return AVATAR_COLORS.includes(value as AvatarColor) ? (value as AvatarColor) : 'slate'
}

export function AppProvider({ profile, children }: { profile: Profile | null; children: React.ReactNode }) {
  const [guest, setGuest] = useState<GuestIdentity | null>(null)
  const [guestReady, setGuestReady] = useState(false)
  const [dialogOpen, setDialogOpen] = useState(false)

  useEffect(() => {
    let token = ''
    try {
      token = window.localStorage.getItem(GUEST_STORAGE_KEYS.token) ?? ''
      if (token.length < 16) {
        token = generateGuestToken()
        window.localStorage.setItem(GUEST_STORAGE_KEYS.token, token)
      }
    } catch {
      token = generateGuestToken()
    }

    let storedName: string | null = null
    let storedAvatar: string | null = null
    try {
      storedName = window.localStorage.getItem(GUEST_STORAGE_KEYS.name)
      storedAvatar = window.localStorage.getItem(GUEST_STORAGE_KEYS.avatar)
    } catch {
      // Storage may be blocked; the generated identity still works for this visit.
    }

    const fallbackName = `Guest-${token.replace(/-/g, '').slice(0, 4).toUpperCase()}`
    const name = storedName ? sanitizeDisplayName(storedName, fallbackName) : fallbackName
    setGuest({ token, name, avatar: readStoredAvatar(storedAvatar) })
    setGuestReady(true)
  }, [])

  const updateGuest = useCallback((updates: Partial<Pick<GuestIdentity, 'name' | 'avatar'>>) => {
    setGuest((current) => {
      if (!current) return current
      const next = { ...current, ...updates }
      try {
        if (updates.name) window.localStorage.setItem(GUEST_STORAGE_KEYS.name, next.name)
        if (updates.avatar) window.localStorage.setItem(GUEST_STORAGE_KEYS.avatar, next.avatar)
      } catch {
        // Keep the in-memory name if storage is unavailable.
      }
      return next
    })
  }, [])

  const openGuestDialog = useCallback(() => setDialogOpen(true), [])

  const value = useMemo<AppContextValue>(
    () => ({
      profile,
      userId: profile?.id ?? null,
      guest,
      guestReady,
      updateGuest,
      openGuestDialog,
    }),
    [profile, guest, guestReady, updateGuest, openGuestDialog],
  )

  return (
    <AppContext.Provider value={value}>
      {children}
      <GuestDialog open={dialogOpen} onOpenChange={setDialogOpen} />
    </AppContext.Provider>
  )
}

export function useApp(): AppContextValue {
  const context = useContext(AppContext)
  if (!context) {
    throw new Error('useApp must be used inside AppProvider')
  }
  return context
}
