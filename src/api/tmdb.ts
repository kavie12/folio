import type { Episode, MediaItem } from '../types/media';

const PROXY = (import.meta.env.VITE_TMDB_PROXY_URL ?? '').replace(/\/$/, '');
/** TMDB refuses pages beyond 500. */
const MAX_PAGES = 500;

interface TmdbResult {
  id: number;
  media_type?: string;
  title?: string;
  name?: string;
  poster_path: string | null;
  release_date?: string;
  first_air_date?: string;
}

interface TmdbPage {
  page: number;
  total_pages: number;
  results: TmdbResult[];
}

export interface MediaPage {
  items: MediaItem[];
  page: number;
  totalPages: number;
}

export const posterUrl = (path: string | null, size: 'w185' | 'w342' = 'w342') =>
  path ? `https://image.tmdb.org/t/p/${size}${path}` : null;

/** Maps a TMDB result to our model. Returns null for people and unknown types. */
function toMediaItem(r: TmdbResult): MediaItem | null {
  if (r.media_type !== 'movie' && r.media_type !== 'tv') return null;
  const date = r.release_date || r.first_air_date;
  const year = date ? parseInt(date.slice(0, 4), 10) : NaN;
  return {
    id: r.id,
    mediaType: r.media_type,
    title: r.title || r.name || 'Untitled',
    posterPath: r.poster_path,
    releaseYear: Number.isNaN(year) ? null : year,
  };
}

async function request<T>(path: string, params: Record<string, string | number> = {}): Promise<T> {
  const url = new URL(PROXY + path);
  Object.entries(params).forEach(([k, v]) => url.searchParams.set(k, String(v)));

  let res: Response;
  try {
    res = await fetch(url);
  } catch {
    throw new Error('Could not reach the title service. Check your connection and try again.');
  }
  if (!res.ok) throw new Error('The title service is unavailable right now. Try again in a moment.');
  return res.json();
}

export async function searchMedia(query: string, page: number): Promise<MediaPage> {
  const data = await request<TmdbPage>('/search', { query, page });
  return {
    items: data.results.map(toMediaItem).filter((m): m is MediaItem => m !== null),
    page: data.page ?? 1,
    totalPages: Math.min(data.total_pages ?? 1, MAX_PAGES),
  };
}

/** The Worker looks up this many ids per request. */
const BATCH_SIZE = 20;
/** Batches running at once: enough to be quick, without tripping TMDB's rate limit. */
const BATCH_CONCURRENCY = 3;

/**
 * Looks up many titles through the Worker, by id. Ids that can't be looked up are missing from the result;
 * it only fails when no batch arrives at all.
 */
async function batch<T>(kind: 'movie' | 'tv' | 'collection', ids: number[]): Promise<Map<number, T>> {
  const sorted = [...new Set(ids)].sort((a, b) => a - b); // a stable order, so repeat visits hit the cache
  const chunks: number[][] = [];
  for (let i = 0; i < sorted.length; i += BATCH_SIZE) chunks.push(sorted.slice(i, i + BATCH_SIZE));

  const found = new Map<number, T>();
  let failures = 0;
  let firstError: unknown;
  let next = 0;
  const run = async () => {
    while (next < chunks.length) {
      const chunk = chunks[next++];
      try {
        const data = await request<Record<string, T | null>>(`/batch/${kind}`, { ids: chunk.join(',') });
        for (const [id, value] of Object.entries(data)) if (value) found.set(Number(id), value);
      } catch (err) {
        failures++;
        firstError ??= err;
      }
    }
  };
  await Promise.all(Array.from({ length: BATCH_CONCURRENCY }, run));
  if (failures > 0 && failures === chunks.length) throw firstError;
  return found;
}

export interface ShowEpisodes {
  episodeCounts: Record<number, number>; // season -> number of episodes, specials left out
  lastAired: Episode | null;
}

export async function fetchShowEpisodes(tvIds: number[]): Promise<Map<number, ShowEpisodes>> {
  const shows = await batch<{ seasons: { season: number; episodes: number }[]; lastAired: Episode | null }>('tv', tvIds);
  return new Map(
    [...shows].map(([id, { seasons, lastAired }]) => [
      id,
      {
        episodeCounts: Object.fromEntries(
          seasons.filter((s) => s.season >= 1 && s.episodes > 0).map((s) => [s.season, s.episodes]),
        ),
        lastAired,
      },
    ]),
  );
}

/** The TMDB collection each movie belongs to. Movies without one are left out. */
export async function fetchCollectionIds(movieIds: number[]): Promise<Map<number, number>> {
  const movies = await batch<{ collectionId: number | null }>('movie', movieIds);
  return new Map([...movies].flatMap(([id, { collectionId }]) => (collectionId === null ? [] : [[id, collectionId]])));
}

export interface Collection {
  name: string;
  movies: MediaItem[]; // released ones, oldest first
}

export async function fetchCollections(ids: number[]): Promise<Map<number, Collection>> {
  const collections = await batch<{ name: string; parts: TmdbResult[] }>('collection', ids);
  const today = new Date().toISOString().slice(0, 10);
  return new Map(
    [...collections].map(([id, { name, parts }]) => [
      id,
      {
        name,
        movies: parts
          .filter((p) => p.release_date && p.release_date <= today) // announced movies can't be watched yet
          .sort((a, b) => a.release_date!.localeCompare(b.release_date!))
          .map((p) => toMediaItem({ ...p, media_type: 'movie' }))
          .filter((m): m is MediaItem => m !== null),
      },
    ]),
  );
}
