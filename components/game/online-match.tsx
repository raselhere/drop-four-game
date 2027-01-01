'use client'

import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useCallback, useEffect, useRef, useState } from 'react'
import type { RealtimeChannel } from '@supabase/supabase-js'
import {
  ArrowLeft,
  Check,
  CircleAlert,
  Copy,
  Flag,
  Link2,
  Loader2,
  RotateCcw,
  Swords,
  Users,
} from 'lucide-react'
import { toast } from 'sonner'

import { Board } from '@/components/game/board'
import { Confetti } from '@/components/game/confetti'
import { EmoteBar } from '@/components/game/emote-bar'
import { PlayerCard, type EmoteBubble } from '@/components/game/player-card'
import { ResultOverlay } from '@/components/game/result-overlay'
import { TierBadge } from '@/components/game/tier-badge'
import { TurnTimer } from '@/components/game/turn-timer'
import { useApp } from '@/components/providers/app-provider'
import { ConfirmDialog } from '@/components/ui/confirm-dialog'
import { useSound, type SoundName } from '@/hooks/use-sound'
import { asBoard, otherSeat } from '@/lib/connect4/engine'
import { EMOTES, type Emote } from '@/lib/constants'
import { createClient, syncRealtimeAuth } from '@/lib/supabase/client'
import type { AvatarColor, MatchRow, MatchState, RoomResponse, Seat } from '@/lib/types'
import { cn } from '@/lib/utils'

type JoinStatus = 'loading' | 'ready' | 'error'

interface JoinError {
  error: string
  message: string
  match?: MatchRow
}

const SCROLL_TOP = 'md:sticky md:top-24'

export function OnlineMatch({ code }: { code: string }) {
  const router = useRouter()
  const { profile, guest, guestReady } = useApp()
  const { play } = useSound()

  const [status, setStatus] = useState<JoinStatus>('loading')
  const [room, setRoom] = useState<MatchState | null>(null)
  const [joinError, setJoinError] = useState<JoinError | null>(null)
  const [reloadKey, setReloadKey] = useState(0)
  const [skewMs, setSkewMs] = useState(0)
  const [emotes, setEmotes] = useState<Partial<Record<Seat, EmoteBubble>>>({})
  const [emoteReady, setEmoteReady] = useState(false)
  const [animateDrops, setAnimateDrops] = useState(false)
  const [confetti, setConfetti] = useState(false)
  const [copied, setCopied] = useState<'code' | 'invite' | null>(null)
  const [confirmResignOpen, setConfirmResignOpen] = useState(false)
  const [resigning, setResigning] = useState(false)
  const [rematching, setRematching] = useState(false)

  const roomRef = useRef<MatchState | null>(null)
  const skewRef = useRef(0)
  const playRef = useRef(play)
  const identityRef = useRef<{ token: string | null; name: string | null; avatar: AvatarColor | null }>({
    token: null,
    name: null,
    avatar: null,
  })
  const guestTokenRef = useRef<string | null>(null)
  const channelRef = useRef<RealtimeChannel | null>(null)
  const claimedDeadlinesRef = useRef<Set<string>>(new Set())
  const previousStatusRef = useRef<MatchState['status'] | null>(null)
  const previousMovesRef = useRef(0)
  const initialRematchRef = useRef<string | null>(null)
  const navigatedRef = useRef(false)
  const movingRef = useRef(false)
  const emoteIdRef = useRef(0)
  const emoteTimersRef = useRef<Partial<Record<Seat, number>>>({})
  const copyTimerRef = useRef<number | undefined>(undefined)

  const identityReady = Boolean(profile) || guestReady

  useEffect(() => {
    playRef.current = play
  }, [play])

  useEffect(() => {
    identityRef.current = profile
      ? { token: null, name: null, avatar: null }
      : { token: guest?.token ?? null, name: guest?.name ?? null, avatar: guest?.avatar ?? null }
    guestTokenRef.current = identityRef.current.token
  }, [profile, guest?.token, guest?.name, guest?.avatar])

  useEffect(() => {
    return () => {
      for (const timer of Object.values(emoteTimersRef.current)) {
        if (timer) window.clearTimeout(timer)
      }
      emoteTimersRef.current = {}
      if (copyTimerRef.current) window.clearTimeout(copyTimerRef.current)
    }
  }, [])

  const applyRoom = useCallback((next: MatchState) => {
    const parsed = Date.parse(next.server_now)
    const skew = Number.isFinite(parsed) ? parsed - Date.now() : 0
    skewRef.current = skew
    setSkewMs(skew)
    roomRef.current = next
    setRoom(next)
  }, [])

  const showEmote = useCallback((seat: unknown, text: unknown) => {
    if ((seat !== 1 && seat !== 2) || typeof text !== 'string') return
    if (!EMOTES.includes(text as Emote)) return

    const id = (emoteIdRef.current += 1)
    setEmotes((previous) => ({ ...previous, [seat]: { text, id } }))

    const existing = emoteTimersRef.current[seat]
    if (existing) window.clearTimeout(existing)
    emoteTimersRef.current[seat] = window.setTimeout(() => {
      setEmotes((previous) => {
        const current = previous[seat]
        if (current?.id !== id) return previous
        const next = { ...previous }
        delete next[seat]
        return next
      })
    }, 2600)
  }, [])

  // Join / reconnect + realtime subscription + polling fallback.
  useEffect(() => {
    if (!identityReady) return

    let cancelled = false
    let channel: RealtimeChannel | null = null
    let pollId: number | undefined
    const supabase = createClient()
    const token = identityRef.current.token

    setStatus('loading')
    setJoinError(null)
    setRoom(null)
    roomRef.current = null
    setEmotes({})
    setEmoteReady(false)
    setConfetti(false)
    setAnimateDrops(false)
    setRematching(false)
    setResigning(false)
    setConfirmResignOpen(false)
    setCopied(null)
    previousStatusRef.current = null
    previousMovesRef.current = 0
    initialRematchRef.current = null
    navigatedRef.current = false

    const refresh = async () => {
      try {
        const { data, error } = await supabase.rpc('get_room_state', { p_code: code, p_guest_token: token })
        if (cancelled || error) return
        const result = data as RoomResponse
        if (result.ok) applyRoom(result)
      } catch {
        // The next poll or realtime event will try again.
      }
    }

    const seed = async () => {
      try {
        const { data, error } = await supabase.rpc('join_room', {
          p_code: code,
          p_guest_token: token,
          p_guest_name: identityRef.current.name,
          p_guest_avatar: identityRef.current.avatar,
        })
        if (cancelled) return
        if (error) throw error

        const result = data as RoomResponse
        if (!result.ok) {
          setJoinError({ error: result.error, message: result.message ?? 'Could not join this table.', match: result.match })
          setStatus('error')
          return
        }

        initialRematchRef.current = result.rematch_code
        applyRoom(result)
        setStatus('ready')

        syncRealtimeAuth()
          .then((client) => {
            if (cancelled) return
            const realtimeChannel = client
              .channel(`match:${code}`)
              .on(
                'postgres_changes',
                { event: 'UPDATE', schema: 'public', table: 'matches', filter: `code=eq.${code}` },
                () => void refresh(),
              )
              .on('broadcast', { event: 'emote' }, (message) => {
                const payload = message.payload as { seat?: unknown; emote?: unknown } | null
                if (payload) showEmote(payload.seat, payload.emote)
              })
              .subscribe((channelStatus) => {
                if (!cancelled && channelStatus === 'SUBSCRIBED') setEmoteReady(true)
              })
            channel = realtimeChannel
            channelRef.current = realtimeChannel
          })
          .catch(() => {
            // Polling below keeps the match in sync when the socket is unavailable.
          })

        pollId = window.setInterval(() => void refresh(), 4000)
      } catch (error) {
        if (cancelled) return
        console.error('[v0] join_room failed', error)
        setJoinError({
          error: 'NETWORK',
          message: 'Could not reach the table. Check your connection and try again.',
        })
        setStatus('error')
      }
    }

    void seed()

    return () => {
      cancelled = true
      if (pollId) window.clearInterval(pollId)
      channelRef.current = null
      if (channel) void supabase.removeChannel(channel)
    }
  }, [code, identityReady, profile?.id, guest?.token, reloadKey, applyRoom, showEmote])

  // Let discs drop in only after the initial position is painted.
  useEffect(() => {
    if (status !== 'ready' || animateDrops) return
    const timer = window.setTimeout(() => setAnimateDrops(true), 80)
    return () => window.clearTimeout(timer)
  }, [status, animateDrops])

  // Sounds + victory confetti follow actual state changes.
  useEffect(() => {
    if (!room) return

    if (room.move_count > previousMovesRef.current) {
      playRef.current('drop')
    }

    if (room.status === 'finished' && previousStatusRef.current && previousStatusRef.current !== 'finished') {
      const won = room.result !== 'draw' && room.result === (room.seat === 1 ? 'p1' : 'p2')
      const tone: SoundName = room.result === 'draw' ? 'draw' : won ? 'win' : 'lose'
      const timer = window.setTimeout(() => playRef.current(tone), 320)
      if (won) setConfetti(true)
      previousStatusRef.current = 'finished'
      previousMovesRef.current = room.move_count
      return () => window.clearTimeout(timer)
    }

    previousStatusRef.current = room.status
    previousMovesRef.current = room.move_count
  }, [room])

  // Opponent accepted a rematch: the old match row now points at the new table.
  useEffect(() => {
    if (status !== 'ready' || !room?.rematch_code) return
    if (room.rematch_code === initialRematchRef.current || navigatedRef.current) return
    navigatedRef.current = true
    toast('Your rival started a rematch — pulling up the new table.')
    playRef.current('match')
    router.push(`/match/${room.rematch_code}`)
  }, [status, room?.rematch_code, router])

  const refreshOnce = async () => {
    const current = roomRef.current
    if (!current) return
    try {
      const { data, error } = await createClient().rpc('get_room_state', {
        p_code: current.code,
        p_guest_token: guestTokenRef.current,
      })
      if (error) return
      const result = data as RoomResponse
      if (result.ok) applyRoom(result)
    } catch {
      // Best effort; polling will catch up.
    }
  }

  const handleDrop = (col: number) => {
    const current = roomRef.current
    if (!current || current.status !== 'active' || current.current_turn !== current.seat || movingRef.current) return
    movingRef.current = true

    void (async () => {
      try {
        const { data, error } = await createClient().rpc('make_move', {
          p_code: current.code,
          p_column: col,
          p_guest_token: guestTokenRef.current,
        })
        if (error) throw error

        const result = data as RoomResponse
        if (result.ok) {
          applyRoom(result)
          return
        }

        if (result.error === 'COLUMN_FULL' || result.error === 'NOT_YOUR_TURN') {
          toast.error(result.message ?? 'That move is not available.')
        }
        if (result.error === 'MATCH_FINISHED' || result.error === 'MATCH_NOT_ACTIVE' || result.error === 'NOT_YOUR_TURN') {
          await refreshOnce()
        } else if (result.error !== 'COLUMN_FULL') {
          toast.error(result.message ?? 'Move was not accepted.')
        }
      } catch (error) {
        console.error('[v0] make_move failed', error)
        toast.error('Could not send your move. Check your connection and try again.')
      } finally {
        movingRef.current = false
      }
    })()
  }

  // Both clients may notice the deadline; the server decides and settles once.
  const claimTimeout = () => {
    const current = roomRef.current
    if (!current || current.status !== 'active' || !current.turn_deadline) return

    const key = `${current.id}:${current.turn_deadline}`
    if (claimedDeadlinesRef.current.has(key)) return
    claimedDeadlinesRef.current.add(key)

    void (async () => {
      try {
        const { data, error } = await createClient().rpc('forfeit_match', {
          p_code: current.code,
          p_guest_token: guestTokenRef.current,
          p_reason: 'timeout',
        })
        if (error) throw error

        const result = data as RoomResponse
        if (result.ok) {
          applyRoom(result)
        } else if (result.error === 'TOO_EARLY') {
          window.setTimeout(() => {
            claimedDeadlinesRef.current.delete(key)
            claimTimeoutRef.current?.()
          }, 700)
        } else if (result.error === 'MATCH_NOT_ACTIVE') {
          await refreshOnce()
        }
      } catch (error) {
        claimedDeadlinesRef.current.delete(key)
        console.error('[v0] timeout claim failed', error)
      }
    })()
  }
  const claimTimeoutRef = useRef(claimTimeout)
  claimTimeoutRef.current = claimTimeout

  const sendEmote = (emote: Emote) => {
    const current = roomRef.current
    if (!current) return
    const seat = current.seat
    showEmote(seat, emote)
    playRef.current('click')

    const channel = channelRef.current
    if (!channel) return
    void (async () => {
      try {
        await channel.send({ type: 'broadcast', event: 'emote', payload: { seat, emote } })
      } catch {
        // The bubble still showed locally; nothing else to recover.
      }
    })()
  }

  const copyToClipboard = (text: string, kind: 'code' | 'invite') => {
    playRef.current('click')
    void (async () => {
      try {
        await navigator.clipboard.writeText(text)
        setCopied(kind)
        toast.success(kind === 'code' ? 'Table code copied.' : 'Invite link copied.')
        if (copyTimerRef.current) window.clearTimeout(copyTimerRef.current)
        copyTimerRef.current = window.setTimeout(() => setCopied(null), 1800)
      } catch {
        toast.error('Could not copy automatically. Select the code and copy it manually.')
      }
    })()
  }

  const handleRematch = () => {
    if (rematching) return
    playRef.current('click')
    setRematching(true)

    void (async () => {
      try {
        const { data, error } = await createClient().rpc('create_rematch', {
          p_code: code,
          p_guest_token: guestTokenRef.current,
        })
        if (error) throw error

        const result = data as RoomResponse
        if (!result.ok) {
          toast.error(result.message ?? 'Could not start a rematch.')
          setRematching(false)
          return
        }

        navigatedRef.current = true
        playRef.current('match')
        router.push(`/match/${result.code}`)
      } catch (error) {
        console.error('[v0] create_rematch failed', error)
        toast.error('Could not start a rematch. Please try again.')
        setRematching(false)
      }
    })()
  }

  const confirmResign = () => {
    if (resigning) return
    setResigning(true)

    void (async () => {
      try {
        const { data, error } = await createClient().rpc('forfeit_match', {
          p_code: code,
          p_guest_token: guestTokenRef.current,
          p_reason: 'resign',
        })
        if (error) throw error

        const result = data as RoomResponse
        if (result.ok) {
          applyRoom(result)
          setConfirmResignOpen(false)
        } else if (result.error === 'MATCH_NOT_ACTIVE') {
          setConfirmResignOpen(false)
          await refreshOnce()
        } else {
          toast.error(result.message ?? 'Could not resign right now.')
        }
      } catch (error) {
        console.error('[v0] forfeit_match failed', error)
        toast.error('Could not resign right now. Check your connection and try again.')
      } finally {
        setResigning(false)
      }
    })()
  }

  // ---- Derived view data -------------------------------------------------
  const mySeat: Seat = room?.seat ?? 1
  const opponentSeat: Seat = otherSeat(mySeat)
  const myName = profile?.username ?? guest?.name ?? 'You'
  const myAvatar: AvatarColor = profile?.avatar_color ?? guest?.avatar ?? (mySeat === 1 ? 'coral' : 'amber')
  const opponentName = opponentSeat === 1 ? (room?.player1_name ?? 'Opponent') : (room?.player2_name ?? 'Opponent')
  const opponentAvatar: AvatarColor =
    (opponentSeat === 1 ? room?.player1_avatar : room?.player2_avatar) ?? 'amber'
  const opponentRegistered = room
    ? (opponentSeat === 1 ? room.player1_id : room.player2_id) !== null
    : false
  const opponentRp = room
    ? opponentSeat === 1
      ? room.player1_rp
      : (room.player2_rp ?? 0)
    : 0
  const myTurn = room?.status === 'active' && room.current_turn === mySeat
  const opponentTurn = room?.status === 'active' && room.current_turn === opponentSeat

  const heading = room ? (room.mode === 'ranked' ? 'Ranked duel' : 'Private table') : `Table ${code}`

  const errorTitle =
    joinError?.error === 'ROOM_NOT_FOUND'
      ? 'No table with that code.'
      : joinError?.error === 'ROOM_FULL'
        ? 'This table is already full.'
        : joinError?.error === 'ROOM_FINISHED'
          ? 'This match has wrapped up.'
          : joinError?.error === 'NETWORK'
            ? 'Could not reach the table.'
            : 'Could not take a seat.'

  const canRetry =
    joinError?.error === 'NETWORK' ||
    joinError?.error === 'IDENTITY_REQUIRED' ||
    joinError?.error === 'PROFILE_MISSING'

  const errorResultLine = (() => {
    const preview = joinError?.match
    if (!preview) return null
    if (joinError?.error === 'ROOM_FULL') return `Hosted by ${preview.player1_name}.`
    if (preview.result === 'draw') return 'It ended in a draw.'
    if (preview.result === 'p1') return `${preview.player1_name} took the win.`
    if (preview.result === 'p2') return `${preview.player2_name ?? 'The challenger'} took the win.`
    return null
  })()

  const openTable = room?.player2_name === null
  const finishedOutcome: 'win' | 'lose' | 'draw' | null =
    room?.status === 'finished' && room.result
      ? room.result === 'draw'
        ? 'draw'
        : room.result === (mySeat === 1 ? 'p1' : 'p2')
          ? 'win'
          : 'lose'
      : null
  const rpDelta = room ? (mySeat === 1 ? room.p1_rp_delta : room.p2_rp_delta) : 0
  const resultReason = !room
    ? ''
    : room.win_reason === 'timeout'
      ? `${finishedOutcome === 'win' ? opponentName : myName}'s clock ran out.`
      : room.win_reason === 'resign'
        ? `${finishedOutcome === 'win' ? opponentName : myName} resigned.`
        : room.win_reason === 'connect4'
          ? finishedOutcome === 'win'
            ? 'Four in a row — beautifully dropped.'
            : `${opponentName} connected four first.`
          : 'Forty-two discs, no four in a row.'

  return (
    <div className="mx-auto">
      <Confetti fire={confetti} />

      <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
        <div className="min-w-0">
          <Link
            href="/"
            onClick={() => playRef.current('click')}
            className="inline-flex items-center gap-1.5 rounded-lg text-xs font-medium text-muted-foreground transition hover:text-foreground"
          >
            <ArrowLeft aria-hidden="true" className="size-3.5" />
            Back to lobby
          </Link>
          <h1 className="mt-2 font-display text-3xl font-semibold tracking-[-0.02em] sm:text-4xl">{heading}</h1>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {room ? (
            <span
              className={cn(
                'inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-[11px] font-semibold',
                room.mode === 'ranked'
                  ? 'border-primary/40 bg-primary/10 text-primary'
                  : 'border-border/70 bg-card/40 text-muted-foreground',
              )}
            >
              {room.mode === 'ranked' ? (
                <>
                  <Swords aria-hidden="true" className="size-3.5" />
                  Ranked
                </>
              ) : (
                <>
                  <Users aria-hidden="true" className="size-3.5" />
                  Private room
                </>
              )}
            </span>
          ) : null}
          <span className="inline-flex items-center gap-1.5 rounded-full border border-border/70 bg-card/40 px-3 py-1 text-[11px] font-semibold text-muted-foreground">
            Table <span className="font-semibold tracking-[0.18em] text-foreground">{code}</span>
          </span>
        </div>
      </div>

      {!identityReady || status === 'loading' ? (
        <div className="glass mx-auto flex max-w-md flex-col items-center rounded-[2rem] px-6 py-12 text-center">
          <Loader2 aria-hidden="true" className="size-6 animate-spin text-accent" />
          <p className="mt-4 text-sm font-medium">Finding your seat…</p>
          <p className="mt-1 text-xs text-muted-foreground">Table {code}</p>
        </div>
      ) : null}

      {status === 'error' ? (
        <div className="glass mx-auto flex max-w-lg flex-col items-center rounded-[2rem] px-6 py-10 text-center sm:px-10">
          <span
            aria-hidden="true"
            className="flex size-14 items-center justify-center rounded-2xl bg-destructive/10 text-destructive"
          >
            <CircleAlert className="size-6" />
          </span>
          <h2 className="mt-4 font-display text-3xl font-semibold">{errorTitle}</h2>
          <p className="mt-2 max-w-sm text-sm leading-relaxed text-muted-foreground">
            {joinError?.message ?? 'This table could not be opened.'}
          </p>
          {errorResultLine ? <p className="mt-2 text-xs font-medium text-muted-foreground">{errorResultLine}</p> : null}
          <div className="mt-6 flex flex-wrap items-center justify-center gap-2">
            <Link
              href="/"
              className="cta-glow inline-flex h-11 items-center justify-center rounded-xl bg-primary px-5 text-sm font-semibold text-primary-foreground transition hover:brightness-105"
            >
              Back to lobby
            </Link>
            {joinError?.error === 'ROOM_FULL' || joinError?.error === 'ROOM_FINISHED' || joinError?.error === 'ROOM_NOT_FOUND' ? (
              <Link
                href="/#private"
                className="inline-flex h-11 items-center justify-center rounded-xl border border-border bg-secondary/50 px-5 text-sm font-semibold transition hover:bg-secondary"
              >
                Open your own table
              </Link>
            ) : null}
            {canRetry ? (
              <button
                type="button"
                onClick={() => setReloadKey((key) => key + 1)}
                className="inline-flex h-11 items-center justify-center rounded-xl border border-border bg-secondary/50 px-5 text-sm font-semibold transition hover:bg-secondary"
              >
                Try again
              </button>
            ) : null}
          </div>
        </div>
      ) : null}

      {status === 'ready' && room && room.status === 'waiting' ? (
        <div className="mx-auto w-full max-w-[480px]">
          <div className="glass rise-in rounded-[2rem] p-6 text-center sm:p-8">
            <span
              aria-hidden="true"
              className="mx-auto flex size-14 items-center justify-center rounded-2xl bg-accent/15 text-accent"
            >
              <Users className="size-6" />
            </span>
            <p className="eyebrow mt-4">
              {openTable ? 'Private table' : 'Rematch table'} · {room.code}
            </p>
            <h2 className="mt-1.5 font-display text-3xl font-semibold leading-tight">
              {openTable ? 'Your table is open.' : 'Seats are set.'}
            </h2>
            <p className="mx-auto mt-2 max-w-sm text-sm leading-relaxed text-muted-foreground">
              {openTable
                ? `Hosted by ${myName}. Share the code or the invite link — the board wakes up the moment your challenger sits down.`
                : `Rematch time. Waiting for ${opponentName} to take their seat — the board unlocks as soon as they arrive.`}
            </p>

            {openTable ? (
              <>
                <div
                  role="img"
                  aria-label={`Table code ${room.code.split('').join(' ')}`}
                  className="mt-5 flex items-center justify-center gap-1.5"
                >
                  {room.code.split('').map((char, index) => (
                    <span
                      key={index}
                      aria-hidden="true"
                      className="flex size-11 items-center justify-center rounded-xl border border-border bg-background/45 font-display text-2xl font-semibold sm:size-12"
                    >
                      {char}
                    </span>
                  ))}
                </div>
                <div className="mt-4 flex flex-col gap-2 sm:flex-row">
                  <button
                    type="button"
                    onClick={() => copyToClipboard(room.code, 'code')}
                    className="inline-flex h-11 items-center justify-center gap-2 rounded-xl border border-border bg-secondary/50 px-4 text-sm font-semibold transition hover:bg-secondary"
                  >
                    {copied === 'code' ? (
                      <Check aria-hidden="true" className="size-4" />
                    ) : (
                      <Copy aria-hidden="true" className="size-4" />
                    )}
                    {copied === 'code' ? 'Code copied' : 'Copy code'}
                  </button>
                  <button
                    type="button"
                    onClick={() => copyToClipboard(`${window.location.origin}/match/${room.code}?invite=1`, 'invite')}
                    className="cta-glow inline-flex h-11 items-center justify-center gap-2 rounded-xl bg-primary px-4 text-sm font-semibold text-primary-foreground transition hover:brightness-105"
                  >
                    {copied === 'invite' ? (
                      <Check aria-hidden="true" className="size-4" />
                    ) : (
                      <Link2 aria-hidden="true" className="size-4" />
                    )}
                    {copied === 'invite' ? 'Invite copied' : 'Copy invite link'}
                  </button>
                </div>
              </>
            ) : null}

            <div
              role="status"
              aria-live="polite"
              className="mt-5 flex items-center justify-center gap-2 text-xs font-medium text-muted-foreground"
            >
              <span aria-hidden="true" className="flex gap-1">
                {[0, 1, 2].map((index) => (
                  <span
                    key={index}
                    className="size-1.5 animate-bounce rounded-full bg-accent"
                    style={{ animationDelay: `${index * 120}ms` }}
                  />
                ))}
              </span>
              {openTable ? 'Waiting for a challenger…' : `${opponentName} is on the way…`}
            </div>
          </div>

          <div className="mt-4 flex justify-center">
            <Link
              href="/"
              className="inline-flex h-10 items-center justify-center rounded-xl px-4 text-sm font-medium text-muted-foreground transition hover:bg-secondary/40 hover:text-foreground"
            >
              Back to lobby
            </Link>
          </div>
        </div>
      ) : null}

      {status === 'ready' && room && room.status !== 'waiting' ? (
        <div className="grid items-start gap-6 md:grid-cols-[minmax(0,1fr)_280px] lg:gap-8">
          <div className="mx-auto w-full max-w-[420px] lg:max-w-[480px]">
            <div className="grid grid-cols-2 gap-2.5">
              <PlayerCard
                name={myName}
                avatarColor={myAvatar}
                seat={mySeat}
                you
                active={myTurn}
                emote={emotes[mySeat]}
                subtitle={
                  profile ? (
                    <>
                      <TierBadge rp={profile.rp} size="xs" />
                    </>
                  ) : (
                    <span>Guest player</span>
                  )
                }
              />
              <PlayerCard
                name={opponentName}
                avatarColor={opponentAvatar}
                seat={opponentSeat}
                active={opponentTurn}
                emote={emotes[opponentSeat]}
                subtitle={
                  opponentRegistered ? (
                    <>
                      <TierBadge rp={opponentRp} size="xs" />
                    </>
                  ) : (
                    <span>Guest player</span>
                  )
                }
              />
            </div>

            <div className="my-3 space-y-2.5">
              {room.status === 'active' && room.turn_deadline ? (
                <TurnTimer
                  deadline={room.turn_deadline}
                  totalSeconds={room.turn_seconds}
                  skewMs={skewMs}
                  active={room.status === 'active'}
                  label={myTurn ? 'Your turn clock' : `${opponentName}'s turn clock`}
                  onExpire={claimTimeout}
                />
              ) : null}

              <div
                role="status"
                aria-live="polite"
                className="flex min-h-5 items-center justify-center text-xs font-medium text-muted-foreground"
              >
                {room.status === 'finished' ? (
                  'Match complete'
                ) : myTurn ? (
                  <span className="font-semibold text-foreground">Your move — pick a column.</span>
                ) : (
                  <span className="inline-flex items-center gap-1.5">
                    {opponentName} is thinking
                    <span aria-hidden="true" className="inline-flex gap-0.5">
                      {[0, 1, 2].map((index) => (
                        <span
                          key={index}
                          className="size-1 animate-bounce rounded-full bg-muted-foreground"
                          style={{ animationDelay: `${index * 120}ms` }}
                        />
                      ))}
                    </span>
                  </span>
                )}
              </div>
            </div>

            <div className="relative">
              <Board
                board={asBoard(room.board)}
                onDrop={handleDrop}
                disabled={!myTurn}
                previewSeat={myTurn ? mySeat : null}
                winningCells={room.winning_cells}
                animateDrops={animateDrops}
                ariaLabel={`Online Connect Four match at table ${room.code}`}
              />

              {room.status === 'finished' && finishedOutcome ? (
                <ResultOverlay
                  tone={finishedOutcome === 'win' ? 'win' : finishedOutcome === 'lose' ? 'lose' : 'draw'}
                  eyebrow="Match complete"
                  title={finishedOutcome === 'win' ? 'You win!' : finishedOutcome === 'lose' ? 'Tough break.' : 'All square.'}
                  subtitle={
                    <>
                      {resultReason}
                      {room.mode === 'ranked' ? (
                        <span className="mt-1.5 block">
                          RP change:{' '}
                          <span
                            className={cn(
                              'font-semibold',
                              rpDelta > 0 ? 'text-accent' : rpDelta < 0 ? 'text-primary' : 'text-foreground',
                            )}
                          >
                            {rpDelta > 0 ? `+${rpDelta}` : rpDelta}
                          </span>
                        </span>
                      ) : (
                        <span className="mt-1.5 block text-xs">Private table — no RP changed.</span>
                      )}
                    </>
                  }
                >
                  <button
                    type="button"
                    onClick={handleRematch}
                    disabled={rematching}
                    className="cta-glow inline-flex h-11 items-center justify-center gap-2 rounded-xl bg-primary px-4 text-sm font-semibold text-primary-foreground transition hover:brightness-105 disabled:opacity-60"
                  >
                    {rematching ? (
                      <Loader2 aria-hidden="true" className="size-4 animate-spin" />
                    ) : (
                      <RotateCcw aria-hidden="true" className="size-4" />
                    )}
                    {rematching ? 'Setting up…' : 'Instant rematch'}
                  </button>
                  <Link
                    href="/"
                    className="inline-flex h-10 items-center justify-center rounded-xl border border-border bg-secondary/50 px-4 text-sm font-semibold transition hover:bg-secondary"
                  >
                    Back to lobby
                  </Link>
                </ResultOverlay>
              ) : null}
            </div>
          </div>

          <aside className={cn('glass rounded-[1.75rem] p-5', SCROLL_TOP)}>
            <p className="eyebrow">{room.mode === 'ranked' ? 'Ranked match' : 'Private room'}</p>
            <h2 className="mt-1 font-display text-2xl font-semibold">
              {room.mode === 'ranked' ? 'Season ladder' : `Table ${room.code}`}
            </h2>

            <dl className="mt-4 space-y-2.5 text-sm">
              <div className="flex items-center justify-between gap-3">
                <dt className="text-muted-foreground">Moves played</dt>
                <dd className="font-semibold tabular-nums">{room.move_count}</dd>
              </div>
              <div className="flex items-center justify-between gap-3">
                <dt className="text-muted-foreground">Turn clock</dt>
                <dd className="font-semibold">{room.turn_seconds}s</dd>
              </div>
              <div className="flex items-center justify-between gap-3">
                <dt className="text-muted-foreground">Stakes</dt>
                <dd className="font-semibold">
                  {room.mode === 'ranked' ? 'Ranked RP' : 'Bragging rights'}
                </dd>
              </div>
            </dl>

            {room.mode === 'private' && room.status !== 'finished' ? (
              <button
                type="button"
                onClick={() => copyToClipboard(`${window.location.origin}/match/${room.code}?invite=1`, 'invite')}
                className="mt-4 inline-flex h-10 w-full items-center justify-center gap-2 rounded-xl border border-border bg-secondary/50 text-sm font-semibold transition hover:bg-secondary"
              >
                {copied === 'invite' ? (
                  <Check aria-hidden="true" className="size-4" />
                ) : (
                  <Copy aria-hidden="true" className="size-4" />
                )}
                {copied === 'invite' ? 'Invite copied' : 'Copy invite link'}
              </button>
            ) : null}

            <div className="mt-5">
              <p className="mb-2 text-xs font-semibold text-muted-foreground">Quick reactions</p>
              <EmoteBar onEmote={sendEmote} disabled={!emoteReady} />
            </div>

            <div className="mt-5 border-t border-border/70 pt-4">
              {room.status === 'active' ? (
                <button
                  type="button"
                  onClick={() => setConfirmResignOpen(true)}
                  className="inline-flex h-10 w-full items-center justify-center gap-2 rounded-xl border border-destructive/30 bg-destructive/10 text-sm font-semibold text-destructive transition hover:bg-destructive/15"
                >
                  <Flag aria-hidden="true" className="size-4" />
                  Resign
                </button>
              ) : room.status === 'finished' ? (
                <div className="space-y-2">
                  <button
                    type="button"
                    onClick={handleRematch}
                    disabled={rematching}
                    className="cta-glow inline-flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-primary px-4 text-sm font-semibold text-primary-foreground transition hover:brightness-105 disabled:opacity-60"
                  >
                    {rematching ? (
                      <Loader2 aria-hidden="true" className="size-4 animate-spin" />
                    ) : (
                      <RotateCcw aria-hidden="true" className="size-4" />
                    )}
                    {rematching ? 'Setting up…' : 'Rematch'}
                  </button>
                  <Link
                    href="/"
                    className="inline-flex h-10 w-full items-center justify-center rounded-xl border border-border bg-secondary/50 px-4 text-sm font-semibold transition hover:bg-secondary"
                  >
                    Back to lobby
                  </Link>
                </div>
              ) : (
                <Link
                  href="/"
                  className="inline-flex h-10 w-full items-center justify-center rounded-xl border border-border bg-secondary/50 px-4 text-sm font-semibold transition hover:bg-secondary"
                >
                  Leave table
                </Link>
              )}
            </div>

            <p className="mt-3 text-xs leading-relaxed text-muted-foreground">
              {room.mode === 'ranked'
                ? 'Win to gain RP and lose less against lower ranks. Resigning or timing out adds a small forfeit penalty.'
                : 'Private games never change RP. Seats swap after every rematch and the opening alternates.'}
            </p>
          </aside>
        </div>
      ) : null}

      <ConfirmDialog
        open={confirmResignOpen}
        onOpenChange={setConfirmResignOpen}
        title="Resign this match?"
        description={
          room?.mode === 'ranked'
            ? 'This counts as a forfeit. Your opponent takes the win and you lose RP, including a small forfeit penalty.'
            : 'Your opponent takes the win. Private tables do not change RP.'
        }
        confirmLabel="Resign"
        destructive
        busy={resigning}
        onConfirm={confirmResign}
      />
    </div>
  )
}
