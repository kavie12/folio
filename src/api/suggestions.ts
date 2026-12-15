import { fetchCollection, fetchMovieCollectionId, fetchSeasonEpisodes } from './tmdb';
import { mediaKey, type ContinueEntry, type MovieSuggestion, type TvSuggestion, type WatchEntry } from '../types/media';

export interface Suggestions {
  tv: TvSuggestion[];
  movies: MovieSuggestion[];
}

// History can be long; suggestions only look at the most recently tracked titles
// (history arrives newest-first) so the section stays a handful of TMDB calls.
const MAX_TV_SOURCES = 20;
const MAX_MOVIE_SOURCES = 25;
const MAX_COLLECTIONS = 10;
const MAX_PER_KIND = 20;
// Seasons are numbered contiguously, but a gap (hiatus, missing season) should not be chased forever.
const MAX_SEASON_LOOKAHEAD = 3;

/** The episode after a show's recorded progress, rolling over to the next season when needed. */
async function nextEpisode(entry: WatchEntry): Promise<{ season: number; episode: number } | null> {
  const progress = entry.progress;
  const season = progress?.season ?? 1;

  if (!progress) {
    const episodes = await fetchSeasonEpisodes(entry.id, season);
    return episodes.length > 0 ? { season, episode: episodes[0] } : null;
  }
  if (progress.episode !== null) {
    const episodes = await fetchSeasonEpisodes(entry.id, season);
    const later = episodes.find((e) => e > progress.episode!);
    if (later !== undefined) return { season, episode: later };
  }
  // Season finished (or no later episode in it): first episode of the next season that exists.
  for (let s = season + 1; s <= season + MAX_SEASON_LOOKAHEAD; s += 1) {
    const episodes = await fetchSeasonEpisodes(entry.id, s);
    if (episodes.length > 0) return { season: s, episode: episodes[0] };
  }
  return null;
}

/**
 * Suggestions for the Continue page, derived (never stored):
 * - next episodes of tracked shows that are not already in Continue;
 * - unwatched movies from the TMDB collections of tracked movies.
 * Individual TMDB failures skip that title; if every lookup fails, the whole thing fails.
 */
export async function fetchSuggestions(history: WatchEntry[], continueEntries: ContinueEntry[]): Promise<Suggestions> {
  const continueTvIds = new Set(continueEntries.filter((e) => e.mediaType === 'tv').map((e) => e.id));
  const continueMovieKeys = new Set(continueEntries.filter((e) => e.mediaType === 'movie').map(mediaKey));
  const watchedMovieKeys = new Set(history.filter((e) => e.mediaType === 'movie').map(mediaKey));

  // TV: one suggestion per tracked show that Continue does not already cover.
  const tvSources = history
    .filter((e) => e.mediaType === 'tv' && !continueTvIds.has(e.id))
    .slice(0, MAX_TV_SOURCES);
  const tvResults = await Promise.allSettled(
    tvSources.map(async (entry): Promise<TvSuggestion | null> => {
      const next = await nextEpisode(entry);
      return next ? { id: entry.id, mediaType: 'tv' as const, title: entry.title, posterPath: entry.posterPath, releaseYear: entry.releaseYear, ...next } : null;
    }),
  );
  const tv = tvResults
    .filter((r): r is PromiseFulfilledResult<TvSuggestion | null> => r.status === 'fulfilled')
    .map((r) => r.value)
    .filter((s): s is TvSuggestion => s !== null)
    .slice(0, MAX_PER_KIND);

  // Movies: collections of tracked movies, most recent first, each collection fetched once.
  const movieSources = history.filter((e) => e.mediaType === 'movie').slice(0, MAX_MOVIE_SOURCES);
  const collectionIdResults = await Promise.allSettled(
    movieSources.map((entry) => fetchMovieCollectionId(entry.id)),
  );
  const collectionIds = [
    ...new Set(
      collectionIdResults
        .filter((r): r is PromiseFulfilledResult<number | null> => r.status === 'fulfilled')
        .map((r) => r.value)
        .filter((id): id is number => id !== null),
    ),
  ].slice(0, MAX_COLLECTIONS);

  const collectionResults = await Promise.allSettled(
    collectionIds.map((id) => fetchCollection(id)),
  );

  // Every lookup failing (e.g. the proxy is down) is an error, not an empty list.
  const tvFailed = tvSources.length > 0 && tvResults.every((r) => r.status === 'rejected');
  const moviesFailed = movieSources.length > 0 && collectionIdResults.every((r) => r.status === 'rejected');
  const everyAttemptedKindFailed =
    (tvSources.length === 0 || tvFailed) && (movieSources.length === 0 || moviesFailed);
  if ((tvSources.length > 0 || movieSources.length > 0) && everyAttemptedKindFailed) {
    throw new Error('Suggestions are unavailable right now. Try again in a moment.');
  }

  const movies: MovieSuggestion[] = [];
  const seen = new Set<string>();
  for (const result of collectionResults) {
    if (result.status !== 'fulfilled' || !result.value) continue;
    for (const part of result.value.parts) {
      const key = mediaKey(part);
      if (watchedMovieKeys.has(key) || continueMovieKeys.has(key) || seen.has(key)) continue;
      seen.add(key);
      movies.push({ ...part, mediaType: 'movie' as const, collectionName: result.value.name });
      if (movies.length >= MAX_PER_KIND) break;
    }
    if (movies.length >= MAX_PER_KIND) break;
  }

  return { tv, movies };
}
