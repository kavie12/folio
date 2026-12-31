import { nextEpisode } from '../lib/episodes';
import type { CatchUpItem, WatchEntry } from '../types/media';
import { fetchAllHistory } from './history';
import { fetchCollectionIds, fetchCollections, fetchShowEpisodes } from './tmdb';

/** The next episode of every show tracked in the history (a season recorded), most recently watched first. */
async function catchUpEpisodes(history: WatchEntry[]): Promise<CatchUpItem[]> {
  const shows = history.filter((e) => e.mediaType === 'tv' && e.progress);
  const details = await fetchShowEpisodes(shows.map((e) => e.id));

  return shows.flatMap(({ id, title, posterPath, releaseYear, progress }): CatchUpItem[] => {
    const show = details.get(id);
    const next = show && progress && nextEpisode(progress, show.episodeCounts, show.lastAired);
    return next ? [{ id, mediaType: 'tv', title, posterPath, releaseYear, ...next }] : [];
  });
}

/** The unwatched movies in the TMDB collections of every watched movie, most recently watched collection first. */
async function catchUpMovies(history: WatchEntry[]): Promise<CatchUpItem[]> {
  const watched = history.filter((e) => e.mediaType === 'movie').map((e) => e.id);
  const collectionOf = await fetchCollectionIds(watched);
  const ids = [...new Set(watched.flatMap((id) => collectionOf.get(id) ?? []))];
  const collections = await fetchCollections(ids);

  const seen = new Set(watched);
  return ids.flatMap((id) => {
    const { name, movies } = collections.get(id) ?? { name: '', movies: [] };
    return movies
      .filter((m) => !seen.has(m.id) && seen.add(m.id))
      .map((m): CatchUpItem => ({ ...m, mediaType: 'movie', collection: name }));
  });
}

/** Worked out from the history and never stored. Titles already in Up next are left out by useCatchUp. */
export async function fetchCatchUp(): Promise<CatchUpItem[]> {
  const history = await fetchAllHistory();
  const results = await Promise.allSettled([catchUpEpisodes(history), catchUpMovies(history)]);
  const catchUp = results.flatMap((r) => (r.status === 'fulfilled' ? r.value : []));
  // One half may fail while the other has something to show. With nothing to show, a failure is an error.
  const failed = results.find((r) => r.status === 'rejected');
  if (failed && catchUp.length === 0) throw failed.reason;
  return catchUp;
}
