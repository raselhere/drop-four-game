import {
  COLS,
  ROWS,
  type Board,
  type Seat,
  cellAt,
  dropDisc,
  otherSeat,
  validColumns,
  winningCellsForMove,
} from './engine'

export type Difficulty = 'easy' | 'medium' | 'hard'

const SEARCH_DEPTH: Record<Difficulty, number> = {
  easy: 1,
  medium: 3,
  hard: 6,
}

const CENTER_ORDER = [3, 2, 4, 1, 5, 0, 6]
const WIN_SCORE = 1_000_000

const WINDOWS: number[][] = (() => {
  const windows: number[][] = []
  for (let row = 0; row < ROWS; row += 1) {
    for (let col = 0; col < COLS; col += 1) {
      if (col + 3 < COLS) windows.push([0, 1, 2, 3].map((step) => row * COLS + col + step))
      if (row + 3 < ROWS) windows.push([0, 1, 2, 3].map((step) => (row + step) * COLS + col))
      if (row + 3 < ROWS && col + 3 < COLS) {
        windows.push([0, 1, 2, 3].map((step) => (row + step) * COLS + col + step))
      }
      if (row + 3 < ROWS && col - 3 >= 0) {
        windows.push([0, 1, 2, 3].map((step) => (row + step) * COLS + col - step))
      }
    }
  }
  return windows
})()

function orderedColumns(board: Board): number[] {
  return CENTER_ORDER.filter((col) => cellAt(board, 0, col) === 0)
}

function randomOf<T>(items: T[]): T {
  return items[Math.floor(Math.random() * items.length)]
}

function evaluate(board: Board, aiSeat: Seat): number {
  const opponent = otherSeat(aiSeat)
  let score = 0

  for (const window of WINDOWS) {
    let aiCount = 0
    let opponentCount = 0
    for (const index of window) {
      const cell = board[index]
      if (cell === aiSeat) aiCount += 1
      else if (cell === opponent) opponentCount += 1
    }
    if (aiCount > 0 && opponentCount > 0) continue

    if (aiCount === 3) score += 55
    else if (aiCount === 2) score += 8
    else if (aiCount === 1) score += 1

    if (opponentCount === 3) score -= 65
    else if (opponentCount === 2) score -= 10
    else if (opponentCount === 1) score -= 1
  }

  for (let row = 0; row < ROWS; row += 1) {
    const cell = board[row * COLS + 3]
    if (cell === aiSeat) score += 6
    else if (cell === opponent) score -= 6
  }

  return score
}

function search(
  board: Board,
  depth: number,
  alpha: number,
  beta: number,
  turn: Seat,
  aiSeat: Seat,
): number {
  const moves = orderedColumns(board)
  if (moves.length === 0) return 0
  if (depth === 0) return evaluate(board, aiSeat)

  const maximizing = turn === aiSeat
  let best = maximizing ? -Infinity : Infinity

  for (const col of moves) {
    const result = dropDisc(board, col, turn)
    if (!result) continue

    let score: number
    if (winningCellsForMove(result.board, result.index, turn).length === 4) {
      score = turn === aiSeat ? WIN_SCORE + depth : -WIN_SCORE - depth
    } else if (depth === 1) {
      score = evaluate(result.board, aiSeat)
    } else {
      score = search(result.board, depth - 1, alpha, beta, otherSeat(turn), aiSeat)
    }

    if (maximizing) {
      if (score > best) best = score
      if (best > alpha) alpha = best
    } else {
      if (score < best) best = score
      if (best < beta) beta = best
    }
    if (alpha >= beta) break
  }

  return best
}

function immediateWins(board: Board, seat: Seat): number[] {
  return validColumns(board).filter((col) => {
    const result = dropDisc(board, col, seat)
    return result !== null && winningCellsForMove(result.board, result.index, seat).length === 4
  })
}

function scoreMoves(board: Board, seat: Seat, depth: number): Array<{ col: number; score: number }> {
  const scored: Array<{ col: number; score: number }> = []
  for (const col of orderedColumns(board)) {
    const result = dropDisc(board, col, seat)
    if (!result) continue

    let score: number
    if (winningCellsForMove(result.board, result.index, seat).length === 4) {
      score = WIN_SCORE + depth
    } else if (depth <= 1) {
      score = evaluate(result.board, seat)
    } else {
      score = search(result.board, depth - 1, -Infinity, Infinity, otherSeat(seat), seat)
    }
    scored.push({ col, score })
  }
  return scored.sort((a, b) => b.score - a.score)
}

/**
 * Picks a legal column for the AI.
 * Easy: wins when it can, usually blocks, otherwise mostly random.
 * Medium: 3-ply alpha-beta with a little variety between near-equal moves.
 * Hard: 6-ply alpha-beta, center-first ordering and full threat detection.
 */
export function chooseAIMove(board: Board, aiSeat: Seat, difficulty: Difficulty): number {
  const open = validColumns(board)
  if (open.length === 0) return -1

  const opponent = otherSeat(aiSeat)
  const wins = immediateWins(board, aiSeat)
  if (wins.length > 0) return randomOf(wins)

  const blocks = immediateWins(board, opponent)
  if (difficulty === 'easy') {
    if (blocks.length > 0 && Math.random() < 0.75) return randomOf(blocks)
    if (Math.random() < 0.7) return randomOf(open)
    const scored = scoreMoves(board, aiSeat, 1)
    return scored[0]?.col ?? randomOf(open)
  }

  if (blocks.length > 0) return randomOf(blocks)

  const depth = SEARCH_DEPTH[difficulty]
  const scored = scoreMoves(board, aiSeat, depth)
  if (scored.length === 0) return randomOf(open)
  if (scored.length === 1 || difficulty === 'hard') return scored[0].col

  const best = scored[0]
  const nearBest = scored.filter((move) => best.score - move.score <= 12)
  return randomOf(nearBest).col
}
