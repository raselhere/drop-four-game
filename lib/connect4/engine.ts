export const ROWS = 6
export const COLS = 7
export const CELL_COUNT = ROWS * COLS

export type Seat = 1 | 2
export type Cell = 0 | Seat
export type Board = Cell[]

const DIRECTIONS: ReadonlyArray<readonly [number, number]> = [
  [0, 1],
  [1, 0],
  [1, 1],
  [1, -1],
]

/** Board indexes are row-major with row 0 at the top: index = row * 7 + column. */
export function emptyBoard(): Board {
  return Array<Cell>(CELL_COUNT).fill(0)
}

/** Coerces RPC/JSON data into a safe 42-cell board. */
export function asBoard(value: unknown): Board {
  if (!Array.isArray(value) || value.length !== CELL_COUNT) {
    return emptyBoard()
  }
  return value.map((cell) => (cell === 1 || cell === 2 ? cell : 0)) as Board
}

export function otherSeat(seat: Seat): Seat {
  return seat === 1 ? 2 : 1
}

export function rowCol(index: number): { row: number; col: number } {
  return { row: Math.floor(index / COLS), col: index % COLS }
}

export function cellAt(board: Board, row: number, col: number): Cell {
  if (row < 0 || row >= ROWS || col < 0 || col >= COLS) return 0
  return board[row * COLS + col] ?? 0
}

/** Returns the row a disc would land in, or null when the column is full. */
export function getDropRow(board: Board, col: number): number | null {
  if (col < 0 || col >= COLS) return null
  for (let row = ROWS - 1; row >= 0; row -= 1) {
    if (board[row * COLS + col] === 0) return row
  }
  return null
}

export function validColumns(board: Board): number[] {
  const columns: number[] = []
  for (let col = 0; col < COLS; col += 1) {
    if (board[col] === 0) columns.push(col)
  }
  return columns
}

export function dropDisc(
  board: Board,
  col: number,
  seat: Seat,
): { board: Board; row: number; index: number } | null {
  const row = getDropRow(board, col)
  if (row === null) return null
  const index = row * COLS + col
  const next = board.slice() as Board
  next[index] = seat
  return { board: next, row, index }
}

/**
 * Checks only the lines through the freshly placed disc and returns the four
 * winning cell indexes, or an empty array when there is no four in a row.
 */
export function winningCellsForMove(board: Board, index: number, seat: Seat): number[] {
  if (board[index] !== seat) return []
  const { row, col } = rowCol(index)

  for (const [dr, dc] of DIRECTIONS) {
    const line: number[] = [index]

    for (let step = 1; step < 4; step += 1) {
      const r = row + dr * step
      const c = col + dc * step
      if (cellAt(board, r, c) !== seat) break
      line.push(r * COLS + c)
    }

    for (let step = 1; step < 4; step += 1) {
      const r = row - dr * step
      const c = col - dc * step
      if (cellAt(board, r, c) !== seat) break
      line.unshift(r * COLS + c)
    }

    if (line.length >= 4) {
      return line.slice(0, 4)
    }
  }

  return []
}

export function findWinningCells(board: Board): { seat: Seat; cells: number[] } | null {
  for (let index = 0; index < board.length; index += 1) {
    const seat = board[index]
    if (seat === 0) continue
    const cells = winningCellsForMove(board, index, seat)
    if (cells.length === 4) return { seat, cells }
  }
  return null
}

export function isBoardFull(board: Board): boolean {
  return board.every((cell) => cell !== 0)
}

export function countDiscs(board: Board): { 1: number; 2: number } {
  const totals = { 1: 0, 2: 0 }
  for (const cell of board) {
    if (cell === 1) totals[1] += 1
    else if (cell === 2) totals[2] += 1
  }
  return totals
}
