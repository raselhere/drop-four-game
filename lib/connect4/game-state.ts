import type { Seat } from '@/lib/types'

import {
  type Board,
  dropDisc,
  emptyBoard,
  isBoardFull,
  otherSeat,
  winningCellsForMove,
} from './engine'

export interface GameSnapshot {
  board: Board
  turn: Seat
  moveCount: number
  lastMove: { index: number; seat: Seat } | null
}

export interface GameState {
  board: Board
  turn: Seat
  status: 'playing' | 'finished'
  winner: Seat | null
  winningCells: number[]
  history: GameSnapshot[]
  moveCount: number
  lastMove: { index: number; seat: Seat } | null
}

export function createGameState(starter: Seat = 1): GameState {
  return {
    board: emptyBoard(),
    turn: starter,
    status: 'playing',
    winner: null,
    winningCells: [],
    history: [],
    moveCount: 0,
    lastMove: null,
  }
}

/** Applies one legal drop for `seat`. Returns the same state when the move is not allowed. */
export function applySeatMove(state: GameState, col: number, seat: Seat): GameState {
  if (state.status !== 'playing' || state.turn !== seat) return state

  const dropped = dropDisc(state.board, col, seat)
  if (!dropped) return state

  const cells = winningCellsForMove(dropped.board, dropped.index, seat)
  const won = cells.length === 4
  const draw = !won && isBoardFull(dropped.board)

  return {
    board: dropped.board,
    turn: otherSeat(seat),
    status: won || draw ? 'finished' : 'playing',
    winner: won ? seat : null,
    winningCells: won ? cells : [],
    history: [
      ...state.history,
      {
        board: state.board,
        turn: state.turn,
        moveCount: state.moveCount,
        lastMove: state.lastMove,
      },
    ],
    moveCount: state.moveCount + 1,
    lastMove: { index: dropped.index, seat },
  }
}

/** Local pass-and-play undo: reverts exactly one drop. */
export function undoOne(state: GameState): GameState {
  if (state.status !== 'playing' || state.history.length === 0) return state

  const history = state.history.slice()
  const snapshot = history.pop()
  if (!snapshot) return state

  return {
    board: snapshot.board,
    turn: snapshot.turn,
    status: 'playing',
    winner: null,
    winningCells: [],
    history,
    moveCount: snapshot.moveCount,
    lastMove: snapshot.lastMove,
  }
}

/**
 * Solo undo: pops snapshots until it is the human's turn again, so one click
 * takes back the human drop plus the AI reply.
 */
export function undoForHuman(state: GameState, humanSeat: Seat): GameState {
  if (state.status !== 'playing' || state.history.length === 0) return state

  const history = state.history.slice()
  let chosen = history.pop()

  while (chosen && chosen.turn !== humanSeat) {
    chosen = history.pop()
  }

  if (!chosen) return state

  return {
    board: chosen.board,
    turn: chosen.turn,
    status: 'playing',
    winner: null,
    winningCells: [],
    history,
    moveCount: chosen.moveCount,
    lastMove: chosen.lastMove,
  }
}
