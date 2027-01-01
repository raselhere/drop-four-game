-- Drop Four — complete Postgres schema, Row Level Security and server-authoritative RPCs.
-- Apply once on a fresh Supabase project (SQL editor, or paste into the Supabase MCP).
-- Requires the pgcrypto extension, which is preinstalled in the `extensions` schema on Supabase.

begin;

create extension if not exists pgcrypto with schema extensions;

-- ---------------------------------------------------------------------------
-- Internal helper functions are dropped first so the file can be re-applied.
-- ---------------------------------------------------------------------------
drop function if exists public.create_room(text, text, text);
drop function if exists public.join_room(text, text, text, text);
drop function if exists public.get_room_state(text, text);
drop function if exists public.make_move(text, integer, text);
drop function if exists public.forfeit_match(text, text, text);
drop function if exists public.find_ranked_match();
drop function if exists public.leave_queue();
drop function if exists public.create_rematch(text, text);
drop function if exists public.set_avatar_color(text);
drop function if exists public.get_leaderboard(text);
drop function if exists public.get_public_stats();
drop function if exists public.list_open_rooms();
drop function if exists public._generate_room_code();
drop function if exists public._winning_cells(jsonb, integer);
drop function if exists public._avatar_or_default(text);
drop function if exists public._caller_seat(uuid, text);
drop function if exists public._match_state(public.matches, integer);
drop function if exists public._finish_match(uuid, text, integer, text, integer[]);
drop function if exists public._activate_if_ready(uuid);
drop function if exists public.handle_new_user();

-- ---------------------------------------------------------------------------
-- Tables
-- ---------------------------------------------------------------------------
create table if not exists public.seasons (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  number integer not null unique,
  starts_at timestamptz not null default now(),
  ends_at timestamptz not null default (now() + interval '90 days'),
  is_active boolean not null default false,
  created_at timestamptz not null default now()
);

create unique index if not exists seasons_single_active_idx
  on public.seasons ((is_active)) where is_active;

create table if not exists public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  username text not null,
  username_lower text generated always as (lower(username)) stored,
  avatar_color text not null default 'slate'
    check (avatar_color in ('coral', 'amber', 'slate', 'cream')),
  rp integer not null default 1000 check (rp >= 0),
  peak_rp integer not null default 1000 check (peak_rp >= 0),
  wins integer not null default 0,
  losses integer not null default 0,
  draws integer not null default 0,
  streak integer not null default 0,
  best_streak integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint profiles_username_length check (char_length(username) between 3 and 16),
  constraint profiles_username_lower_key unique (username_lower)
);

create table if not exists public.matches (
  id uuid primary key default gen_random_uuid(),
  code text not null unique check (code ~ '^[A-Z0-9]{6}$'),
  mode text not null check (mode in ('ranked', 'private')),
  status text not null default 'waiting' check (status in ('waiting', 'active', 'finished', 'abandoned')),
  board jsonb not null default '[
    0,0,0,0,0,0,0,
    0,0,0,0,0,0,0,
    0,0,0,0,0,0,0,
    0,0,0,0,0,0,0,
    0,0,0,0,0,0,0,
    0,0,0,0,0,0,0
  ]'::jsonb,
  current_turn integer not null default 1 check (current_turn in (1, 2)),
  move_count integer not null default 0,
  turn_seconds integer not null default 30 check (turn_seconds between 10 and 120),
  player1_id uuid references public.profiles (id) on delete set null,
  player2_id uuid references public.profiles (id) on delete set null,
  player1_name text not null,
  player2_name text,
  player1_avatar text not null default 'coral',
  player2_avatar text,
  player1_rp integer not null default 0,
  player2_rp integer,
  result text check (result in ('p1', 'p2', 'draw')),
  winner_seat integer check (winner_seat in (1, 2)),
  win_reason text check (win_reason in ('connect4', 'resign', 'timeout')),
  winning_cells integer[] not null default array[]::integer[],
  p1_rp_delta integer not null default 0,
  p2_rp_delta integer not null default 0,
  turn_deadline timestamptz,
  rematch_code text,
  rematch_of uuid references public.matches (id) on delete set null,
  season_id uuid references public.seasons (id) on delete set null,
  created_at timestamptz not null default now(),
  started_at timestamptz,
  finished_at timestamptz,
  constraint matches_board_shape check (
    jsonb_typeof(board) = 'array' and jsonb_array_length(board) = 42
  )
);

create index if not exists matches_status_mode_idx on public.matches (mode, status, created_at desc);
create index if not exists matches_finished_idx on public.matches (finished_at desc) where status = 'finished';
create index if not exists matches_player1_idx on public.matches (player1_id);
create index if not exists matches_player2_idx on public.matches (player2_id);

-- Private seat mapping. Never exposed through the Data API: only SECURITY DEFINER
-- RPCs read or write it, so guest tokens and seat ownership stay hidden.
create table if not exists public.match_players (
  match_id uuid not null references public.matches (id) on delete cascade,
  seat integer not null check (seat in (1, 2)),
  user_id uuid references public.profiles (id) on delete cascade,
  guest_token_hash text,
  display_name text not null,
  avatar_color text not null default 'slate',
  ready boolean not null default true,
  joined_at timestamptz not null default now(),
  primary key (match_id, seat),
  constraint match_players_identity check (user_id is not null or guest_token_hash is not null)
);

create index if not exists match_players_user_idx on public.match_players (user_id);

create table if not exists public.matchmaking_queue (
  user_id uuid primary key references public.profiles (id) on delete cascade,
  rp integer not null,
  display_name text not null,
  status text not null default 'waiting' check (status in ('waiting', 'matched')),
  match_id uuid references public.matches (id) on delete set null,
  joined_at timestamptz not null default now()
);

create index if not exists matchmaking_queue_waiting_idx
  on public.matchmaking_queue (status, joined_at) where status = 'waiting';

-- ---------------------------------------------------------------------------
-- New auth user -> profile
-- ---------------------------------------------------------------------------
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_username text;
begin
  v_username := btrim(coalesce(new.raw_user_meta_data ->> 'username', ''));
  if v_username = '' then
    v_username := 'player_' || substr(new.id::text, 1, 8);
  end if;

  insert into public.profiles (id, username)
  values (new.id, v_username)
  on conflict (id) do nothing;

  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row
  execute function public.handle_new_user();

-- ---------------------------------------------------------------------------
-- Core pure-ish helpers
-- ---------------------------------------------------------------------------
create or replace function public._generate_room_code()
returns text
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_alphabet constant text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  v_code text;
  v_i integer;
begin
  loop
    v_code := '';
    for v_i in 1..6 loop
      v_code := v_code || substr(v_alphabet, (get_byte(extensions.gen_random_bytes(1), 0) % 32) + 1, 1);
    end loop;
    exit when not exists (select 1 from public.matches where code = v_code);
  end loop;
  return v_code;
end;
$$;

create or replace function public._avatar_or_default(p_color text)
returns text
language sql
immutable
set search_path = ''
as $$
  select case
    when p_color in ('coral', 'amber', 'slate', 'cream') then p_color
    else 'slate'
  end;
$$;

-- Returns the four board indexes (row * 7 + column) of a winning line for p_seat,
-- or an empty array when there is no four in a row.
create or replace function public._winning_cells(p_board jsonb, p_seat integer)
returns integer[]
language plpgsql
immutable
security definer
set search_path = ''
as $$
declare
  v_r integer;
  v_c integer;
  v_k integer;
  v_d integer;
  v_dr integer[] := array[0, 1, 1, 1];
  v_dc integer[] := array[1, 0, 1, -1];
  v_cell text := p_seat::text;
  v_ok boolean;
begin
  for v_r in 0..5 loop
    for v_c in 0..6 loop
      continue when (p_board ->> (v_r * 7 + v_c)) is distinct from v_cell;
      for v_d in 1..4 loop
        if (v_r + 3 * v_dr[v_d]) between 0 and 5
           and (v_c + 3 * v_dc[v_d]) between 0 and 6 then
          v_ok := true;
          for v_k in 1..3 loop
            if (p_board ->> ((v_r + v_k * v_dr[v_d]) * 7 + (v_c + v_k * v_dc[v_d]))) is distinct from v_cell then
              v_ok := false;
              exit;
            end if;
          end loop;
          if v_ok then
            return array[
              v_r * 7 + v_c,
              (v_r + v_dr[v_d]) * 7 + (v_c + v_dc[v_d]),
              (v_r + 2 * v_dr[v_d]) * 7 + (v_c + 2 * v_dc[v_d]),
              (v_r + 3 * v_dr[v_d]) * 7 + (v_c + 3 * v_dc[v_d])
            ];
          end if;
        end if;
      end loop;
    end loop;
  end loop;
  return array[]::integer[];
end;
$$;

-- Resolves the seat of the calling identity (auth user first, then guest token).
create or replace function public._caller_seat(p_match_id uuid, p_guest_token text default null)
returns integer
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_seat integer;
begin
  if v_uid is not null then
    select mp.seat into v_seat
    from public.match_players mp
    where mp.match_id = p_match_id and mp.user_id = v_uid
    limit 1;
    if v_seat is not null then
      return v_seat;
    end if;
  end if;

  if p_guest_token is not null and char_length(p_guest_token) between 16 and 200 then
    select mp.seat into v_seat
    from public.match_players mp
    where mp.match_id = p_match_id
      and mp.guest_token_hash = encode(extensions.digest(p_guest_token, 'sha256'), 'hex')
    limit 1;
    return v_seat;
  end if;

  return null;
end;
$$;

create or replace function public._match_state(p_match public.matches, p_seat integer)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select to_jsonb(p_match) || jsonb_build_object('ok', true, 'seat', p_seat, 'server_now', now());
$$;

-- Settles a match exactly once: records the result and, for ranked games, applies
-- the zero-sum ELO/RP update plus the forfeit penalty in the same transaction.
create or replace function public._finish_match(
  p_match_id uuid,
  p_result text,
  p_winner_seat integer,
  p_reason text,
  p_winning_cells integer[]
)
returns public.matches
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_match public.matches;
  v_r1 integer;
  v_r2 integer;
  v_e1 numeric;
  v_s1 numeric;
  v_k numeric;
  v_d1 integer := 0;
  v_d2 integer := 0;
  v_nr1 integer;
  v_nr2 integer;
begin
  select * into v_match from public.matches where id = p_match_id for update;
  if not found then
    raise exception 'MATCH_NOT_FOUND';
  end if;
  if v_match.status = 'finished' then
    return v_match;
  end if;

  if v_match.mode = 'ranked' and v_match.player1_id is not null and v_match.player2_id is not null then
    perform 1 from public.profiles
      where id in (v_match.player1_id, v_match.player2_id)
      order by id
      for update;

    select rp into v_r1 from public.profiles where id = v_match.player1_id;
    select rp into v_r2 from public.profiles where id = v_match.player2_id;
    v_r1 := coalesce(v_r1, 1000);
    v_r2 := coalesce(v_r2, 1000);

    v_e1 := 1.0 / (1.0 + power(10.0, (v_r2 - v_r1)::numeric / 400.0));
    v_s1 := case p_result when 'p1' then 1.0 when 'p2' then 0.0 else 0.5 end;
    v_k := case when p_reason in ('resign', 'timeout') then 40 else 32 end;

    v_d1 := round(v_k * (v_s1 - v_e1));
    v_d2 := -v_d1;

    if p_reason in ('resign', 'timeout') then
      if p_result = 'p2' then
        v_d1 := v_d1 - 6;
      else
        v_d2 := v_d2 - 6;
      end if;
    end if;

    v_nr1 := greatest(0, v_r1 + v_d1);
    v_nr2 := greatest(0, v_r2 + v_d2);
    v_d1 := v_nr1 - v_r1;
    v_d2 := v_nr2 - v_r2;

    update public.profiles set
      rp = v_nr1,
      peak_rp = greatest(peak_rp, v_nr1),
      wins = wins + case when p_result = 'p1' then 1 else 0 end,
      losses = losses + case when p_result = 'p2' then 1 else 0 end,
      draws = draws + case when p_result = 'draw' then 1 else 0 end,
      streak = case when p_result = 'p1' then streak + 1 else 0 end,
      best_streak = greatest(best_streak, case when p_result = 'p1' then streak + 1 else 0 end),
      updated_at = now()
    where id = v_match.player1_id;

    update public.profiles set
      rp = v_nr2,
      peak_rp = greatest(peak_rp, v_nr2),
      wins = wins + case when p_result = 'p2' then 1 else 0 end,
      losses = losses + case when p_result = 'p1' then 1 else 0 end,
      draws = draws + case when p_result = 'draw' then 1 else 0 end,
      streak = case when p_result = 'p2' then streak + 1 else 0 end,
      best_streak = greatest(best_streak, case when p_result = 'p2' then streak + 1 else 0 end),
      updated_at = now()
    where id = v_match.player2_id;
  end if;

  update public.matches set
    status = 'finished',
    result = p_result,
    winner_seat = case when p_result = 'draw' then null else p_winner_seat end,
    win_reason = case when p_result = 'draw' then null else p_reason end,
    winning_cells = coalesce(p_winning_cells, array[]::integer[]),
    p1_rp_delta = v_d1,
    p2_rp_delta = v_d2,
    turn_deadline = null,
    finished_at = now()
  where id = p_match_id
  returning * into v_match;

  return v_match;
end;
$$;

-- A waiting room becomes active as soon as both seats are filled and both players
-- are ready. Rematch rooms use the ready flag as a handshake so the clock never
-- starts before both players have arrived.
create or replace function public._activate_if_ready(p_match_id uuid)
returns public.matches
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_match public.matches;
  v_ready integer;
begin
  select * into v_match from public.matches where id = p_match_id for update;
  if not found then
    raise exception 'MATCH_NOT_FOUND';
  end if;
  if v_match.status <> 'waiting' or v_match.player2_name is null then
    return v_match;
  end if;

  select count(*) into v_ready
  from public.match_players
  where match_id = p_match_id and ready = true;

  if v_ready = 2 then
    update public.matches set
      status = 'active',
      started_at = now(),
      current_turn = 1,
      turn_deadline = now() + make_interval(secs => turn_seconds)
    where id = p_match_id
    returning * into v_match;
  end if;

  return v_match;
end;
$$;

-- ---------------------------------------------------------------------------
-- Public RPCs
-- ---------------------------------------------------------------------------

-- Host a private table. Works for signed-in players and guests (guest token is
-- hashed before storage). Returns the full match state for seat 1.
create or replace function public.create_room(
  p_guest_token text default null,
  p_guest_name text default null,
  p_guest_avatar text default null
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_profile public.profiles;
  v_name text;
  v_avatar text;
  v_hash text;
  v_rp integer := 0;
  v_code text;
  v_season uuid;
  v_match public.matches;
begin
  if v_uid is not null then
    select * into v_profile from public.profiles where id = v_uid;
    if not found then
      return jsonb_build_object('ok', false, 'error', 'PROFILE_MISSING', 'message', 'Your player profile is missing. Sign out and back in to rebuild it.');
    end if;
    v_name := v_profile.username;
    v_avatar := v_profile.avatar_color;
    v_rp := v_profile.rp;
  else
    if p_guest_token is null or char_length(p_guest_token) < 16 or char_length(p_guest_token) > 200 then
      return jsonb_build_object('ok', false, 'error', 'IDENTITY_REQUIRED', 'message', 'Add a guest name before hosting a table.');
    end if;
    v_name := btrim(left(regexp_replace(coalesce(p_guest_name, ''), '[[:cntrl:]]', '', 'g'), 16));
    if v_name = '' then
      return jsonb_build_object('ok', false, 'error', 'IDENTITY_REQUIRED', 'message', 'Add a guest name before hosting a table.');
    end if;
    v_avatar := public._avatar_or_default(p_guest_avatar);
    v_hash := encode(extensions.digest(p_guest_token, 'sha256'), 'hex');
  end if;

  v_code := public._generate_room_code();
  select id into v_season from public.seasons where is_active limit 1;

  insert into public.matches (code, mode, status, player1_id, player1_name, player1_avatar, player1_rp, season_id)
  values (v_code, 'private', 'waiting', v_uid, v_name, v_avatar, v_rp, v_season)
  returning * into v_match;

  insert into public.match_players (match_id, seat, user_id, guest_token_hash, display_name, avatar_color, ready)
  values (v_match.id, 1, v_uid, v_hash, v_name, v_avatar, true);

  return public._match_state(v_match, 1);
end;
$$;

-- Join a room, take the open seat, or reconnect to a seat you already own.
create or replace function public.join_room(
  p_code text,
  p_guest_token text default null,
  p_guest_name text default null,
  p_guest_avatar text default null
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_code text := upper(btrim(coalesce(p_code, '')));
  v_match public.matches;
  v_profile public.profiles;
  v_seat integer;
  v_name text;
  v_avatar text;
  v_hash text;
  v_rp integer := 0;
begin
  select * into v_match from public.matches where code = v_code for update;
  if not found then
    return jsonb_build_object('ok', false, 'error', 'ROOM_NOT_FOUND', 'message', 'No table with that code. Check the code and try again.');
  end if;

  v_seat := public._caller_seat(v_match.id, p_guest_token);
  if v_seat is not null then
    if v_match.status = 'waiting' then
      update public.match_players set ready = true
      where match_id = v_match.id and seat = v_seat and ready = false;
      v_match := public._activate_if_ready(v_match.id);
    end if;
    return public._match_state(v_match, v_seat);
  end if;

  if v_match.status = 'waiting' and v_match.player2_name is null then
    if v_uid is not null then
      select * into v_profile from public.profiles where id = v_uid;
      if not found then
        return jsonb_build_object('ok', false, 'error', 'PROFILE_MISSING', 'message', 'Your player profile is missing. Sign out and back in to rebuild it.');
      end if;
      v_name := v_profile.username;
      v_avatar := v_profile.avatar_color;
      v_rp := v_profile.rp;
    else
      if p_guest_token is null or char_length(p_guest_token) < 16 or char_length(p_guest_token) > 200 then
        return jsonb_build_object('ok', false, 'error', 'IDENTITY_REQUIRED', 'message', 'Add a guest name before joining a table.');
      end if;
      v_name := btrim(left(regexp_replace(coalesce(p_guest_name, ''), '[[:cntrl:]]', '', 'g'), 16));
      if v_name = '' then
        return jsonb_build_object('ok', false, 'error', 'IDENTITY_REQUIRED', 'message', 'Add a guest name before joining a table.');
      end if;
      v_avatar := public._avatar_or_default(p_guest_avatar);
      v_hash := encode(extensions.digest(p_guest_token, 'sha256'), 'hex');
    end if;

    update public.matches set
      player2_id = v_uid,
      player2_name = v_name,
      player2_avatar = v_avatar,
      player2_rp = v_rp
    where id = v_match.id;

    insert into public.match_players (match_id, seat, user_id, guest_token_hash, display_name, avatar_color, ready)
    values (v_match.id, 2, v_uid, v_hash, v_name, v_avatar, true);

    v_match := public._activate_if_ready(v_match.id);
    return public._match_state(v_match, 2);
  end if;

  return jsonb_build_object(
    'ok', false,
    'error', case when v_match.status = 'finished' then 'ROOM_FINISHED' else 'ROOM_FULL' end,
    'message', case when v_match.status = 'finished' then 'This table has already wrapped up.' else 'This table is already full.' end,
    'match', to_jsonb(v_match)
  );
end;
$$;

create or replace function public.get_room_state(
  p_code text,
  p_guest_token text default null
)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_match public.matches;
  v_seat integer;
begin
  select * into v_match from public.matches where code = upper(btrim(coalesce(p_code, '')));
  if not found then
    return jsonb_build_object('ok', false, 'error', 'ROOM_NOT_FOUND', 'message', 'No table with that code.');
  end if;

  v_seat := public._caller_seat(v_match.id, p_guest_token);
  if v_seat is null then
    return jsonb_build_object('ok', false, 'error', 'NOT_A_PLAYER', 'message', 'You are not seated at this table.');
  end if;

  return public._match_state(v_match, v_seat);
end;
$$;

-- Server-authoritative move validation, gravity, win/draw detection and turn clock.
create or replace function public.make_move(
  p_code text,
  p_column integer,
  p_guest_token text default null
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_match public.matches;
  v_seat integer;
  v_r integer;
  v_row integer;
  v_idx integer;
  v_board jsonb;
  v_count integer;
  v_cells integer[];
  v_finished public.matches;
begin
  select * into v_match from public.matches where code = upper(btrim(coalesce(p_code, ''))) for update;
  if not found then
    return jsonb_build_object('ok', false, 'error', 'ROOM_NOT_FOUND', 'message', 'No table with that code.');
  end if;

  v_seat := public._caller_seat(v_match.id, p_guest_token);
  if v_seat is null then
    return jsonb_build_object('ok', false, 'error', 'NOT_A_PLAYER', 'message', 'You are not seated at this table.');
  end if;

  if v_match.status <> 'active' then
    return jsonb_build_object(
      'ok', false,
      'error', case when v_match.status = 'finished' then 'MATCH_FINISHED' else 'MATCH_NOT_ACTIVE' end,
      'message', case when v_match.status = 'finished' then 'This match is already over.' else 'This match has not started yet.' end,
      'match', to_jsonb(v_match)
    );
  end if;

  -- The clock ran out before this move arrived: the player on the clock forfeits.
  if v_match.turn_deadline is not null and now() > v_match.turn_deadline then
    v_finished := public._finish_match(
      v_match.id,
      case v_match.current_turn when 1 then 'p2' else 'p1' end,
      case v_match.current_turn when 1 then 2 else 1 end,
      'timeout',
      array[]::integer[]
    );
    return public._match_state(v_finished, v_seat);
  end if;

  if v_match.current_turn <> v_seat then
    return jsonb_build_object('ok', false, 'error', 'NOT_YOUR_TURN', 'message', 'It is not your turn yet.', 'match', to_jsonb(v_match));
  end if;

  if p_column is null or p_column < 0 or p_column > 6 then
    return jsonb_build_object('ok', false, 'error', 'INVALID_COLUMN', 'message', 'Pick a column between 1 and 7.');
  end if;

  v_row := null;
  for v_r in reverse 5..0 loop
    v_idx := v_r * 7 + p_column;
    if (v_match.board ->> v_idx) = '0' then
      v_row := v_r;
      exit;
    end if;
  end loop;

  if v_row is null then
    return jsonb_build_object('ok', false, 'error', 'COLUMN_FULL', 'message', 'That column is full. Try another.');
  end if;

  v_idx := v_row * 7 + p_column;
  v_board := jsonb_set(v_match.board, array[v_idx::text], to_jsonb(v_seat), false);
  v_count := v_match.move_count + 1;
  v_cells := public._winning_cells(v_board, v_seat);

  if coalesce(array_length(v_cells, 1), 0) >= 4 then
    update public.matches set board = v_board, move_count = v_count where id = v_match.id;
    v_finished := public._finish_match(
      v_match.id,
      case when v_seat = 1 then 'p1' else 'p2' end,
      v_seat,
      'connect4',
      v_cells
    );
    return public._match_state(v_finished, v_seat);
  end if;

  if v_count >= 42 then
    update public.matches set board = v_board, move_count = 42 where id = v_match.id;
    v_finished := public._finish_match(v_match.id, 'draw', null, null, array[]::integer[]);
    return public._match_state(v_finished, v_seat);
  end if;

  update public.matches set
    board = v_board,
    move_count = v_count,
    current_turn = case when v_seat = 1 then 2 else 1 end,
    turn_deadline = now() + make_interval(secs => turn_seconds)
  where id = v_match.id
  returning * into v_match;

  return public._match_state(v_match, v_seat);
end;
$$;

-- Resign, or claim a timeout once the turn deadline has actually passed.
create or replace function public.forfeit_match(
  p_code text,
  p_guest_token text default null,
  p_reason text default 'resign'
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_match public.matches;
  v_seat integer;
  v_reason text := coalesce(p_reason, 'resign');
  v_forfeiter integer;
  v_winner integer;
begin
  select * into v_match from public.matches where code = upper(btrim(coalesce(p_code, ''))) for update;
  if not found then
    return jsonb_build_object('ok', false, 'error', 'ROOM_NOT_FOUND', 'message', 'No table with that code.');
  end if;

  v_seat := public._caller_seat(v_match.id, p_guest_token);
  if v_seat is null then
    return jsonb_build_object('ok', false, 'error', 'NOT_A_PLAYER', 'message', 'You are not seated at this table.');
  end if;

  if v_match.status = 'finished' then
    return public._match_state(v_match, v_seat) || jsonb_build_object('already_finished', true);
  end if;

  if v_match.status <> 'active' then
    return jsonb_build_object('ok', false, 'error', 'MATCH_NOT_ACTIVE', 'message', 'This match is not active yet.', 'match', to_jsonb(v_match));
  end if;

  if v_reason not in ('resign', 'timeout') then
    return jsonb_build_object('ok', false, 'error', 'INVALID_REASON', 'message', 'Unknown forfeit reason.');
  end if;

  if v_reason = 'timeout' then
    if v_match.turn_deadline is null or now() < v_match.turn_deadline then
      return jsonb_build_object('ok', false, 'error', 'TOO_EARLY', 'message', 'The turn timer is still running.');
    end if;
    v_forfeiter := v_match.current_turn;
  else
    v_forfeiter := v_seat;
  end if;

  v_winner := case when v_forfeiter = 1 then 2 else 1 end;
  v_match := public._finish_match(
    v_match.id,
    case when v_winner = 1 then 'p1' else 'p2' end,
    v_winner,
    v_reason,
    array[]::integer[]
  );

  return public._match_state(v_match, v_seat);
end;
$$;

-- Matchmaking queue entry point. A transaction-scoped advisory lock serializes
-- pairing so two players polling at the same instant cannot miss each other.
create or replace function public.find_ranked_match()
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_me public.profiles;
  v_opp public.matchmaking_queue;
  v_opp_avatar text;
  v_match public.matches;
  v_code text;
  v_seat integer;
  v_season uuid;
  v_my_first boolean;
  v_size integer;
begin
  if v_uid is null then
    return jsonb_build_object('ok', false, 'error', 'AUTH_REQUIRED', 'message', 'Sign in to play ranked.');
  end if;

  select * into v_me from public.profiles where id = v_uid;
  if not found then
    return jsonb_build_object('ok', false, 'error', 'PROFILE_MISSING', 'message', 'Your player profile is missing. Sign out and back in to rebuild it.');
  end if;

  perform pg_advisory_xact_lock(hashtext('dropfour_matchmaking'));

  -- Already in a live ranked match? Send them straight back.
  select m.* into v_match
  from public.matches m
  join public.match_players mp on mp.match_id = m.id
  where mp.user_id = v_uid and m.mode = 'ranked' and m.status = 'active'
  order by m.started_at desc
  limit 1;

  if found then
    select mp.seat into v_seat
    from public.match_players mp
    where mp.match_id = v_match.id and mp.user_id = v_uid;
    return jsonb_build_object('ok', true, 'matched', true, 'code', v_match.code, 'seat', v_seat);
  end if;

  delete from public.matchmaking_queue
  where (status = 'waiting' and joined_at < now() - interval '90 seconds')
     or (status = 'matched' and joined_at < now() - interval '10 minutes');

  insert into public.matchmaking_queue as q (user_id, rp, display_name, joined_at, status, match_id)
  values (v_uid, v_me.rp, v_me.username, now(), 'waiting', null)
  on conflict (user_id) do update set
    rp = excluded.rp,
    display_name = excluded.display_name,
    joined_at = case when q.status = 'waiting' then q.joined_at else now() end,
    status = 'waiting',
    match_id = null;

  select q.* into v_opp
  from public.matchmaking_queue q
  where q.user_id <> v_uid
    and q.status = 'waiting'
    and q.joined_at > now() - interval '90 seconds'
    and abs(q.rp - v_me.rp) <= case
      when q.joined_at < now() - interval '15 seconds' then 1000
      else 300
    end
  order by q.joined_at asc
  limit 1
  for update;

  if found then
    select coalesce(avatar_color, 'slate') into v_opp_avatar from public.profiles where id = v_opp.user_id;
    v_opp_avatar := coalesce(v_opp_avatar, 'slate');
    v_code := public._generate_room_code();
    select id into v_season from public.seasons where is_active limit 1;
    v_my_first := (get_byte(extensions.gen_random_bytes(1), 0) % 2) = 0;

    insert into public.matches (
      code, mode, status, current_turn,
      player1_id, player2_id, player1_name, player2_name,
      player1_avatar, player2_avatar, player1_rp, player2_rp,
      turn_deadline, season_id, started_at
    ) values (
      v_code, 'ranked', 'active', 1,
      case when v_my_first then v_uid else v_opp.user_id end,
      case when v_my_first then v_opp.user_id else v_uid end,
      case when v_my_first then v_me.username else v_opp.display_name end,
      case when v_my_first then v_opp.display_name else v_me.username end,
      case when v_my_first then v_me.avatar_color else v_opp_avatar end,
      case when v_my_first then v_opp_avatar else v_me.avatar_color end,
      case when v_my_first then v_me.rp else v_opp.rp end,
      case when v_my_first then v_opp.rp else v_me.rp end,
      now() + interval '30 seconds',
      v_season,
      now()
    )
    returning * into v_match;

    insert into public.match_players (match_id, seat, user_id, display_name, avatar_color, ready)
    values
      (v_match.id, 1, v_match.player1_id, v_match.player1_name, v_match.player1_avatar, true),
      (v_match.id, 2, v_match.player2_id, v_match.player2_name, v_match.player2_avatar, true);

    update public.matchmaking_queue
    set status = 'matched', match_id = v_match.id
    where user_id in (v_uid, v_opp.user_id);

    return jsonb_build_object(
      'ok', true, 'matched', true, 'code', v_code,
      'seat', case when v_my_first then 1 else 2 end
    );
  end if;

  select count(*) into v_size
  from public.matchmaking_queue
  where status = 'waiting' and joined_at > now() - interval '90 seconds';

  return jsonb_build_object('ok', true, 'matched', false, 'queue_size', v_size);
end;
$$;

create or replace function public.leave_queue()
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
begin
  if v_uid is null then
    return jsonb_build_object('ok', false, 'error', 'AUTH_REQUIRED');
  end if;
  delete from public.matchmaking_queue where user_id = v_uid and status = 'waiting';
  return jsonb_build_object('ok', true);
end;
$$;

-- Creates the next game with seats swapped. The new room waits for both players
-- to arrive (ready handshake) before its clock starts. The old row's rematch_code
-- is the realtime signal that tells the opponent where to go.
create or replace function public.create_rematch(
  p_code text,
  p_guest_token text default null
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_old public.matches;
  v_new public.matches;
  v_seat integer;
  v_new_seat integer;
  v_code text;
  v_season uuid;
  v_p1_id uuid;
  v_p2_id uuid;
  v_p1_name text;
  v_p2_name text;
  v_p1_avatar text;
  v_p2_avatar text;
  v_p1_rp integer;
  v_p2_rp integer;
begin
  select * into v_old from public.matches where code = upper(btrim(coalesce(p_code, ''))) for update;
  if not found then
    return jsonb_build_object('ok', false, 'error', 'ROOM_NOT_FOUND', 'message', 'No table with that code.');
  end if;

  v_seat := public._caller_seat(v_old.id, p_guest_token);
  if v_seat is null then
    return jsonb_build_object('ok', false, 'error', 'NOT_A_PLAYER', 'message', 'You are not seated at this table.');
  end if;

  if v_old.status <> 'finished' then
    return jsonb_build_object('ok', false, 'error', 'MATCH_NOT_FINISHED', 'message', 'Finish this game before asking for a rematch.');
  end if;

  if v_old.rematch_code is not null then
    select * into v_new from public.matches where code = v_old.rematch_code;
    if found then
      v_new_seat := public._caller_seat(v_new.id, p_guest_token);
      if v_new_seat is not null then
        if v_new.status = 'waiting' then
          update public.match_players set ready = true
          where match_id = v_new.id and seat = v_new_seat and ready = false;
          v_new := public._activate_if_ready(v_new.id);
        end if;
        return public._match_state(v_new, v_new_seat);
      end if;
    end if;
  end if;

  if v_old.player2_name is null then
    return jsonb_build_object('ok', false, 'error', 'ROOM_INCOMPLETE', 'message', 'A rematch needs two players.');
  end if;

  v_p1_id := v_old.player2_id;
  v_p1_name := v_old.player2_name;
  v_p1_avatar := coalesce(v_old.player2_avatar, 'slate');
  v_p2_id := v_old.player1_id;
  v_p2_name := v_old.player1_name;
  v_p2_avatar := v_old.player1_avatar;
  v_p1_rp := coalesce((select rp from public.profiles where id = v_p1_id), v_old.player2_rp, 1000);
  v_p2_rp := coalesce((select rp from public.profiles where id = v_p2_id), v_old.player1_rp, 0);

  v_code := public._generate_room_code();
  select id into v_season from public.seasons where is_active limit 1;

  insert into public.matches (
    code, mode, status,
    player1_id, player2_id, player1_name, player2_name,
    player1_avatar, player2_avatar, player1_rp, player2_rp,
    season_id, rematch_of
  ) values (
    v_code, v_old.mode, 'waiting',
    v_p1_id, v_p2_id, v_p1_name, v_p2_name,
    v_p1_avatar, v_p2_avatar, v_p1_rp, v_p2_rp,
    v_season, v_old.id
  )
  returning * into v_new;

  insert into public.match_players (match_id, seat, user_id, guest_token_hash, display_name, avatar_color, ready)
  select v_new.id, 3 - mp.seat, mp.user_id, mp.guest_token_hash, mp.display_name, mp.avatar_color, (mp.seat = v_seat)
  from public.match_players mp
  where mp.match_id = v_old.id;

  v_new_seat := 3 - v_seat;
  update public.matches set rematch_code = v_code where id = v_old.id;

  return public._match_state(v_new, v_new_seat);
end;
$$;

create or replace function public.set_avatar_color(p_color text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
begin
  if v_uid is null then
    return jsonb_build_object('ok', false, 'error', 'AUTH_REQUIRED', 'message', 'Sign in to update your profile.');
  end if;
  if p_color is null or p_color not in ('coral', 'amber', 'slate', 'cream') then
    return jsonb_build_object('ok', false, 'error', 'INVALID_COLOR', 'message', 'Pick one of the four badge colors.');
  end if;

  update public.profiles set avatar_color = p_color, updated_at = now() where id = v_uid;
  return jsonb_build_object('ok', true, 'avatar_color', p_color);
end;
$$;

-- Leaderboard rows for every filter, ordered and ranked server-side.
-- global: current RP / MMR. season: RP earned in the active season.
-- streak: current win streak (ties broken by RP).
create or replace function public.get_leaderboard(p_filter text default 'global')
returns table (
  rank bigint,
  user_id uuid,
  username text,
  avatar_color text,
  rp integer,
  points integer,
  wins integer,
  losses integer,
  draws integer,
  win_rate numeric,
  streak integer,
  best_streak integer
)
language sql
stable
security definer
set search_path = ''
as $$
  with params as (
    select case when p_filter in ('global', 'season', 'streak') then p_filter else 'global' end as f
  ),
  active_season as (
    select id from public.seasons where is_active limit 1
  ),
  sp as (
    select mp.user_id,
      coalesce(sum(
        case when m.mode = 'ranked' then
          case mp.seat when 1 then m.p1_rp_delta else m.p2_rp_delta end
        else 0 end
      ), 0)::integer as season_rp
    from public.matches m
    join public.match_players mp on mp.match_id = m.id
    where m.mode = 'ranked'
      and m.status = 'finished'
      and m.season_id = (select id from active_season)
    group by mp.user_id
  ),
  base as (
    select
      p.id as user_id,
      p.username,
      p.avatar_color,
      p.rp,
      p.wins,
      p.losses,
      p.draws,
      p.streak,
      p.best_streak,
      coalesce(sp.season_rp, 0) as season_rp,
      case (select f from params)
        when 'season' then coalesce(sp.season_rp, 0)
        else p.rp
      end as points,
      (select f from params) as f
    from public.profiles p
    left join sp on sp.user_id = p.id
    where (select f from params) <> 'season' or sp.user_id is not null
  ),
  ordered as (
    select b.*,
      row_number() over (
        order by
          case when b.f = 'streak' then b.streak end desc nulls last,
          case when b.f = 'streak' then b.points end desc nulls last,
          case when b.f <> 'streak' then b.points end desc nulls last,
          b.wins desc,
          b.username asc
      ) as rnk
    from base b
  )
  select
    o.rnk as rank,
    o.user_id,
    o.username,
    o.avatar_color,
    o.rp,
    o.points,
    o.wins,
    o.losses,
    o.draws,
    case
      when (o.wins + o.losses + o.draws) > 0
        then round((100.0 * o.wins / (o.wins + o.losses + o.draws))::numeric, 1)
      else 0::numeric
    end as win_rate,
    o.streak,
    o.best_streak
  from ordered o
  order by o.rnk
  limit 1000;
$$;

create or replace function public.get_public_stats()
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'players', (select count(*) from public.profiles),
    'games_today', (
      select count(*) from public.matches
      where status = 'finished' and finished_at >= date_trunc('day', now())
    ),
    'games_total', (select count(*) from public.matches where status = 'finished'),
    'queued', (
      select count(*) from public.matchmaking_queue
      where status = 'waiting' and joined_at > now() - interval '90 seconds'
    ),
    'open_tables', (
      select count(*) from public.matches
      where mode = 'private' and status = 'waiting' and player2_name is null
        and created_at > now() - interval '12 hours'
    )
  );
$$;

create or replace function public.list_open_rooms()
returns table (
  code text,
  host_name text,
  host_avatar text,
  host_rp integer,
  created_at timestamptz
)
language sql
stable
security definer
set search_path = ''
as $$
  select m.code, m.player1_name, m.player1_avatar, m.player1_rp, m.created_at
  from public.matches m
  where m.mode = 'private'
    and m.status = 'waiting'
    and m.player2_name is null
    and m.created_at > now() - interval '12 hours'
  order by m.created_at desc
  limit 12;
$$;

-- ---------------------------------------------------------------------------
-- Row Level Security & grants
-- ---------------------------------------------------------------------------
alter table public.profiles enable row level security;
alter table public.matches enable row level security;
alter table public.match_players enable row level security;
alter table public.matchmaking_queue enable row level security;
alter table public.seasons enable row level security;

revoke all on public.profiles from anon, authenticated;
revoke all on public.matches from anon, authenticated;
revoke all on public.match_players from anon, authenticated;
revoke all on public.matchmaking_queue from anon, authenticated;
revoke all on public.seasons from anon, authenticated;

grant select on public.profiles to anon, authenticated;
grant select on public.matches to anon, authenticated;
grant select on public.seasons to anon, authenticated;
grant select on public.matchmaking_queue to authenticated;
grant all on public.profiles, public.matches, public.match_players, public.matchmaking_queue, public.seasons to service_role;

drop policy if exists "profiles_public_read" on public.profiles;
create policy "profiles_public_read"
  on public.profiles for select
  to anon, authenticated
  using (true);

drop policy if exists "matches_public_read" on public.matches;
create policy "matches_public_read"
  on public.matches for select
  to anon, authenticated
  using (true);

drop policy if exists "seasons_public_read" on public.seasons;
create policy "seasons_public_read"
  on public.seasons for select
  to anon, authenticated
  using (true);

drop policy if exists "queue_select_own" on public.matchmaking_queue;
create policy "queue_select_own"
  on public.matchmaking_queue for select
  to authenticated
  using (auth.uid() = user_id);

-- match_players intentionally has RLS enabled with no policies and no grants:
-- seat ownership and guest token hashes are only reachable through RPCs.

-- Internal helpers: not callable through the Data API.
revoke all on function public.handle_new_user() from public, anon, authenticated;
revoke all on function public._generate_room_code() from public, anon, authenticated;
revoke all on function public._winning_cells(jsonb, integer) from public, anon, authenticated;
revoke all on function public._avatar_or_default(text) from public, anon, authenticated;
revoke all on function public._caller_seat(uuid, text) from public, anon, authenticated;
revoke all on function public._match_state(public.matches, integer) from public, anon, authenticated;
revoke all on function public._finish_match(uuid, text, integer, text, integer[]) from public, anon, authenticated;
revoke all on function public._activate_if_ready(uuid) from public, anon, authenticated;

-- Public RPCs: guests (anon) can use rooms and moves; ranked tools require a session.
revoke all on function public.create_room(text, text, text) from public;
grant execute on function public.create_room(text, text, text) to anon, authenticated;

revoke all on function public.join_room(text, text, text, text) from public;
grant execute on function public.join_room(text, text, text, text) to anon, authenticated;

revoke all on function public.get_room_state(text, text) from public;
grant execute on function public.get_room_state(text, text) to anon, authenticated;

revoke all on function public.make_move(text, integer, text) from public;
grant execute on function public.make_move(text, integer, text) to anon, authenticated;

revoke all on function public.forfeit_match(text, text, text) from public;
grant execute on function public.forfeit_match(text, text, text) to anon, authenticated;

revoke all on function public.create_rematch(text, text) from public;
grant execute on function public.create_rematch(text, text) to anon, authenticated;

revoke all on function public.find_ranked_match() from public;
grant execute on function public.find_ranked_match() to authenticated;

revoke all on function public.leave_queue() from public;
grant execute on function public.leave_queue() to authenticated;

revoke all on function public.set_avatar_color(text) from public;
grant execute on function public.set_avatar_color(text) to authenticated;

revoke all on function public.get_leaderboard(text) from public;
grant execute on function public.get_leaderboard(text) to anon, authenticated;

revoke all on function public.get_public_stats() from public;
grant execute on function public.get_public_stats() to anon, authenticated;

revoke all on function public.list_open_rooms() from public;
grant execute on function public.list_open_rooms() to anon, authenticated;

-- ---------------------------------------------------------------------------
-- Realtime publications
-- ---------------------------------------------------------------------------
do $$
begin
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'matches'
  ) then
    execute 'alter publication supabase_realtime add table public.matches';
  end if;

  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'matchmaking_queue'
  ) then
    execute 'alter publication supabase_realtime add table public.matchmaking_queue';
  end if;
end
$$;

-- ---------------------------------------------------------------------------
-- Seed the first season
-- ---------------------------------------------------------------------------
insert into public.seasons (name, number, starts_at, ends_at, is_active)
select 'Ember Season', 1, date_trunc('month', now()), date_trunc('month', now()) + interval '3 months', true
where not exists (select 1 from public.seasons);

commit;
