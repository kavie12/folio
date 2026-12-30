import { nextEpisode } from '../lib/episodes';
import type { Suggestion, TvProgress, WatchEntry } from '../types/media';
import { fetchAllHistory } from './history';
import { fetchCollection, fetchCollectionId, fetchShowEpisodes } from './tmdb';

/** Lookups running at once. The Worker and the browser cache them for a day, so only the first visit is slow. */
const CONCURRENCY = 8;

/** Runs `fn` on every item, a few at a time, keeping the order. */
async function settleAll<T, R>(items: T[], fn: (item: T) => Promise<R>): Promise<PromiseSettledResult<R>[]> {
  const results: PromiseSettledResult<R>[] = new Array(items.length);
  let next = 0;
  const worker = async () => {
    while (next < items.length) {
      const i = next++;
      [results[i]] = await Promise.allSettled([fn(items[i])]);
    }
  };
  await Promise.all(Array.from({ length: Math.min(CONCURRENCY, items.length) }, worker));
  return results;
}

/** The values that arrived. A title that can't be looked up is skipped, but if nothing arrived that is an error. */
function arrived<R>(results: PromiseSettledResult<R>[]): R[] {
  const ok = results.filter((r): r is PromiseFulfilledResult<R> => r.status === 'fulfilled');
  if (results.length > 0 && ok.length === 0) throw (results[0] as PromiseRejectedResult).reason;
  return ok.map((r) => r.value);
}

/** The next episode of every show tracked in the history (a season recorded), most recently watched first. */
async function suggestEpisodes(history: WatchEntry[]): Promise<Suggestion[]> {
  const shows = history.filter((e): e is WatchEntry & { progress: TvProgress } => e.mediaType === 'tv' && e.progress !== null);
  const suggestions = arrived(
    await settleAll(shows, async ({ id, title, posterPath, releaseYear, progress }): Promise<Suggestion | null> => {
      const { episodeCounts, lastAired } = await fetchShowEpisodes(id);
      const next = nextEpisode(progress, episodeCounts, lastAired);
      return next && { id, mediaType: 'tv', title, posterPath, releaseYear, ...next };
    }),
  );
  return suggestions.filter((s): s is Suggestion => s !== null);
}

/** The unwatched movies in the TMDB collections of every watched movie. */
async function suggestMovies(history: WatchEntry[]): Promise<Suggestion[]> {
  const watched = history.filter((e) => e.mediaType === 'movie').map((e) => e.id);
  const ids = arrived(await settleAll(watched, fetchCollectionId)).filter((id): id is number => id !== null);
  const collections = arrived(await settleAll([...new Set(ids)], fetchCollection));

  const seen = new Set(watched);
  return collections.flatMap(({ name, movies }) =>
    movies
      .filter((m) => !seen.has(m.id) && seen.add(m.id))
      .map((m): Suggestion => ({ ...m, mediaType: 'movie', collection: name })),
  );
}

/** Worked out from the history and never stored. Titles already in Continue are left out by useSuggestions. */
export async function fetchSuggestions(): Promise<Suggestion[]> {
  const history = await fetchAllHistory();
  const results = await Promise.allSettled([suggestEpisodes(history), suggestMovies(history)]);
  const suggestions = arrived(results).flat();
  // One half failed and the other is empty: say so, instead of claiming there is nothing to suggest.
  const failed = results.find((r) => r.status === 'rejected');
  if (failed && suggestions.length === 0) throw failed.reason;
  return suggestions;
}
