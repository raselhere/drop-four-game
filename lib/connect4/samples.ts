import { asBoard, type Board } from './engine'

/** A legal 14-move position: coral has just connected four up column 4. */
export const HERO_BOARD: Board = asBoard([
  0, 0, 0, 0, 0, 0, 0,
  0, 0, 0, 0, 0, 0, 0,
  0, 0, 0, 1, 0, 0, 0,
  0, 0, 0, 1, 0, 0, 0,
  2, 2, 2, 1, 2, 0, 2,
  1, 1, 1, 1, 2, 2, 1,
])

export const HERO_WINNING_CELLS = [17, 24, 31, 38]
