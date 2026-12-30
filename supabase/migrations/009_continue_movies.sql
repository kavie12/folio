-- Continue holds movies as well as the next episode of a show.
-- Run once in the Supabase SQL editor (safe to re-run). Existing rows are all TV, so they become media_type = 'tv'.
-- Update the Folio Tracker extension right after: versions before this one can no longer save to Continue.
begin;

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

create or replace function public.remove_continue_after_removal()
returns trigger language plpgsql as $$
begin
  if old.media_type = 'tv' then
    delete from public.continue_watching
    where user_id = old.user_id and media_id = old.media_id and media_type = 'tv' and not manual;
  end if;
  return null;
end; $$;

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

commit;

-- Let the REST API see the new column straight away.
notify pgrst, 'reload schema';
