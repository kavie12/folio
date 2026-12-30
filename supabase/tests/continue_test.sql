-- The rules the database enforces on Continue and the Watchlist, whichever app writes. Run: npx supabase test db
begin;
create extension if not exists pgtap with schema extensions;
select plan(14);

insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-000000000001', 'one@example.com'),
  ('00000000-0000-0000-0000-000000000002', 'two@example.com');
set local role authenticated;
set local request.jwt.claims = '{"sub": "00000000-0000-0000-0000-000000000001", "role": "authenticated"}';

create function pg_temp.in_continue() returns text language sql as
  $$ select coalesce(string_agg(media_type || ':' || media_id, ',' order by media_type, media_id), '') from public.continue_watching $$;

-- ── what may be saved ──
select throws_ok(
  $$ insert into continue_watching (media_id, media_type, title, season, episode, url) values (1, 'tv', 'Show', 8, 5, 'https://x.test') $$,
  '23514', null, 'an untracked show is refused');
select lives_ok(
  $$ insert into continue_watching (media_id, media_type, title, season, episode, url, manual) values (2, 'tv', 'By hand', 1, 1, 'https://x.test', true) $$,
  'unless it was added by hand');
select throws_ok(
  $$ insert into continue_watching (media_id, media_type, title, url, manual) values (3, 'tv', 'Show', 'https://x.test', true) $$,
  '23514', null, 'a show needs a season and an episode');
select throws_ok(
  $$ insert into continue_watching (media_id, media_type, title, season, episode, url) values (3, 'movie', 'Movie', 1, 1, 'https://x.test') $$,
  '23514', null, 'a movie has neither');
select throws_ok(
  $$ insert into continue_watching (media_id, media_type, title, url) values (3, 'movie', 'Movie', 'javascript:alert(1)') $$,
  '23514', null, 'only http(s) links are stored');

-- ── a movie and a show with the same TMDB id are separate titles ──
insert into watch_history (media_id, media_type, title, last_season, last_episode) values (1, 'tv', 'Show', 8, 4);
insert into continue_watching (media_id, media_type, title, season, episode, url) values (1, 'tv', 'Show', 8, 5, 'https://x.test');
insert into continue_watching (media_id, media_type, title, url) values (1, 'movie', 'Movie', 'https://x.test');
select is(pg_temp.in_continue(), 'movie:1,tv:1,tv:2', 'both are kept');

-- ── how entries leave ──
insert into watch_history (media_id, media_type, title) values (1, 'movie', 'Movie');
select is(pg_temp.in_continue(), 'tv:1,tv:2', 'a watched movie leaves, the show stays');
select throws_ok(
  $$ insert into continue_watching (media_id, media_type, title, url) values (1, 'movie', 'Movie', 'https://x.test') $$,
  '23514', null, 'a watched movie is not saved again');
update watch_history set last_episode = 5 where media_id = 1 and media_type = 'tv';
select is(pg_temp.in_continue(), 'tv:2', 'an episode leaves when progress reaches it');
insert into continue_watching (media_id, media_type, title, season, episode, url) values (1, 'tv', 'Show', 8, 6, 'https://x.test');
delete from watch_history where media_id = 1 and media_type = 'tv';
select is(pg_temp.in_continue(), 'tv:2', 'removing a show from the history removes its automatic entry');

-- ── watchlist ──
insert into watchlist (media_id, media_type, title) values (5, 'movie', 'Later');
insert into watch_history (media_id, media_type, title) values (5, 'movie', 'Later');
select is((select count(*) from watchlist), 0::bigint, 'watching a title takes it off the watchlist');

-- ── each user sees only their own rows ──
set local request.jwt.claims = '{"sub": "00000000-0000-0000-0000-000000000002", "role": "authenticated"}';
select is((select count(*) from continue_watching), 0::bigint, 'Continue is private');
select is((select count(*) from watch_history), 0::bigint, 'the history is private');
select throws_ok(
  $$ insert into watch_history (user_id, media_id, media_type, title) values ('00000000-0000-0000-0000-000000000001', 9, 'movie', 'X') $$,
  '42501', null, 'nobody can write for someone else');

select * from finish();
rollback;
