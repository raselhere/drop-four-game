'use client'

import { useEffect, useId, useRef, useState } from 'react'
import { Check } from 'lucide-react'

import { useApp } from '@/components/providers/app-provider'
import { AVATAR_COLORS, AVATAR_STYLES } from '@/lib/constants'
import { sanitizeDisplayName } from '@/lib/format'
import type { AvatarColor } from '@/lib/types'
import { cn } from '@/lib/utils'

interface GuestDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
}

export function GuestDialog({ open, onOpenChange }: GuestDialogProps) {
  const { guest, updateGuest } = useApp()
  const dialogRef = useRef<HTMLDialogElement>(null)
  const titleId = useId()
  const inputId = useId()
  const [name, setName] = useState('')
  const [avatar, setAvatar] = useState<AvatarColor>('slate')
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (!open) return
    setName(guest?.name ?? '')
    setAvatar(guest?.avatar ?? 'slate')
    setError(null)
  }, [open, guest?.name, guest?.avatar])

  useEffect(() => {
    const dialog = dialogRef.current
    if (!dialog) return
    if (open && !dialog.open) dialog.showModal()
    if (!open && dialog.open) dialog.close()
  }, [open])

  const handleSave = (event: React.FormEvent) => {
    event.preventDefault()
    const trimmed = name.trim()
    if (!trimmed) {
      setError('Give your guest a name first.')
      return
    }
    updateGuest({ name: sanitizeDisplayName(trimmed, guest?.name ?? 'Guest'), avatar })
    onOpenChange(false)
  }

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby={titleId}
      onCancel={(event) => {
        event.preventDefault()
        onOpenChange(false)
      }}
      onClick={(event) => {
        if (event.target === dialogRef.current) onOpenChange(false)
      }}
      className="m-auto w-[calc(100%-2rem)] max-w-sm rounded-[1.75rem] border-0 bg-transparent p-0 text-foreground backdrop:bg-black/65 backdrop:backdrop-blur-sm"
    >
      <form onSubmit={handleSave} className="glass-strong rounded-[1.75rem] p-6">
        <p className="eyebrow">Guest pass</p>
        <h2 id={titleId} className="mt-1.5 font-display text-2xl font-semibold leading-tight">
          What should we call you?
        </h2>
        <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
          Your table name and badge live on this device. Create an account anytime to save ranked progress.
        </p>

        <div className="mt-5">
          <label htmlFor={inputId} className="text-xs font-semibold text-muted-foreground">
            Display name
          </label>
          <input
            id={inputId}
            value={name}
            onChange={(event) => {
              setName(event.target.value)
              if (error) setError(null)
            }}
            maxLength={16}
            autoComplete="off"
            placeholder="Table name"
            aria-invalid={Boolean(error)}
            aria-describedby={error ? `${inputId}-error` : undefined}
            className="field-input mt-1.5"
            autoFocus
          />
          {error ? (
            <p id={`${inputId}-error`} role="alert" className="mt-1.5 text-xs font-medium text-destructive">
              {error}
            </p>
          ) : (
            <p className="mt-1.5 text-xs text-muted-foreground">Up to 16 characters.</p>
          )}
        </div>

        <fieldset className="mt-4">
          <legend className="text-xs font-semibold text-muted-foreground">Badge color</legend>
          <div className="mt-2 flex gap-2.5">
            {AVATAR_COLORS.map((color) => {
              const selected = avatar === color
              return (
                <button
                  key={color}
                  type="button"
                  aria-label={`${color} badge`}
                  aria-pressed={selected}
                  onClick={() => setAvatar(color)}
                  className={cn(
                    'inline-flex size-10 items-center justify-center rounded-full transition-transform hover:scale-105',
                    selected
                      ? 'ring-2 ring-ring ring-offset-2 ring-offset-[var(--popover)]'
                      : 'opacity-80 hover:opacity-100',
                  )}
                  style={{ backgroundColor: AVATAR_STYLES[color].bg, color: AVATAR_STYLES[color].fg }}
                >
                  {selected ? <Check aria-hidden="true" className="size-4" strokeWidth={3} /> : null}
                </button>
              )
            })}
          </div>
        </fieldset>

        <div className="mt-6 flex justify-end gap-2">
          <button
            type="button"
            onClick={() => onOpenChange(false)}
            className="inline-flex h-10 items-center justify-center rounded-xl border border-border bg-secondary/60 px-4 text-sm font-semibold text-secondary-foreground transition hover:bg-secondary"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={!guest}
            className="cta-glow inline-flex h-10 items-center justify-center rounded-xl bg-primary px-4 text-sm font-semibold text-primary-foreground transition hover:brightness-105 disabled:opacity-50"
          >
            Save name
          </button>
        </div>
      </form>
    </dialog>
  )
}
