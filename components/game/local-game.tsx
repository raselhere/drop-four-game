'use client'

import { useEffect, useId, useRef, useState, type CSSProperties } from 'react'
import { Pencil, Play, RotateCcw, Undo2 } from 'lucide-react'

import { Board } from '@/components/game/board'
import { Confetti } from '@/components/game/confetti'
import { ResultOverlay } from '@/components/game/result-overlay'
import { ConfirmDialog } from '@/components/ui/confirm-dialog'
import { useSound, type SoundName } from '@/hooks/use-sound'
import type { Seat } from '@/lib/connect4/engine'
import {
  applySeatMove,
  createGameState,
  undoOne,
  type GameState,
} from '@/lib/connect4/game-state'
import { sanitizeDisplayName } from '@/lib/format'
import { cn } from '@/lib/utils'

type NameMap = Record<Seat, string>

const FALLBACK_NAMES: NameMap = { 1: 'Player 1', 2: 'Player 2' }

function openingSeatForRound(round: number): Seat {
  return round % 2 === 1 ? 1 : 2
}

export function LocalGame() {
  const { play } = useSound()
  const nameId1 = useId()
  const nameId2 = useId()

  const [names, setNames] = useState<NameMap>({ 1: 'Player 1', 2: 'Player 2' })
  const [scores, setScores] = useState<Record<Seat, number>>({ 1: 0, 2: 0 })
  const [round, setRound] = useState(1)
  const [game, setGame] = useState<GameState>(() => createGameState(1))
  const [confetti, setConfetti] = useState(false)
  const [confirmResetOpen, setConfirmResetOpen] = useState(false)

  const playRef = useRef(play)
  const previousStatusRef = useRef<GameState['status']>('playing')
  const previousMovesRef = useRef(0)
  const scoredRoundRef = useRef(0)

  useEffect(() => {
    playRef.current = play
  }, [play])

  const displayName = (seat: Seat) => sanitizeDisplayName(names[seat], FALLBACK_NAMES[seat])
  const starterSeat = openingSeatForRound(round)

  // Award the round point exactly once.
  useEffect(() => {
    if (game.status !== 'finished' || scoredRoundRef.current === round) return
    scoredRoundRef.current = round
    if (game.winner) {
      const winner = game.winner
      setScores((previous) => ({ ...previous, [winner]: previous[winner] + 1 }))
      setConfetti(true)
    }
  }, [game.status, game.winner, round])

  // Drop thud, win chime, or draw tone.
  useEffect(() => {
    if (game.moveCount > previousMovesRef.current) {
      playRef.current('drop')
    }

    if (game.status === 'finished' && previousStatusRef.current === 'playing') {
      const tone: SoundName = game.winner ? 'win' : 'draw'
      const timer = window.setTimeout(() => playRef.current(tone), 320)
      previousStatusRef.current = 'finished'
      previousMovesRef.current = game.moveCount
      return () => window.clearTimeout(timer)
    }

    previousStatusRef.current = game.status
    previousMovesRef.current = game.moveCount
  }, [game])

  const handleDrop = (col: number) => {
    if (game.status !== 'playing') return
    setGame((previous) => applySeatMove(previous, col, previous.turn))
  }

  const handleUndo = () => {
    if (game.status !== 'playing' || game.history.length === 0) return
    playRef.current('undo')
    setConfetti(false)
    setGame((previous) => undoOne(previous))
  }

  const startNextRound = () => {
    const nextRound = round + 1
    previousStatusRef.current = 'playing'
    previousMovesRef.current = 0
    setRound(nextRound)
    setGame(createGameState(openingSeatForRound(nextRound)))
    setConfetti(false)
    playRef.current('click')
  }

  const resetMatch = () => {
    setConfirmResetOpen(false)
    scoredRoundRef.current = 0
    previousStatusRef.current = 'playing'
    previousMovesRef.current = 0
    setRound(1)
    setScores({ 1: 0, 2: 0 })
    setGame(createGameState(1))
    setConfetti(false)
    playRef.current('click')
  }

  const handleNameChange = (seat: Seat, value: string) => {
    setNames((previous) => ({ ...previous, [seat]: value }))
  }

  const handleNameBlur = (seat: Seat) => {
    setNames((previous) => ({
      ...previous,
      [seat]: sanitizeDisplayName(previous[seat], FALLBACK_NAMES[seat]),
    }))
  }

  const canUndo = game.status === 'playing' && game.history.length > 0
  const hasProgress =
    game.moveCount > 0 || scores[1] > 0 || scores[2] > 0 || round > 1 || game.history.length > 0
  const activeSeat = game.status === 'playing' ? game.turn : null

  const scoreCard = (seat: Seat) => {
    const name = names[seat]
    const active = activeSeat === seat
    const seatColor = seat === 1 ? 'var(--coral)' : 'var(--amber)'
    const inputId = seat === 1 ? nameId1 : nameId2
    const label = seat === 1 ? 'Coral' : 'Amber'

    return (
      <div
        style={{ '--seat-color': seatColor } as CSSProperties}
        className={cn(
          'min-w-0 rounded-2xl border px-3 py-3 transition-colors duration-200',
          active
            ? 'border-[color:var(--seat-color)] bg-secondary/70 shadow-[0_0_26px_-12px_var(--seat-color)]'
            : 'border-border/70 bg-card/40',
        )}
      >
        <div className="flex items-center justify-between gap-2">
          <div className="flex min-w-0 flex-1 items-center gap-2.5">
            <span aria-hidden="true" className={cn('disc size-8 shrink-0', seat === 1 ? 'disc-coral' : 'disc-amber')} />
            <div className="min-w-0 flex-1">
              <label htmlFor={inputId} className="sr-only">
                {label} player name
              </label>
              <input
                id={inputId}
                value={name}
                onChange={(event) => handleNameChange(seat, event.target.value)}
                onBlur={() => handleNameBlur(seat)}
                maxLength={16}
                autoComplete="off"
                spellCheck={false}
                placeholder={FALLBACK_NAMES[seat]}
                className="-mx-1 w-full min-w-0 truncate rounded-lg bg-transparent px-1 py-0.5 text-sm font-semibold outline-none transition hover:bg-secondary/50 focus-visible:bg-background/60 focus-visible:ring-2 focus-visible:ring-ring"
              />
              <p className="mt-0.5 flex items-center gap-1 text-[11px] text-muted-foreground">
                <Pencil aria-hidden="true" className="size-2.5" />
                {active ? 'On the clock' : `${label} discs`}
              </p>
            </div>
          </div>
          <span
            className="shrink-0 font-display text-3xl font-semibold leading-none tabular-nums"
            aria-label={`${displayName(seat)} has ${scores[seat]} points`}
          >
            {scores[seat]}
          </span>
        </div>
      </div>
    )
  }

  return (
    <div className="mx-auto">
      <Confetti fire={confetti} />

      <header className="mb-6 flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="eyebrow">Two players, one device</p>
          <h1 className="mt-1 font-display text-4xl font-semibold tracking-[-0.02em] sm:text-5xl">Pass &amp; Play</h1>
        </div>
        <p className="max-w-sm text-sm leading-relaxed text-muted-foreground">
          Hand the device back and forth. Points carry across rounds and the opening alternates every time.
        </p>
      </header>

      <div className="grid items-start gap-6 md:grid-cols-[minmax(0,1fr)_280px] lg:gap-8">
        <div className="mx-auto w-full max-w-[420px] lg:max-w-[480px]">
          <div className="grid grid-cols-2 gap-2.5">
            {scoreCard(1)}
            {scoreCard(2)}
          </div>

          <div className="my-3 flex min-h-7 items-center justify-center" role="status" aria-live="polite">
            {game.status === 'finished' ? (
              <span className="text-xs font-medium text-muted-foreground">Round {round} complete</span>
            ) : (
              <span className="text-center text-xs font-medium text-muted-foreground">
                <span className="font-semibold text-foreground">{displayName(game.turn)}</span>
                &apos;s turn — drop a {game.turn === 1 ? 'coral' : 'amber'} disc.
              </span>
            )}
          </div>

          <div className="relative">
            <Board
              board={game.board}
              onDrop={handleDrop}
              disabled={game.status !== 'playing'}
              previewSeat={game.status === 'playing' ? game.turn : null}
              winningCells={game.winningCells}
              ariaLabel="Pass and play Connect Four board"
            />

            {game.status === 'finished' ? (
              game.winner ? (
                <ResultOverlay
                  tone="win"
                  eyebrow={`Round ${round}`}
                  title={`${displayName(game.winner)} takes it.`}
                  subtitle="Four in a row, and the point is on the board. Ready for the next round?"
                >
                  <button
                    type="button"
                    onClick={startNextRound}
                    className="cta-glow inline-flex h-11 items-center justify-center gap-2 rounded-xl bg-primary px-4 text-sm font-semibold text-primary-foreground transition hover:brightness-105"
                  >
                    <Play aria-hidden="true" className="size-4" />
                    Next round
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmResetOpen(true)}
                    className="inline-flex h-10 items-center justify-center rounded-xl border border-border bg-secondary/50 px-4 text-sm font-semibold transition hover:bg-secondary"
                  >
                    Reset match
                  </button>
                </ResultOverlay>
              ) : (
                <ResultOverlay
                  tone="draw"
                  eyebrow={`Round ${round}`}
                  title="All filled up."
                  subtitle="Forty-two discs and no four in a row. Nobody scores this round."
                >
                  <button
                    type="button"
                    onClick={startNextRound}
                    className="cta-glow inline-flex h-11 items-center justify-center gap-2 rounded-xl bg-primary px-4 text-sm font-semibold text-primary-foreground transition hover:brightness-105"
                  >
                    <Play aria-hidden="true" className="size-4" />
                    Next round
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmResetOpen(true)}
                    className="inline-flex h-10 items-center justify-center rounded-xl border border-border bg-secondary/50 px-4 text-sm font-semibold transition hover:bg-secondary"
                  >
                    Reset match
                  </button>
                </ResultOverlay>
              )
            ) : null}
          </div>
        </div>

        <aside className="glass rounded-[1.75rem] p-5 md:sticky md:top-24">
          <p className="eyebrow">Round {round}</p>
          <h2 className="mt-1 font-display text-2xl font-semibold">Table notes</h2>

          <dl className="mt-4 space-y-3.5 text-sm">
            <div>
              <dt className="font-medium">Alternating opens</dt>
              <dd className="mt-0.5 text-xs leading-relaxed text-muted-foreground">
                {displayName(starterSeat)} opens this round. The first seat switches every round.
              </dd>
            </div>
            <div>
              <dt className="font-medium">Score across rounds</dt>
              <dd className="mt-0.5 text-xs leading-relaxed text-muted-foreground">
                Every four adds a point. A full board with no four is a draw and scores nothing.
              </dd>
            </div>
            <div>
              <dt className="font-medium">Editable names</dt>
              <dd className="mt-0.5 text-xs leading-relaxed text-muted-foreground">
                Tap either name above the board to change it. Names stay for the whole session.
              </dd>
            </div>
          </dl>

          <div className="mt-5 space-y-2">
            <button
              type="button"
              onClick={handleUndo}
              disabled={!canUndo}
              className="inline-flex h-11 w-full items-center justify-center gap-2 rounded-xl border border-border bg-secondary/50 text-sm font-semibold transition hover:bg-secondary disabled:pointer-events-none disabled:opacity-40"
            >
              <Undo2 aria-hidden="true" className="size-4" />
              Undo last drop
            </button>
            <button
              type="button"
              onClick={() => setConfirmResetOpen(true)}
              disabled={!hasProgress}
              className="inline-flex h-10 w-full items-center justify-center gap-2 rounded-xl text-sm font-medium text-muted-foreground transition hover:bg-secondary/40 hover:text-foreground disabled:pointer-events-none disabled:opacity-40"
            >
              <RotateCcw aria-hidden="true" className="size-4" />
              Reset match
            </button>
          </div>

          <p className="mt-4 text-xs leading-relaxed text-muted-foreground">
            Undo is available while a round is live and takes back one drop at a time. The next round starts with the
            other seat.
          </p>
        </aside>
      </div>

      <ConfirmDialog
        open={confirmResetOpen}
        onOpenChange={setConfirmResetOpen}
        title="Reset the table?"
        description={`Both scores go back to zero${round > 1 ? `, round ${round} ends` : ''}, and round one restarts with ${displayName(1)} opening.`}
        confirmLabel="Reset match"
        destructive
        onConfirm={resetMatch}
      />
    </div>
  )
}
