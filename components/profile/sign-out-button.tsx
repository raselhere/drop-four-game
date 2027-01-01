'use client'

import { useState } from 'react'
import { Loader2, LogOut } from 'lucide-react'
import { toast } from 'sonner'

import { signOutAction } from '@/actions/auth'
import { useSound } from '@/hooks/use-sound'

export function SignOutButton() {
  const { play } = useSound()
  const [pending, setPending] = useState(false)

  const handleSignOut = () => {
    if (pending) return
    setPending(true)
    play('click')

    void (async () => {
      try {
        const result = await signOutAction()
        if (!result.ok) {
          toast.error(result.error)
          setPending(false)
          return
        }
        window.location.assign('/')
      } catch (error) {
        console.error('[v0] sign out failed', error)
        toast.error('Could not sign you out. Please try again.')
        setPending(false)
      }
    })()
  }

  return (
    <button
      type="button"
      onClick={handleSignOut}
      disabled={pending}
      className="inline-flex h-9 items-center justify-center gap-2 rounded-xl border border-border bg-secondary/40 px-3.5 text-xs font-semibold text-muted-foreground transition hover:bg-secondary hover:text-foreground disabled:opacity-60"
    >
      {pending ? (
        <Loader2 aria-hidden="true" className="size-3.5 animate-spin" />
      ) : (
        <LogOut aria-hidden="true" className="size-3.5" />
      )}
      {pending ? 'Signing out…' : 'Sign out'}
    </button>
  )
}
