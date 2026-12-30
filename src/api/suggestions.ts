import { nextEpisode } from '../lib/episodes';
import type { Suggestion, WatchEntry } from '../types/media';
import { fetchAllHistory } from './history';
import { fetchCollectionIds, fetchCollections, fetchShowEpisodes } from './tmdb';

/** The next episode of every show tracked in the history (a season recorded), most recently watched first. */
async function suggestEpisodes(history: WatchEntry[]): Promise<Suggestion[]> {
  const shows = history.filter((e) => e.mediaType === 'tv' && e.progress);
  const details = await fetchShowEpisodes(shows.map((e) => e.id));

  return shows.flatMap(({ id, title, posterPath, releaseYear, progress }): Suggestion[] => {
    const show = details.get(id);
    const next = show && progress && nextEpisode(progress, show.episodeCounts, show.lastAired);
    return next ? [{ id, mediaType: 'tv', title, posterPath, releaseYear, ...next }] : [];
  });
}

/** The unwatched movies in the TMDB collections of every watched movie, most recently watched collection first. */
async function suggestMovies(history: WatchEntry[]): Promise<Suggestion[]> {
  const watched = history.filter((e) => e.mediaType === 'movie').map((e) => e.id);
  const collectionOf = await fetchCollectionIds(watched);
  const ids = [...new Set(watched.flatMap((id) => collectionOf.get(id) ?? []))];
  const collections = await fetchCollections(ids);

  const seen = new Set(watched);
  return ids.flatMap((id) => {
    const { name, movies } = collections.get(id) ?? { name: '', movies: [] };
    return movies
      .filter((m) => !seen.has(m.id) && seen.add(m.id))
      .map((m): Suggestion => ({ ...m, mediaType: 'movie', collection: name }));
  });
}

/** Worked out from the history and never stored. Titles already in Continue are left out by useSuggestions. */
export async function fetchSuggestions(): Promise<Suggestion[]> {
  const history = await fetchAllHistory();
  const results = await Promise.allSettled([suggestEpisodes(history), suggestMovies(history)]);
  const suggestions = results.flatMap((r) => (r.status === 'fulfilled' ? r.value : []));
  // One half may fail while the other has something to show. With nothing to show, a failure is an error.
  const failed = results.find((r) => r.status === 'rejected');
  if (failed && suggestions.length === 0) throw failed.reason;
  return suggestions;
}
