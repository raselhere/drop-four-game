'use client'

import { useEffect, useRef, useState } from 'react'
import {
  Bot,
  Brain,
  Loader2,
  Play,
  Rabbit,
  RotateCcw,
  Shuffle,
  Target,
  Undo2,
  User,
  type LucideIcon,
} from 'lucide-react'

import { Board } from '@/components/game/board'
import { Confetti } from '@/components/game/confetti'
import { PlayerCard } from '@/components/game/player-card'
import { ResultOverlay } from '@/components/game/result-overlay'
import { useApp } from '@/components/providers/app-provider'
import { useSound, type SoundName } from '@/hooks/use-sound'
import { chooseAIMove, type Difficulty } from '@/lib/connect4/ai'
import {
  applySeatMove,
  createGameState,
  undoForHuman,
  type GameState,
} from '@/lib/connect4/game-state'
import { DIFFICULTY_LABELS } from '@/lib/constants'
import type { Seat } from '@/lib/types'
import { cn } from '@/lib/utils'

type Phase = 'setup' | 'game'
type FirstChoice = 'you' | 'ai' | 'random'

const HUMAN_SEAT: Seat = 1
const AI_SEAT: Seat = 2
const AI_NAME = 'Mochi'

const DIFFICULTIES: Array<{
  id: Difficulty
  icon: LucideIcon
  blurb: string
  note: string
}> = [
  {
    id: 'easy',
    icon: Rabbit,
    blurb: 'Mostly instinct with a little defense. Perfect for a first game or a warm-up.',
    note: 'Takes wins · usually blocks',
  },
  {
    id: 'medium',
    icon: Target,
    blurb: 'Reads two or three moves ahead and punishes loose threats.',
    note: '3-ply lookahead',
  },
  {
    id: 'hard',
    icon: Brain,
    blurb: 'Center-first, ruthless on threats, and always thinking a few moves further.',
    note: '6-ply alpha-beta minimax',
  },
]

const FIRST_OPTIONS: Array<{ id: FirstChoice; label: string; hint: string; icon: LucideIcon }> = [
  { id: 'you', label: 'You', hint: 'Coral opens', icon: User },
  { id: 'ai', label: 'Mochi', hint: 'Amber opens', icon: Bot },
  { id: 'random', label: 'Random', hint: 'Coin flip', icon: Shuffle },
]

export function AIGame() {
  const { profile, guest } = useApp()
  const { play } = useSound()

  const [phase, setPhase] = useState<Phase>('setup')
  const [difficulty, setDifficulty] = useState<Difficulty>('medium')
  const [firstChoice, setFirstChoice] = useState<FirstChoice>('you')
  const [game, setGame] = useState<GameState>(() => createGameState(HUMAN_SEAT))
  const [thinking, setThinking] = useState(false)
  const [confetti, setConfetti] = useState(false)

  const playRef = useRef(play)
  const previousStatusRef = useRef<GameState['status']>('playing')
  const previousMovesRef = useRef(0)

  useEffect(() => {
    playRef.current = play
  }, [play])

  const humanName = profile?.username ?? guest?.name ?? 'You'
  const humanAvatar = profile?.avatar_color ?? guest?.avatar ?? 'coral'

  const startRound = (overrides?: { difficulty?: Difficulty; first?: FirstChoice }) => {
    const nextDifficulty = overrides?.difficulty ?? difficulty
    const nextFirst = overrides?.first ?? firstChoice
    const starter: Seat =
      nextFirst === 'you'
        ? HUMAN_SEAT
        : nextFirst === 'ai'
          ? AI_SEAT
          : Math.random() < 0.5
            ? HUMAN_SEAT
            : AI_SEAT

    setDifficulty(nextDifficulty)
    setFirstChoice(nextFirst)
    previousStatusRef.current = 'playing'
    previousMovesRef.current = 0
    setGame(createGameState(starter))
    setThinking(false)
    setConfetti(false)
    setPhase('game')
    playRef.current('click')
  }

  const backToSetup = () => {
    setPhase('setup')
    setThinking(false)
    setConfetti(false)
    playRef.current('click')
  }

  // Starting a round from the bottom of the setup card should reveal the board.
  useEffect(() => {
    if (phase === 'game') window.scrollTo({ top: 0 })
  }, [phase])

  // AI turn: wait a beat, then drop for Mochi. Timers are cleared on undo/unmount.
  useEffect(() => {
    if (phase !== 'game' || game.status !== 'playing' || game.turn !== AI_SEAT) return

    setThinking(true)
    const delay = difficulty === 'hard' ? 560 : 440
    const timer = window.setTimeout(() => {
      setGame((previous) => {
        if (previous.status !== 'playing' || previous.turn !== AI_SEAT) return previous
        const column = chooseAIMove(previous.board, AI_SEAT, difficulty)
        return column >= 0 ? applySeatMove(previous, column, AI_SEAT) : previous
      })
      setThinking(false)
    }, delay)

    return () => {
      window.clearTimeout(timer)
      setThinking(false)
    }
  }, [phase, game.status, game.turn, game.board, difficulty])

  // Sounds + confetti follow actual state transitions.
  useEffect(() => {
    if (phase !== 'game') return

    if (game.moveCount > previousMovesRef.current) {
      playRef.current('drop')
    }

    if (game.status === 'finished' && previousStatusRef.current === 'playing') {
      const tone: SoundName = game.winner === null ? 'draw' : game.winner === HUMAN_SEAT ? 'win' : 'lose'
      const timer = window.setTimeout(() => playRef.current(tone), 320)
      if (game.winner === HUMAN_SEAT) setConfetti(true)
      previousStatusRef.current = 'finished'
      previousMovesRef.current = game.moveCount
      return () => window.clearTimeout(timer)
    }

    previousStatusRef.current = game.status
    previousMovesRef.current = game.moveCount
  }, [game, phase])

  const humanTurn =
    phase === 'game' && game.status === 'playing' && game.turn === HUMAN_SEAT && !thinking
  const canUndo =
    phase === 'game' &&
    game.status === 'playing' &&
    game.history.some((snapshot) => snapshot.turn === HUMAN_SEAT)

  const handleDrop = (col: number) => {
    if (!humanTurn) return
    setGame((previous) =>
      previous.status === 'playing' && previous.turn === HUMAN_SEAT
        ? applySeatMove(previous, col, HUMAN_SEAT)
        : previous,
    )
  }

  const handleUndo = () => {
    if (!canUndo) return
    playRef.current('undo')
    setGame((previous) => undoForHuman(previous, HUMAN_SEAT))
  }

  const difficultyLabel = DIFFICULTY_LABELS[difficulty]

  return (
    <div className="mx-auto">
      <Confetti fire={confetti} />

      <header className="mb-6 flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="eyebrow">Solo table</p>
          <h1 className="mt-1 font-display text-4xl font-semibold tracking-[-0.02em] sm:text-5xl">Play vs AI</h1>
        </div>
        <p className="max-w-sm text-sm leading-relaxed text-muted-foreground">
          No queue, no clock. Pick a brain to face, settle in, and take your time.
        </p>
      </header>

      {phase === 'setup' ? (
        <section
          aria-labelledby="ai-setup-heading"
          className="glass rise-in mx-auto max-w-3xl rounded-[2rem] p-5 sm:p-8"
        >
          <h2 id="ai-setup-heading" className="font-display text-2xl font-semibold sm:text-3xl">
            Choose your opponent
          </h2>
          <p className="mt-1.5 text-sm leading-relaxed text-muted-foreground">
            All three take an immediate win and read obvious threats. The difference is how far ahead they look.
          </p>

          <div role="group" aria-label="AI difficulty" className="mt-5 grid gap-3 md:grid-cols-3">
            {DIFFICULTIES.map((option) => {
              const selected = difficulty === option.id
              const Icon = option.icon
              return (
                <button
                  key={option.id}
                  type="button"
                  aria-pressed={selected}
                  onClick={() => {
                    setDifficulty(option.id)
                    play('click')
                  }}
                  className={cn(
                    'flex flex-col rounded-2xl border p-4 text-left transition',
                    selected
                      ? 'border-accent bg-accent/10 shadow-[0_0_34px_-20px_var(--accent)]'
                      : 'border-border/70 bg-background/25 hover:border-border hover:bg-secondary/30',
                  )}
                >
                  <span className="flex items-center justify-between gap-2">
                    <span
                      aria-hidden="true"
                      className={cn(
                        'flex size-10 items-center justify-center rounded-xl',
                        selected ? 'bg-accent/20 text-accent' : 'bg-secondary/60 text-muted-foreground',
                      )}
                    >
                      <Icon className="size-5" strokeWidth={2.1} />
                    </span>
                    {selected ? (
                      <span className="rounded-full bg-accent/20 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-accent">
                        Selected
                      </span>
                    ) : null}
                  </span>
                  <span className="mt-3 text-base font-semibold">{DIFFICULTY_LABELS[option.id]}</span>
                  <span className="mt-1 text-sm leading-relaxed text-muted-foreground">{option.blurb}</span>
                  <span className="mt-3 text-[11px] font-medium text-muted-foreground/80">{option.note}</span>
                </button>
              )
            })}
          </div>

          <div className="mt-6">
            <p id="first-label" className="text-xs font-semibold text-muted-foreground">
              Who goes first?
            </p>
            <div role="group" aria-labelledby="first-label" className="mt-2 grid grid-cols-3 gap-2">
              {FIRST_OPTIONS.map((option) => {
                const selected = firstChoice === option.id
                const Icon = option.icon
                return (
                  <button
                    key={option.id}
                    type="button"
                    aria-pressed={selected}
                    onClick={() => {
                      setFirstChoice(option.id)
                      play('click')
                    }}
                    className={cn(
                      'flex h-14 items-center gap-2.5 rounded-2xl border px-3 text-left transition',
                      selected
                        ? 'border-accent bg-accent/10'
                        : 'border-border/70 bg-background/25 hover:border-border hover:bg-secondary/30',
                    )}
                  >
                    <Icon
                      aria-hidden="true"
                      className={cn('size-4 shrink-0', selected ? 'text-accent' : 'text-muted-foreground')}
                    />
                    <span className="min-w-0">
                      <span className="block text-sm font-semibold leading-tight">{option.label}</span>
                      <span className="block truncate text-[11px] text-muted-foreground">{option.hint}</span>
                    </span>
                  </button>
                )
              })}
            </div>
          </div>

          <div className="mt-7 flex flex-col items-stretch gap-3 sm:flex-row sm:items-center sm:justify-between">
            <button
              type="button"
              onClick={() => startRound()}
              className="cta-glow inline-flex h-12 items-center justify-center gap-2 rounded-2xl bg-primary px-6 text-sm font-semibold text-primary-foreground transition hover:brightness-105 sm:w-auto"
            >
              <Play aria-hidden="true" className="size-4" />
              Start a round
            </button>
            <p className="text-xs leading-relaxed text-muted-foreground">
              Free play · no RP on the line · undo is always available
            </p>
          </div>
        </section>
      ) : (
        <div className="grid items-start gap-6 md:grid-cols-[minmax(0,1fr)_280px] lg:gap-8">
          <div className="mx-auto w-full max-w-[420px] lg:max-w-[480px]">
            <div className="grid grid-cols-2 gap-2.5">
              <PlayerCard
                name={humanName}
                avatarColor={humanAvatar}
                seat={HUMAN_SEAT}
                you
                active={humanTurn}
                subtitle="Coral · first to four"
              />
              <PlayerCard
                name={AI_NAME}
                avatarColor="amber"
                seat={AI_SEAT}
                active={phase === 'game' && game.status === 'playing' && game.turn === AI_SEAT}
                subtitle={
                  <span className="inline-flex items-center gap-1">
                    <Brain aria-hidden="true" className="size-3" />
                    {difficultyLabel}
                  </span>
                }
                trailing={
                  thinking ? (
                    <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-accent">
                      <Loader2 aria-hidden="true" className="size-3 animate-spin" />
                      Thinking
                    </span>
                  ) : null
                }
              />
            </div>

            <div className="my-3 flex min-h-7 items-center justify-center" role="status" aria-live="polite">
              {game.status === 'finished' ? (
                <span className="text-xs font-medium text-muted-foreground">Round complete</span>
              ) : thinking ? (
                <span className="inline-flex items-center gap-2 text-xs font-semibold text-accent">
                  <span aria-hidden="true" className="flex gap-1">
                    {[0, 1, 2].map((index) => (
                      <span
                        key={index}
                        className="size-1.5 animate-bounce rounded-full bg-accent"
                        style={{ animationDelay: `${index * 120}ms` }}
                      />
                    ))}
                  </span>
                  {AI_NAME} is thinking…
                </span>
              ) : (
                <span className="text-xs font-medium text-muted-foreground">
                  {game.turn === HUMAN_SEAT ? 'Your move — pick a column.' : 'Amber to move.'}
                </span>
              )}
            </div>

            <div className="relative">
              <Board
                board={game.board}
                onDrop={handleDrop}
                disabled={!humanTurn}
                previewSeat={humanTurn ? HUMAN_SEAT : null}
                winningCells={game.winningCells}
                ariaLabel="Play against Mochi, the Drop Four AI"
              />

              {game.status === 'finished' ? (
                game.winner === HUMAN_SEAT ? (
                  <ResultOverlay
                    tone="win"
                    eyebrow="Round complete"
                    title="You cracked it."
                    subtitle={
                      <>
                        Four in a row on{' '}
                        <span className="font-semibold text-foreground">{difficultyLabel}</span> difficulty. Ready for
                        the next one?
                      </>
                    }
                  >
                    <button
                      type="button"
                      onClick={() => startRound()}
                      className="cta-glow inline-flex h-11 items-center justify-center gap-2 rounded-xl bg-primary px-4 text-sm font-semibold text-primary-foreground transition hover:brightness-105"
                    >
                      <Play aria-hidden="true" className="size-4" />
                      Play again
                    </button>
                    <button
                      type="button"
                      onClick={backToSetup}
                      className="inline-flex h-10 items-center justify-center rounded-xl border border-border bg-secondary/50 px-4 text-sm font-semibold transition hover:bg-secondary"
                    >
                      Change setup
                    </button>
                  </ResultOverlay>
                ) : game.winner === AI_SEAT ? (
                  <ResultOverlay
                    tone="lose"
                    eyebrow="Round complete"
                    title="Mochi got four."
                    subtitle="Shake it off. Take back a turn next round, or dial the difficulty down while you warm up."
                  >
                    <button
                      type="button"
                      onClick={() => startRound()}
                      className="cta-glow inline-flex h-11 items-center justify-center gap-2 rounded-xl bg-primary px-4 text-sm font-semibold text-primary-foreground transition hover:brightness-105"
                    >
                      <Play aria-hidden="true" className="size-4" />
                      Play again
                    </button>
                    <button
                      type="button"
                      onClick={backToSetup}
                      className="inline-flex h-10 items-center justify-center rounded-xl border border-border bg-secondary/50 px-4 text-sm font-semibold transition hover:bg-secondary"
                    >
                      Change setup
                    </button>
                  </ResultOverlay>
                ) : (
                  <ResultOverlay
                    tone="draw"
                    eyebrow="Round complete"
                    title="Dead even."
                    subtitle="All 42 slots filled and nobody connected four. Rare company."
                  >
                    <button
                      type="button"
                      onClick={() => startRound()}
                      className="cta-glow inline-flex h-11 items-center justify-center gap-2 rounded-xl bg-primary px-4 text-sm font-semibold text-primary-foreground transition hover:brightness-105"
                    >
                      <Play aria-hidden="true" className="size-4" />
                      Play again
                    </button>
                    <button
                      type="button"
                      onClick={backToSetup}
                      className="inline-flex h-10 items-center justify-center rounded-xl border border-border bg-secondary/50 px-4 text-sm font-semibold transition hover:bg-secondary"
                    >
                      Change setup
                    </button>
                  </ResultOverlay>
                )
              ) : null}
            </div>
          </div>

          <aside className="glass rounded-[1.75rem] p-5 md:sticky md:top-24">
            <p className="eyebrow">Session</p>
            <h2 className="mt-1 font-display text-2xl font-semibold">Solo table</h2>

            <dl className="mt-4 space-y-3 text-sm">
              <div className="flex items-center justify-between gap-3">
                <dt className="text-muted-foreground">Opponent</dt>
                <dd className="font-semibold">{AI_NAME}</dd>
              </div>
              <div className="flex items-center justify-between gap-3">
                <dt className="text-muted-foreground">Difficulty</dt>
                <dd className="font-semibold">{difficultyLabel}</dd>
              </div>
              <div className="flex items-center justify-between gap-3">
                <dt className="text-muted-foreground">Opening</dt>
                <dd className="font-semibold">
                  {firstChoice === 'you' ? 'You' : firstChoice === 'ai' ? AI_NAME : 'Random'}
                </dd>
              </div>
              <div className="flex items-center justify-between gap-3 border-t border-border/70 pt-3">
                <dt className="text-muted-foreground">Moves played</dt>
                <dd className="font-semibold tabular-nums">{game.moveCount}</dd>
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
                Undo last turn
              </button>
              <button
                type="button"
                onClick={backToSetup}
                className="inline-flex h-10 w-full items-center justify-center gap-2 rounded-xl text-sm font-medium text-muted-foreground transition hover:bg-secondary/40 hover:text-foreground"
              >
                <RotateCcw aria-hidden="true" className="size-4" />
                Change setup
              </button>
            </div>

            <p className="mt-4 text-xs leading-relaxed text-muted-foreground">
              Undo takes back your last drop and Mochi&apos;s reply. Solo play is offline and never changes your RP.
            </p>
          </aside>
        </div>
      )}
    </div>
  )
}
