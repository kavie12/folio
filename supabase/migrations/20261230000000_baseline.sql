-- Folio's whole schema at the point migrations became automatic. It replaces the numbered files that were run by
-- hand, and every statement is safe to re-run, so it applies to a new database and to an existing one alike.
-- Do not edit it: changes go in a new file (npx supabase migration new <name>).

-- ───────── Watch history ─────────
create table if not exists public.watch_history (
  id            uuid primary key default gen_random_uuid(),
  user_id       uuid not null default auth.uid() references auth.users(id) on delete cascade,
  media_id      integer not null,                         -- TMDB id
  media_type    text not null check (media_type in ('movie', 'tv')),
  title         text not null,                            -- snapshot so history renders without calling TMDB
  poster_path   text,
  release_year  integer,
  last_season   integer check (last_season  >= 1),        -- TV only: latest watched season (required if an episode is set)...
  last_episode  integer check (last_episode >= 1),        -- ...and episode (optional)
  watched_at    timestamptz not null default now(),
  unique (user_id, media_id, media_type)
);

-- For databases created before TV progress existed
alter table public.watch_history
  add column if not exists last_season  integer check (last_season  >= 1),
  add column if not exists last_episode integer check (last_episode >= 1);

alter table public.watch_history drop constraint if exists watch_history_progress_check;
alter table public.watch_history add constraint watch_history_progress_check
  check ((last_episode is null or last_season is not null)
         and (media_type = 'tv' or (last_season is null and last_episode is null)));

create index if not exists watch_history_user_recent_idx
  on public.watch_history (user_id, watched_at desc);

alter table public.watch_history enable row level security;

drop policy if exists "Read own history"   on public.watch_history;
drop policy if exists "Insert own history" on public.watch_history;
drop policy if exists "Update own history" on public.watch_history;
drop policy if exists "Delete own history" on public.watch_history;
create policy "Read own history"   on public.watch_history for select using (auth.uid() = user_id);
create policy "Insert own history" on public.watch_history for insert with check (auth.uid() = user_id);
create policy "Update own history" on public.watch_history for update using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "Delete own history" on public.watch_history for delete using (auth.uid() = user_id);

-- ───────── Account deletion ─────────
-- Permanently deletes the caller's account. History goes with it (on delete cascade).
create or replace function public.delete_account()
returns void language plpgsql security definer set search_path = public, auth as $$
begin
  if auth.uid() is null then raise exception 'Not authenticated'; end if;
  delete from auth.users where id = auth.uid();
end; $$;

revoke all on function public.delete_account() from public;
grant execute on function public.delete_account() to authenticated;

-- ───────── Continue (next episode to watch, or a movie that was started) ─────────
create table if not exists public.continue_watching (
  id            uuid primary key default gen_random_uuid(),
  user_id       uuid not null default auth.uid() references auth.users(id) on delete cascade,
  media_id      integer not null,                         -- TMDB id
  media_type    text not null default 'tv' check (media_type in ('movie', 'tv')),
  title         text not null,                            -- snapshot, like watch_history
  poster_path   text,
  release_year  integer,
  season        integer check (season  >= 1),             -- TV only: the episode to watch next
  episode       integer check (episode >= 1),
  url           text not null check (url ~* '^https?://' and char_length(url) <= 2048),
  updated_at    timestamptz not null default now(),
  manual        boolean not null default false,           -- added by the user, not by the automatic rule
  constraint continue_watching_user_media_key unique (user_id, media_id, media_type) -- one entry per title
);

-- For databases created before manual entries existed
alter table public.continue_watching add column if not exists manual boolean not null default false;

-- For databases created before Continue held movies
alter table public.continue_watching
  add column if not exists media_type text not null default 'tv' check (media_type in ('movie', 'tv')),
  alter column season  drop not null,
  alter column episode drop not null;

-- TMDB numbers movies and shows separately, so the same id can be one of each.
alter table public.continue_watching drop constraint if exists continue_watching_user_id_media_id_key;
alter table public.continue_watching drop constraint if exists continue_watching_user_media_key;
alter table public.continue_watching add constraint continue_watching_user_media_key unique (user_id, media_id, media_type);

alter table public.continue_watching drop constraint if exists continue_watching_progress_check;
alter table public.continue_watching add constraint continue_watching_progress_check
  check ((media_type = 'tv' and season is not null and episode is not null)
         or (media_type = 'movie' and season is null and episode is null));

create index if not exists continue_watching_user_recent_idx
  on public.continue_watching (user_id, updated_at desc);

alter table public.continue_watching enable row level security;

drop policy if exists "Read own continue"   on public.continue_watching;
drop policy if exists "Insert own continue" on public.continue_watching;
drop policy if exists "Update own continue" on public.continue_watching;
drop policy if exists "Delete own continue" on public.continue_watching;
create policy "Read own continue"   on public.continue_watching for select using (auth.uid() = user_id);
create policy "Insert own continue" on public.continue_watching for insert with check (auth.uid() = user_id);
create policy "Update own continue" on public.continue_watching for update using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "Delete own continue" on public.continue_watching for delete using (auth.uid() = user_id);

-- Keep Continue consistent no matter which app changed the history.

-- Once progress reaches (or passes) the saved episode, it is no longer "next". A watched movie is done.
create or replace function public.prune_continue_after_progress()
returns trigger language plpgsql as $$
begin
  if new.media_type = 'movie' then
    -- watched: there is nothing left to continue
    delete from public.continue_watching c
    where c.user_id = new.user_id and c.media_id = new.media_id and c.media_type = 'movie';
  elsif new.last_season is null then
    -- progress cleared: the show is no longer tracked, so automatic entries go (manual ones stay)
    delete from public.continue_watching c
    where c.user_id = new.user_id and c.media_id = new.media_id and c.media_type = 'tv' and not c.manual;
  else
    -- progress reached (or passed) the saved episode, or the whole season is finished (no episode)
    delete from public.continue_watching c
    where c.user_id = new.user_id
      and c.media_id = new.media_id
      and c.media_type = 'tv'
      and (c.season < new.last_season
           or (c.season = new.last_season and (new.last_episode is null or c.episode <= new.last_episode)));
  end if;
  return null;
end; $$;

drop trigger if exists watch_history_prune_continue on public.watch_history;
create trigger watch_history_prune_continue
  after insert or update of last_season, last_episode on public.watch_history
  for each row execute function public.prune_continue_after_progress();

-- Removing a show from the history removes it from Continue.
create or replace function public.remove_continue_after_removal()
returns trigger language plpgsql as $$
begin
  if old.media_type = 'tv' then
    delete from public.continue_watching
    where user_id = old.user_id and media_id = old.media_id and media_type = 'tv' and not manual;
  end if;
  return null;
end; $$;

drop trigger if exists watch_history_remove_continue on public.watch_history;
create trigger watch_history_remove_continue
  after delete on public.watch_history
  for each row execute function public.remove_continue_after_removal();

-- Automatic entries: shows that are tracked in the history (in it, with progress recorded), and movies that are not watched yet.
create or replace function public.require_tracked_show()
returns trigger language plpgsql as $$
begin
  if new.manual then
    return new;
  end if;
  if new.media_type = 'movie' then
    if exists (
      select 1 from public.watch_history h
      where h.user_id = new.user_id and h.media_id = new.media_id and h.media_type = 'movie'
    ) then
      raise exception 'This movie is already in the history' using errcode = 'check_violation';
    end if;
    return new;
  end if;
  if not exists (
    select 1 from public.watch_history h
    where h.user_id = new.user_id and h.media_id = new.media_id
      and h.media_type = 'tv' and h.last_season is not null
  ) then
    raise exception 'This show is not tracked in the history' using errcode = 'check_violation';
  end if;
  return new;
end; $$;

drop trigger if exists continue_requires_history on public.continue_watching;
create trigger continue_requires_history
  before insert or update on public.continue_watching
  for each row execute function public.require_tracked_show();

-- ───────── Watchlist ─────────
create table if not exists public.watchlist (
  id            uuid primary key default gen_random_uuid(),
  user_id       uuid not null default auth.uid() references auth.users(id) on delete cascade,
  media_id      integer not null,                         -- TMDB id
  media_type    text not null check (media_type in ('movie', 'tv')),
  title         text not null,                            -- snapshot, like watch_history
  poster_path   text,
  release_year  integer,
  added_at      timestamptz not null default now(),
  unique (user_id, media_id, media_type)
);

create index if not exists watchlist_user_recent_idx
  on public.watchlist (user_id, added_at desc);

alter table public.watchlist enable row level security;

drop policy if exists "Read own watchlist"   on public.watchlist;
drop policy if exists "Insert own watchlist" on public.watchlist;
drop policy if exists "Delete own watchlist" on public.watchlist;
create policy "Read own watchlist"   on public.watchlist for select using (auth.uid() = user_id);
create policy "Insert own watchlist" on public.watchlist for insert with check (auth.uid() = user_id);
create policy "Delete own watchlist" on public.watchlist for delete using (auth.uid() = user_id);

-- Watching a title takes it off the watchlist, whichever app marks it as watched.
create or replace function public.remove_from_watchlist_when_watched()
returns trigger language plpgsql as $$
begin
  delete from public.watchlist
  where user_id = new.user_id and media_id = new.media_id and media_type = new.media_type;
  return null;
end; $$;

drop trigger if exists watch_history_clear_watchlist on public.watch_history;
create trigger watch_history_clear_watchlist
  after insert on public.watch_history
  for each row execute function public.remove_from_watchlist_when_watched();
