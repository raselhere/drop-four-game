'use client'

import Link from 'next/link'
import { useId, useState } from 'react'
import { ArrowRight, Eye, EyeOff, Loader2 } from 'lucide-react'

import { signInAction, signUpAction } from '@/actions/auth'
import { useSound } from '@/hooks/use-sound'
import { cn } from '@/lib/utils'

type Mode = 'signin' | 'signup'

const USERNAME_PATTERN = /^[A-Za-z0-9_]{3,16}$/

interface AuthFormProps {
  next: string
  initialMode?: Mode
}

export function AuthForm({ next, initialMode = 'signin' }: AuthFormProps) {
  const { play } = useSound()
  const [mode, setMode] = useState<Mode>(initialMode)
  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [pending, setPending] = useState(false)

  const usernameId = useId()
  const passwordId = useId()
  const errorId = useId()
  const isSignup = mode === 'signup'

  const switchMode = (nextMode: Mode) => {
    if (pending || nextMode === mode) return
    setMode(nextMode)
    setError(null)
    setPassword('')
    setShowPassword(false)
    play('click')
  }

  const handleSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (pending) return
    setError(null)

    const trimmed = username.trim()
    if (!trimmed) {
      setError('Enter your username.')
      play('error')
      return
    }
    if (!password) {
      setError('Enter your password.')
      play('error')
      return
    }
    if (isSignup) {
      if (!USERNAME_PATTERN.test(trimmed)) {
        setError('Usernames are 3–16 characters: letters, numbers, or underscores.')
        play('error')
        return
      }
      if (password.length < 8) {
        setError('Passwords need at least 8 characters.')
        play('error')
        return
      }
    }

    setPending(true)
    try {
      const result = isSignup
        ? await signUpAction({ username: trimmed, password })
        : await signInAction({ username: trimmed, password })

      if (!result.ok) {
        setError(result.error)
        play('error')
        return
      }

      play('match')
      window.location.assign(next)
    } catch (submitError) {
      console.error('[v0] auth action failed', submitError)
      setError('Something went wrong on our side. Please try again.')
      play('error')
    } finally {
      setPending(false)
    }
  }

  return (
    <div className="glass-strong relative rounded-[2rem] p-6 sm:p-7">
      <div
        role="group"
        aria-label="Account mode"
        className="grid grid-cols-2 gap-1 rounded-2xl border border-border/70 bg-background/35 p-1"
      >
        <button
          type="button"
          aria-pressed={mode === 'signin'}
          onClick={() => switchMode('signin')}
          className={cn(
            'h-9 rounded-xl text-sm font-semibold transition',
            mode === 'signin'
              ? 'bg-secondary text-foreground shadow-[inset_0_1px_0_var(--glass-highlight)]'
              : 'text-muted-foreground hover:text-foreground',
          )}
        >
          Sign in
        </button>
        <button
          type="button"
          aria-pressed={mode === 'signup'}
          onClick={() => switchMode('signup')}
          className={cn(
            'h-9 rounded-xl text-sm font-semibold transition',
            mode === 'signup'
              ? 'bg-secondary text-foreground shadow-[inset_0_1px_0_var(--glass-highlight)]'
              : 'text-muted-foreground hover:text-foreground',
          )}
        >
          Create account
        </button>
      </div>

      <h2 className="mt-6 font-display text-3xl font-semibold leading-tight">
        {isSignup ? 'Pull up a chair.' : 'Welcome back.'}
      </h2>
      <p className="mt-1.5 text-sm leading-relaxed text-muted-foreground">
        {isSignup
          ? 'Pick a username and password. That is all it takes to start climbing.'
          : 'Sign in with the username and password you chose at this table.'}
      </p>

      <form onSubmit={handleSubmit} noValidate className="mt-6 space-y-4">
        <div>
          <label htmlFor={usernameId} className="text-xs font-semibold text-muted-foreground">
            Username
          </label>
          <input
            id={usernameId}
            name="username"
            value={username}
            onChange={(event) => {
              setUsername(event.target.value)
              if (error) setError(null)
            }}
            autoComplete="username"
            autoCapitalize="none"
            autoCorrect="off"
            spellCheck={false}
            maxLength={16}
            placeholder="coral_dropper"
            aria-invalid={Boolean(error)}
            aria-describedby={error ? errorId : undefined}
            disabled={pending}
            className="field-input mt-1.5"
          />
          {isSignup ? (
            <p className="mt-1.5 text-xs text-muted-foreground">3–16 characters. Letters, numbers, underscores.</p>
          ) : null}
        </div>

        <div>
          <div className="flex items-center justify-between gap-3">
            <label htmlFor={passwordId} className="text-xs font-semibold text-muted-foreground">
              Password
            </label>
            {isSignup ? <span className="text-[11px] text-muted-foreground">8+ characters</span> : null}
          </div>
          <div className="relative mt-1.5">
            <input
              id={passwordId}
              name="password"
              type={showPassword ? 'text' : 'password'}
              value={password}
              onChange={(event) => {
                setPassword(event.target.value)
                if (error) setError(null)
              }}
              autoComplete={isSignup ? 'new-password' : 'current-password'}
              maxLength={72}
              placeholder="••••••••"
              aria-invalid={Boolean(error)}
              aria-describedby={error ? errorId : undefined}
              disabled={pending}
              className="field-input pr-12"
            />
            <button
              type="button"
              onClick={() => setShowPassword((visible) => !visible)}
              aria-label={showPassword ? 'Hide password' : 'Show password'}
              aria-pressed={showPassword}
              className="absolute right-1.5 top-1/2 inline-flex size-9 -translate-y-1/2 items-center justify-center rounded-xl text-muted-foreground transition hover:bg-secondary/60 hover:text-foreground"
            >
              {showPassword ? (
                <EyeOff aria-hidden="true" className="size-4" />
              ) : (
                <Eye aria-hidden="true" className="size-4" />
              )}
            </button>
          </div>
        </div>

        {error ? (
          <p
            id={errorId}
            role="alert"
            aria-live="assertive"
            className="rounded-xl border border-destructive/30 bg-destructive/10 px-3 py-2 text-xs font-medium leading-relaxed text-destructive"
          >
            {error}
          </p>
        ) : null}

        <button
          type="submit"
          disabled={pending}
          className="cta-glow inline-flex h-12 w-full items-center justify-center gap-2 rounded-2xl bg-primary px-5 text-sm font-semibold text-primary-foreground transition hover:brightness-105 disabled:cursor-wait disabled:opacity-70"
        >
          {pending ? <Loader2 aria-hidden="true" className="size-4 animate-spin" /> : null}
          {pending
            ? isSignup
              ? 'Creating your account…'
              : 'Signing you in…'
            : isSignup
              ? 'Create account'
              : 'Sign in'}
          {!pending && !isSignup ? <ArrowRight aria-hidden="true" className="size-4" /> : null}
        </button>
      </form>

      <p className="mt-4 text-center text-[11px] leading-relaxed text-muted-foreground">
        Usernames only. Your account is private; no email is ever requested.
      </p>

      <div className="mt-5 flex items-center gap-3" aria-hidden="true">
        <span className="h-px flex-1 bg-border" />
        <span className="text-[10px] font-semibold uppercase tracking-[0.18em] text-muted-foreground">or</span>
        <span className="h-px flex-1 bg-border" />
      </div>

      <Link
        href="/"
        className="mt-4 inline-flex h-11 w-full items-center justify-center gap-2 rounded-2xl border border-border bg-secondary/40 text-sm font-semibold transition hover:bg-secondary"
      >
        Continue as guest
        <ArrowRight aria-hidden="true" className="size-4" />
      </Link>
      <p className="mt-2 text-center text-[11px] leading-relaxed text-muted-foreground">
        Guests can play the AI, pass-and-play, and private rooms. Ranked needs an account.
      </p>
    </div>
  )
}
