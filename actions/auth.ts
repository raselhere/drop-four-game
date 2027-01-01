'use server'

import { headers } from 'next/headers'

import { createAdminClient } from '@/lib/supabase/admin'
import { createClient } from '@/lib/supabase/server'

type AuthResult = { ok: true } | { ok: false; error: string }

const USERNAME_PATTERN = /^[A-Za-z0-9_]{3,16}$/
const EMAIL_DOMAIN = 'dropfour.local'
const RATE_LIMIT = 12
const RATE_WINDOW_MS = 60_000

const attempts = new Map<string, { count: number; resetAt: number }>()

async function getRateKey(scope: string) {
  const store = await headers()
  const forwarded = store.get('x-forwarded-for')
  const ip = forwarded?.split(',')[0]?.trim() || store.get('x-real-ip') || 'unknown'
  return `${scope}:${ip}`
}

function isRateLimited(key: string) {
  const now = Date.now()
  const entry = attempts.get(key)

  if (!entry || entry.resetAt <= now) {
    attempts.set(key, { count: 1, resetAt: now + RATE_WINDOW_MS })
    if (attempts.size > 5000) {
      for (const [storedKey, value] of attempts) {
        if (value.resetAt <= now) attempts.delete(storedKey)
      }
    }
    return false
  }

  entry.count += 1
  return entry.count > RATE_LIMIT
}

function toSyntheticEmail(username: string) {
  return `${username.toLowerCase()}@${EMAIL_DOMAIN}`
}

const INVALID_USERNAME = 'Usernames are 3–16 characters using letters, numbers, or underscores.'
const INVALID_PASSWORD = 'Passwords need at least 8 characters.'
const USERNAME_TAKEN = 'That username is already taken. Try another.'
const RATE_LIMITED = 'Too many attempts. Please wait a minute and try again.'

/**
 * Creates a username-only account. Auth email is a deterministic synthetic
 * address, confirmed immediately through the Admin API, so players never need
 * a real mailbox. Raw provider errors stay on the server.
 */
export async function signUpAction(input: { username: string; password: string }): Promise<AuthResult> {
  const username = typeof input?.username === 'string' ? input.username.trim() : ''
  const password = typeof input?.password === 'string' ? input.password : ''

  if (!USERNAME_PATTERN.test(username)) {
    return { ok: false, error: INVALID_USERNAME }
  }
  if (password.length < 8 || password.length > 72) {
    return { ok: false, error: INVALID_PASSWORD }
  }
  if (isRateLimited(await getRateKey('signup'))) {
    return { ok: false, error: RATE_LIMITED }
  }

  const email = toSyntheticEmail(username)
  const lower = username.toLowerCase()

  try {
    const admin = createAdminClient()

    const { data: existing } = await admin.from('profiles').select('id').eq('username_lower', lower).maybeSingle()
    if (existing) {
      return { ok: false, error: USERNAME_TAKEN }
    }

    const { data, error } = await admin.auth.admin.createUser({
      email,
      password,
      email_confirm: true,
      user_metadata: { username },
    })

    if (error || !data.user) {
      const detail = `${error?.message ?? ''} ${error?.code ?? ''}`.toLowerCase()
      if (detail.includes('already') || detail.includes('duplicate') || detail.includes('database error')) {
        return { ok: false, error: USERNAME_TAKEN }
      }
      console.error('signUp createUser failed', error?.status, error?.message)
      return { ok: false, error: 'Could not create your account right now. Please try again.' }
    }

    const supabase = await createClient()
    const { error: signInError } = await supabase.auth.signInWithPassword({ email, password })

    if (signInError) {
      console.error('signUp follow-up sign-in failed', signInError.status, signInError.message)
      return { ok: false, error: 'Your account was created, but signing in failed. Try signing in instead.' }
    }

    return { ok: true }
  } catch (error) {
    console.error('signUpAction failed', error instanceof Error ? error.message : 'unknown error')
    return { ok: false, error: 'Could not create your account right now. Please try again.' }
  }
}

export async function signInAction(input: { username: string; password: string }): Promise<AuthResult> {
  const username = typeof input?.username === 'string' ? input.username.trim() : ''
  const password = typeof input?.password === 'string' ? input.password : ''

  if (!username || !password) {
    return { ok: false, error: 'Enter your username and password.' }
  }
  if (isRateLimited(await getRateKey('signin'))) {
    return { ok: false, error: RATE_LIMITED }
  }

  try {
    const supabase = await createClient()
    const { error } = await supabase.auth.signInWithPassword({
      email: toSyntheticEmail(username),
      password,
    })

    if (error) {
      const detail = error.message.toLowerCase()
      if (detail.includes('invalid login credentials')) {
        return { ok: false, error: 'Invalid username or password.' }
      }
      if (error.status === 429 || detail.includes('rate limit') || detail.includes('too many')) {
        return { ok: false, error: RATE_LIMITED }
      }
      console.error('signIn failed', error.status, error.message)
      return { ok: false, error: 'Could not sign you in right now. Please try again.' }
    }

    return { ok: true }
  } catch (error) {
    console.error('signInAction failed', error instanceof Error ? error.message : 'unknown error')
    return { ok: false, error: 'Could not sign you in right now. Please try again.' }
  }
}

export async function signOutAction(): Promise<AuthResult> {
  try {
    const supabase = await createClient()
    await supabase.auth.signOut()
    return { ok: true }
  } catch (error) {
    console.error('signOutAction failed', error instanceof Error ? error.message : 'unknown error')
    return { ok: false, error: 'Could not sign you out. Please try again.' }
  }
}
