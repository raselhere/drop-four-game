'use client'

import { useId, useRef, useState, type CSSProperties, type KeyboardEvent } from 'react'

import {
  CELL_COUNT,
  COLS,
  ROWS,
  getDropRow,
  rowCol,
  validColumns,
  type Board as BoardState,
  type Seat,
} from '@/lib/connect4/engine'
import { cn } from '@/lib/utils'

interface BoardProps {
  board: BoardState
  onDrop?: (col: number) => void
  disabled?: boolean
  /** Whose disc would drop next; drives the translucent hover/focus preview. */
  previewSeat?: Seat | null
  winningCells?: number[]
  animateDrops?: boolean
  className?: string
  ariaLabel?: string
}

/**
 * 7x6 Connect Four board. The visual grid is decorative; when interactive, a
 * transparent layer of seven full-height column buttons provides mouse, touch
 * and roving-focus keyboard control (arrows + Enter/Space).
 */
export function Board({
  board,
  onDrop,
  disabled = false,
  previewSeat = null,
  winningCells = [],
  animateDrops = true,
  className,
  ariaLabel,
}: BoardProps) {
  const instructionsId = useId()
  const columnRefs = useRef<Array<HTMLButtonElement | null>>([])
  const [hoveredCol, setHoveredCol] = useState<number | null>(null)
  const [focusedCol, setFocusedCol] = useState<number | null>(null)

  const interactive = typeof onDrop === 'function' && !disabled
  const openColumns = validColumns(board)
  const activeCol = interactive ? (hoveredCol ?? focusedCol) : null
  const previewRow = activeCol !== null ? getDropRow(board, activeCol) : null
  const winningSet = new Set(winningCells)
  const previewColor = previewSeat === 2 ? 'var(--amber)' : 'var(--coral)'

  const rovingCol =
    focusedCol !== null && board[focusedCol] === 0 ? focusedCol : (openColumns[0] ?? 0)

  const handleKeyDown = (event: KeyboardEvent<HTMLButtonElement>, col: number) => {
    let next: number | null = null
    if (event.key === 'ArrowLeft') next = (col + COLS - 1) % COLS
    else if (event.key === 'ArrowRight') next = (col + 1) % COLS
    else if (event.key === 'Home') next = 0
    else if (event.key === 'End') next = COLS - 1

    if (next !== null) {
      event.preventDefault()
      setFocusedCol(next)
      columnRefs.current[next]?.focus()
    }
  }

  return (
    <section
      role={interactive ? 'group' : 'img'}
      aria-label={ariaLabel ?? (interactive ? 'Connect Four board' : 'Connect Four board preview')}
      aria-describedby={interactive ? instructionsId : undefined}
      className={cn('relative mx-auto w-full select-none', className)}
    >
      {interactive ? (
        <p id={instructionsId} className="sr-only">
          Use Left and Right arrow keys to choose a column, then press Enter or Space to drop your disc.
        </p>
      ) : null}

      <div className="board-frame">
        <div className="board-surface" style={{ '--preview-color': previewColor } as CSSProperties}>
          <div className="board-grid">
            {Array.from({ length: CELL_COUNT }, (_, index) => {
              const value = board[index] ?? 0
              const { row, col } = rowCol(index)
              const isWinning = winningSet.has(index)
              const showGhost =
                interactive &&
                previewSeat !== null &&
                activeCol === col &&
                previewRow === row &&
                value === 0
              const fall = row + 1.14

              return (
                <div key={index} className="board-cell">
                  {value !== 0 ? (
                    <div
                      key={`disc-${value}`}
                      className={cn(
                        'disc',
                        value === 1 ? 'disc-coral' : 'disc-amber',
                        animateDrops && 'disc-drop',
                        isWinning && 'disc-win',
                      )}
                      style={{ '--fall': fall } as CSSProperties}
                    />
                  ) : showGhost ? (
                    <div
                      className={cn('disc disc-ghost', previewSeat === 1 ? 'disc-coral' : 'disc-amber')}
                    />
                  ) : null}
                </div>
              )
            })}
          </div>

          {interactive ? (
            <div
              className="board-columns"
              onMouseLeave={() => setHoveredCol(null)}
            >
              {Array.from({ length: COLS }, (_, col) => {
                const full = board[col] !== 0
                return (
                  <button
                    key={col}
                    ref={(node) => {
                      columnRefs.current[col] = node
                    }}
                    type="button"
                    disabled={full}
                    tabIndex={!full && col === rovingCol ? 0 : -1}
                    aria-label={`Drop disc in column ${col + 1}${full ? ', full' : ''}`}
                    onClick={() => onDrop?.(col)}
                    onKeyDown={(event) => handleKeyDown(event, col)}
                    onMouseEnter={() => setHoveredCol(col)}
                    onFocus={() => setFocusedCol(col)}
                    onBlur={() => setFocusedCol((current) => (current === col ? null : current))}
                    className="board-column"
                  />
                )
              })}
            </div>
          ) : null}
        </div>
      </div>
    </section>
  )
}
