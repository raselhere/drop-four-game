import type { Metadata } from 'next'
import Link from 'next/link'
import { CircleAlert } from 'lucide-react'

export const metadata: Metadata = {
  title: 'Sign-in problem',
}

export default function AuthErrorPage() {
  return (
    <div className="mx-auto flex min-h-[55vh] max-w-md flex-col items-center justify-center text-center">
      <span
        aria-hidden="true"
        className="flex size-14 items-center justify-center rounded-2xl bg-destructive/10 text-destructive"
      >
        <CircleAlert className="size-6" />
      </span>
      <h1 className="mt-4 font-display text-3xl font-semibold">{"That link didn't land."}</h1>
      <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
        The sign-in link is expired or was already used. Head back and try again with your username and password.
      </p>
      <Link
        href="/auth"
        className="cta-glow mt-6 inline-flex h-11 items-center justify-center rounded-2xl bg-primary px-5 text-sm font-semibold text-primary-foreground transition hover:brightness-105"
      >
        Back to sign in
      </Link>
    </div>
  )
}
