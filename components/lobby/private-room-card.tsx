'use client'

import { useRouter } from 'next/navigation'
import { useId, useState } from 'react'
import { ArrowRight, Loader2, Plus, Users } from 'lucide-react'
import { toast } from 'sonner'

import { useApp } from '@/components/providers/app-provider'
import { useSound } from '@/hooks/use-sound'
import { createClient } from '@/lib/supabase/client'
import type { RoomResponse } from '@/lib/types'
import { cn } from '@/lib/utils'

export function PrivateRoomCard({ className }: { className?: string }) {
  const router = useRouter()
  const { profile, guest } = useApp()
  const { play } = useSound()
  const codeInputId = useId()
  const codeErrorId = useId()
  const [creating, setCreating] = useState(false)
  const [code, setCode] = useState('')
  const [codeError, setCodeError] = useState<string | null>(null)

  const handleCreate = async () => {
    if (creating) return
    if (!profile && !guest) {
      toast.error('Your guest pass is still loading. Try again in a second.')
      return
    }
    play('click')
    setCreating(true)
    try {
      const { data, error } = await createClient().rpc('create_room', {
        p_guest_token: profile ? null : (guest?.token ?? null),
        p_guest_name: profile ? null : (guest?.name ?? null),
        p_guest_avatar: profile ? null : (guest?.avatar ?? null),
      })
      if (error) throw error
      const result = data as RoomResponse
      if (!result.ok) {
        toast.error(result.message ?? 'Could not open a table right now.')
        return
      }
      play('match')
      router.push(`/match/${result.code}?invite=1`)
    } catch (error) {
      console.error('[v0] create_room failed', error)
      toast.error('Could not open a table right now. Please try again.')
    } finally {
      setCreating(false)
    }
  }

  const handleJoin = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const normalized = code.replace(/[^a-zA-Z0-9]/g, '').toUpperCase().slice(0, 6)
    if (normalized.length !== 6) {
      setCodeError('Room codes are six characters.')
      play('error')
      return
    }
    play('click')
    router.push(`/match/${normalized}`)
  }

  return (
    <section
      id="private"
      aria-labelledby="private-heading"
      className={cn('glass relative flex scroll-mt-24 flex-col overflow-hidden rounded-[1.75rem] p-5 sm:p-6', className)}
    >
      <div className="flex items-start justify-between gap-4">
        <span
          aria-hidden="true"
          className="flex size-11 items-center justify-center rounded-2xl bg-accent/15 text-accent"
        >
          <Users className="size-5" strokeWidth={2.2} />
        </span>
        <span className="inline-flex items-center gap-1.5 rounded-full border border-border/70 bg-background/30 px-2.5 py-1 text-[11px] font-semibold text-muted-foreground">
          Private · 1v1
        </span>
      </div>

      <h3 id="private-heading" className="mt-4 font-display text-[1.75rem] font-semibold leading-tight">
        Private Room
      </h3>
      <p className="mt-1.5 text-sm leading-relaxed text-muted-foreground">
        Open a six-character table, send the invite link, and settle it with quick reactions instead of chat.
      </p>

      <div className="mt-5 space-y-3">
        <button
          type="button"
          onClick={handleCreate}
          disabled={creating}
          className="inline-flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-accent px-5 text-sm font-semibold text-accent-foreground shadow-[inset_0_1px_0_rgba(255,255,255,0.3),0_14px_30px_-16px_color-mix(in_oklab,var(--accent)_80%,transparent)] transition hover:brightness-105 disabled:opacity-60"
        >
          {creating ? (
            <Loader2 aria-hidden="true" className="size-4 animate-spin" />
          ) : (
            <Plus aria-hidden="true" className="size-4" strokeWidth={2.6} />
          )}
          {creating ? 'Opening table…' : 'Create a table'}
        </button>

        <div className="flex items-center gap-3" aria-hidden="true">
          <span className="h-px flex-1 bg-border" />
          <span className="text-[10px] font-semibold uppercase tracking-[0.18em] text-muted-foreground">
            or join with a code
          </span>
          <span className="h-px flex-1 bg-border" />
        </div>

        <form onSubmit={handleJoin} noValidate className="flex gap-2">
          <label htmlFor={codeInputId} className="sr-only">
            Room code
          </label>
          <input
            id={codeInputId}
            value={code}
            onChange={(event) => {
              setCode(event.target.value.replace(/[^a-zA-Z0-9]/g, '').toUpperCase().slice(0, 6))
              if (codeError) setCodeError(null)
            }}
            placeholder="ABC123"
            maxLength={6}
            autoComplete="off"
            autoCapitalize="characters"
            spellCheck={false}
            aria-invalid={Boolean(codeError)}
            aria-describedby={codeError ? codeErrorId : undefined}
            className="field-input h-11 min-w-0 flex-1 rounded-xl px-3 text-center text-base font-semibold uppercase tracking-[0.28em] placeholder:tracking-[0.18em] placeholder:text-muted-foreground/50"
          />
          <button
            type="submit"
            className="inline-flex h-11 shrink-0 items-center gap-1.5 rounded-xl border border-border bg-secondary/60 px-4 text-sm font-semibold transition hover:bg-secondary active:translate-y-px"
          >
            Join
            <ArrowRight aria-hidden="true" className="size-4" />
          </button>
        </form>

        {codeError ? (
          <p id={codeErrorId} role="alert" className="text-xs font-medium text-destructive">
            {codeError}
          </p>
        ) : null}
      </div>
    </section>
  )
}
