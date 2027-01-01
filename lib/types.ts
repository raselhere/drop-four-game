import type { Seat } from '@/lib/connect4/engine'

export type { Seat }

export type AvatarColor = 'coral' | 'amber' | 'slate' | 'cream'
export type GameMode = 'ranked' | 'private'
export type MatchStatus = 'waiting' | 'active' | 'finished' | 'abandoned'

export interface Profile {
  id: string
  username: string
  avatar_color: AvatarColor
  rp: number
  peak_rp: number
  wins: number
  losses: number
  draws: number
  streak: number
  best_streak: number
  created_at: string
}

export interface MatchRow {
  id: string
  code: string
  mode: GameMode
  status: MatchStatus
  board: number[]
  current_turn: Seat
  move_count: number
  turn_seconds: number
  player1_id: string | null
  player2_id: string | null
  player1_name: string
  player2_name: string | null
  player1_avatar: AvatarColor
  player2_avatar: AvatarColor | null
  player1_rp: number
  player2_rp: number | null
  result: 'p1' | 'p2' | 'draw' | null
  winner_seat: Seat | null
  win_reason: 'connect4' | 'resign' | 'timeout' | null
  winning_cells: number[]
  p1_rp_delta: number
  p2_rp_delta: number
  turn_deadline: string | null
  rematch_code: string | null
  rematch_of: string | null
  season_id: string | null
  created_at: string
  started_at: string | null
  finished_at: string | null
}

/** Successful room RPC response: the public match row plus caller-specific fields. */
export interface MatchState extends MatchRow {
  ok: true
  seat: Seat
  server_now: string
  already_finished?: boolean
}

export interface RpcFailure {
  ok: false
  error: string
  message?: string
  /** Present for ROOM_FULL / ROOM_FINISHED so the page can show context. */
  match?: MatchRow
}

export type RoomResponse = MatchState | RpcFailure

export interface FindMatchResult {
  ok: boolean
  matched?: boolean
  code?: string
  seat?: Seat
  queue_size?: number
  error?: string
  message?: string
}

export interface LeaderboardRow {
  rank: number
  user_id: string
  username: string
  avatar_color: AvatarColor
  rp: number
  points: number
  wins: number
  losses: number
  draws: number
  win_rate: number
  streak: number
  best_streak: number
}

export interface PublicStats {
  players: number
  games_today: number
  games_total: number
  queued: number
  open_tables: number
}

export interface OpenRoom {
  code: string
  host_name: string
  host_avatar: AvatarColor
  host_rp: number
  created_at: string
}

export interface Season {
  id: string
  name: string
  number: number
  starts_at: string
  ends_at: string
  is_active: boolean
}

export interface MatchHistoryRow {
  id: string
  code: string
  mode: GameMode
  player1_id: string | null
  player2_id: string | null
  player1_name: string
  player2_name: string | null
  player1_avatar: AvatarColor
  player2_avatar: AvatarColor | null
  player1_rp: number
  player2_rp: number | null
  result: 'p1' | 'p2' | 'draw' | null
  win_reason: 'connect4' | 'resign' | 'timeout' | null
  p1_rp_delta: number
  p2_rp_delta: number
  finished_at: string | null
  created_at: string
}

export type LeaderboardFilter = 'global' | 'season' | 'streak'
