# Drop Four

A cozy-retro, browser-based Connect Four game built with **Next.js 16 (App Router)**, **React 19**, **TypeScript**, **Tailwind CSS 4**, **shadcn/ui** primitives, **Lucide** icons, and **Supabase** (Auth, Postgres, Realtime, and RPC functions).

Drop Four is server-authoritative: every online move, win check, turn-clock timeout, and RP update is validated inside Postgres, so the browser never decides who won.

---

## Quick start

```bash
pnpm install
pnpm dev        # http://localhost:3000
pnpm typecheck  # tsc --noEmit
pnpm build      # production build
```

The Supabase project used by this app is already provisioned through v0. If you are setting up a fresh Supabase project instead:

1. Open the SQL editor.
2. Run [`supabase/schema.sql`](./supabase/schema.sql) once. It creates all tables, indexes, RLS policies, grants, realtime publications, and RPCs, and seeds the first season.

---

## Environment variables

| Variable | Where it is used | Notes |
| --- | --- | --- |
| `NEXT_PUBLIC_SUPABASE_URL` | Browser + server | Supabase project URL. |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Browser + server | Public anon/publishable key. Protected by Row Level Security. |
| `SUPABASE_SERVICE_ROLE_KEY` | **Server only** | Used exclusively by the sign-up Server Action to create username accounts with the Admin API. Never expose it to the browser. |
| `NEXT_PUBLIC_DEV_SUPABASE_REDIRECT_URL` | Optional | Only needed for Supabase email-link callbacks in a dev/preview tunnel; `/auth/callback` exchanges the code for a session. |

```bash
# .env.local
NEXT_PUBLIC_SUPABASE_URL=https://<project-ref>.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=<anon-key>
SUPABASE_SERVICE_ROLE_KEY=<service-role-key>
```

`SUPABASE_SERVICE_ROLE_KEY` must remain server-side. It is only imported from `lib/supabase/admin.ts`, which begins with `import 'server-only'`.

---

## Routes

| Route | Description |
| --- | --- |
| `/` | Landing lobby: hero board, live stats, four mode cards, ranked matchmaking, private table creation, and the open-tables list. |
| `/match/[code]` | Live online room for ranked and private matches: board, turn clock, reactions, reconnect, rematch, and resign. Supports shareable invite links (`/match/[code]?invite=1`). |
| `/play/ai` | Solo AI match: Easy / Medium / Hard, who opens, undo, and rematch. |
| `/play/local` | Pass-and-play on one device: editable names, score across rounds, alternating opens, undo, and one-tap next round. |
| `/leaderboard` | Seasonal rankings with **All players**, **This season**, and **Win streak** filters, podium, top 50, and a pinned personal rank. |
| `/profile` | Rank badge, RP progress bar, win/loss/draw record, win rate, streaks, badge color picker, and recent match history. |
| `/auth` | Username + password sign in / create account, plus guest continuation. |
| `/auth/callback` | Supabase auth code exchange used by email-link flows. |

---

## Game modes

- **Ranked Quick Play** — live queue via `find_ranked_match`, ±300 RP pairing that widens to ±1000 after 15 seconds, 30-second turn clocks, ELO-style RP, season tracking, and a forfeit penalty. Guests are prompted to create a free account first.
- **Private Room** — host a six-character table (no ambiguous characters), share the code or invite link, and play with the same server-validated moves and turn clock. Only preset reactions are available; there is no free-text chat.
- **Play vs AI** — offline minimax AI:
  - **Easy**: takes wins, usually blocks, otherwise mostly random.
  - **Medium**: 3-ply alpha-beta with a little variety.
  - **Hard**: 6-ply alpha-beta minimax with center-first move ordering and full threat detection.
- **Pass & Play** — local two-player with score tracking, alternating opening seats, and undo.

### Rules & edge cases

- 7 columns × 6 rows, gravity, first to four (horizontal, vertical, both diagonals).
- Draw when all 42 cells are filled with no winner.
- Turn clock: 30 seconds per move. When it expires, the player on the clock forfeits; either client may claim it, and the server verifies the deadline before settling.
- Undo is available only in AI (takes back your drop and the AI reply) and local play (one drop at a time).
- **Reconnect:** `join_room` restores a seated player by `auth.uid()` or by their private guest token, even after a refresh or on another tab. A refreshed `/match/[code]` page rejoins the same seat with the board and clock intact.
- **Rematch handshake:** `create_rematch` creates the next room with swapped seats and a `ready` flag per seat. The clock only starts once both players have arrived.
- **Guests:** a random guest token and display name live in `localStorage`. Guest tokens are SHA-256 hashed before being stored in the private `match_players` table and are never exposed through the Data API.

---

## Rank ladder (RP / MMR)

Everyone starts at **1,000 RP (Gold II)**. Tiers advance every 300 RP, with three 100-RP divisions each:

**Iron → Bronze → Silver → Gold → Platinum → Diamond → Master → Legend** (Legend begins at 2,200 RP).

- Ranked results use zero-sum ELO with K=32 (`K=40` for a forfeit).
- Resigning or timing out subtracts an extra 6 RP from the forfeiter.
- Wins extend the streak; losses and draws reset it. Peak RP is tracked separately.
- Draws split ELO points and do not change streaks.
- Private games show in match history but never affect RP, record, or streaks.

---

## Architecture

```
app/
  layout.tsx                 Fonts, metadata, theme bootstrap, AppShell
  page.tsx                   Landing lobby (server-rendered stats + client islands)
  auth/                      Sign in / sign up, callback, error
  match/[code]/page.tsx      Online room shell
  play/ai/page.tsx           Solo AI page
  play/local/page.tsx        Pass & play page
  leaderboard/page.tsx       Leaderboard (SWR + live filters)
  profile/page.tsx           Profile + match history (server component)
  globals.css                Three-theme token system, glass, board/discs, motion

components/
  game/                      board, player-card, turn-timer, result-overlay, confetti,
                             emote-bar, tier-badge, online-match, ai-game, local-game
  lobby/                     ranked-card, private-room-card, open-tables, live-stats, hero-chips
  leaderboard/               leaderboard-view
  profile/                   avatar-picker, sign-out-button
  layout/                    app-shell, header, mobile-nav, logo, guest-dialog
  providers/                 app-provider (profile + guest identity)
  auth/                      auth-form
  ui/                        avatar, confirm-dialog, button (shadcn base-nova)

hooks/
  use-sound.tsx              Synthesized Web Audio effects (no audio assets)
  use-countdown.ts           Server-skew-aware turn countdown

lib/
  connect4/
    engine.ts                Board rules, gravity, win/draw detection
    ai.ts                    Easy / Medium / Hard AI
    game-state.ts            Pure state transitions shared by AI + local play
    ranks.ts                 Tier ladder, divisions, RP progress
    samples.ts               Landing hero board
  supabase/                  browser / server / admin clients + proxy session refresh
  auth.ts                    Server session + profile helper
  types.ts, constants.ts, format.ts

actions/auth.ts              Server Actions: signUp, signIn, signOut (rate limited)
proxy.ts                     Next.js 16 session refresh
supabase/schema.sql          Complete schema, RLS, RPCs, realtime, seed
```

### Database schema

| Table | Purpose |
| --- | --- |
| `profiles` | Public player card: username, badge color, RP, peak RP, record, streaks. Created by the `on_auth_user_created` trigger. |
| `matches` | Public game state: board (42 JSON cells), turn, clock deadline, players, result, winning cells, RP deltas, rematch pointer. |
| `match_players` | **Private** seat ownership mapping (`auth.uid()` or hashed guest token) and rematch `ready` flag. RLS enabled with no grants or policies; RPC-only. |
| `matchmaking_queue` | One waiting/matched row per player; own-row `SELECT` policy powers Realtime. |
| `seasons` | Season windows; one active season at a time. |

### Row Level Security & grants

- `profiles`, `matches`, `seasons`: public `SELECT` for `anon` and `authenticated`; no direct writes.
- `matchmaking_queue`: `SELECT` only for the owning user (`auth.uid() = user_id`).
- `match_players`: no grants, no policies.
- All mutations happen through `SECURITY DEFINER` RPCs with `set search_path = ''` and fully qualified names.
- Internal helpers (`_finish_match`, `_winning_cells`, `_caller_seat`, etc.) have `EXECUTE` revoked from `public`, `anon`, and `authenticated`.

### RPC functions

| Function | Role |
| --- | --- |
| `create_room` | Host a private table as a signed-in user or guest. |
| `join_room` | Take seat 2, reconnect to your seat, or return `ROOM_FULL` / `ROOM_FINISHED`. |
| `make_move` | Validate turn, column, gravity, clock; place the disc; detect win/draw; settle ranked results atomically. |
| `find_ranked_match` | Advisory-lock-serialized matchmaking: queue, widen range, pair, create a ranked match. |
| `forfeit_match` | Resign or claim a timeout (server verifies the deadline), applying the forfeit penalty. |
| `create_rematch` | Create the next match with swapped seats and the ready handshake; writes the old row's `rematch_code` for Realtime. |
| `get_room_state` | Authorized state refresh for polling/reconnect. |
| `leave_queue` | Remove your waiting queue row. |
| `set_avatar_color` | Update your badge color from the allowlist. |
| `get_leaderboard`, `get_public_stats`, `list_open_rooms` | Read-optimized leaderboard/lobby queries. |

### Realtime

- `matches` UPDATE events drive live board state, completion, and rematch navigation. Clients subscribe to `matches` filtered by `code=eq.<CODE>` and refresh through `get_room_state` (with a 4-second polling fallback).
- Reaction bubbles use a Supabase Realtime **broadcast** channel (`match:<code>`) with a fixed emote allowlist.
- `matchmaking_queue` own-row events wake the queue instantly; polling continues as a fallback.
- The schema adds `matches` and `matchmaking_queue` to the `supabase_realtime` publication.

### Authentication model

Players only know a username and password. The app maps the username to a synthetic address (`<lowercase-username>@dropfour.local`):

- **Sign up** runs in a Server Action: validates input, rate limits, checks the username, and calls the Admin API with `email_confirm: true`. The auth trigger creates the profile row; a unique index on `lower(username)` enforces uniqueness under race conditions.
- **Sign in** uses `signInWithPassword` through the cookie-aware server client. Raw provider errors stay on the server; the UI receives safe messages.
- Sessions are refreshed in `proxy.ts` on every navigation.
- Sign out clears the session and returns to the lobby.

### Game engine & AI

- `lib/connect4/engine.ts` is a pure 7×6 engine using a row-major 42-cell board shared with the SQL board representation.
- `lib/connect4/ai.ts` uses center-first move ordering, alpha-beta pruning, immediate win/block checks, and a window heuristic. Hard searches 6 plies.
- `lib/connect4/game-state.ts` keeps AI and local undo logic isolated from React.

---

## Design system

- **Themes:** Dark (default warm slate), Light (warm linen), and Retro Arcade (neon grid + CRT glow), persisted in `localStorage` and applied before paint to avoid flashes.
- **Palette:** deep slate neutrals, coral disc, amber disc, warm cream text; tier colors are reserved for rank badges.
- **Typography:** Fraunces (display) + DM Sans (body), self-hosted through `next/font`.
- **Signature element:** the molded board with glossy ceramic discs, spring-drop animation, hover/focus preview disc, and pulsing win rings.
- **Motion:** CSS spring drop, staggered hero entrance, confetti canvas, bouncing queue dots, and emote bubbles. `prefers-reduced-motion` shortens all animation.
- **Audio:** Web Audio API synthesized click, drop thud, win arpeggio, loss tone, draw, and match chime with a persisted mute toggle. No audio files are shipped.
- **Accessibility:** full keyboard board control (←/→/Home/End + Enter/Space), roving tab index, visible focus rings, `aria-live` turn/status announcements, labelled dialogs, sr-only table captions, semantic headings, and high-contrast tokens.

---

## Security notes

- Server enforces identity, seat ownership, turn order, column validity, clock deadlines, and scoring; clients only send a column index.
- No direct table writes are granted to clients.
- Guest tokens are high-entropy capabilities stored only as SHA-256 hashes in a non-readable table.
- The service-role key never reaches the browser bundle.
- Auth actions are rate limited per IP (in-memory per server instance) and validated on the server.
- Security headers are configured in `next.config.mjs`: `X-Content-Type-Options`, `Referrer-Policy`, `Strict-Transport-Security`, `X-Frame-Options`, `Permissions-Policy`, and a report-only CSP that allows Supabase HTTPS + WSS. Review reports and switch to enforcing once verified.

---

## Known scope notes

- Matchmaking queue rows expire after 90 seconds of waiting; their players are cleaned up lazily on the next `find_ranked_match` call.
- Seasons are seeds for a three-month window; rolling to a new season is a data operation (insert a new active season), and previous RP deltas remain attributed via `matches.season_id`.
- Free-text chat is intentionally omitted; reactions are a fixed allowlist (`GG`, `Nice move`, `Rematch?`, `Thinking...`).
