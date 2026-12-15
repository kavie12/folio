import type { MediaItem } from '../types/media';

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

async function get(path: string, params: Record<string, string | number>): Promise<MediaPage> {
  const url = new URL(PROXY + path);
  Object.entries(params).forEach(([k, v]) => url.searchParams.set(k, String(v)));

  let res: Response;
  try {
    res = await fetch(url);
  } catch {
    throw new Error('Could not reach the search service. Check your connection and try again.');
  }
  if (!res.ok) throw new Error('Search is unavailable right now. Try again in a moment.');

  const data: TmdbPage = await res.json();
  return {
    items: data.results.map(toMediaItem).filter((m): m is MediaItem => m !== null),
    page: data.page ?? 1,
    totalPages: Math.min(data.total_pages ?? 1, MAX_PAGES),
  };
}

export const searchMedia = (query: string, page: number) => get('/search', { query, page });

/** Fetches JSON from the proxy for the detail endpoints below. Returns null when TMDB has no such title/season. */
async function getJson(path: string): Promise<unknown> {
  let res: Response;
  try {
    res = await fetch(PROXY + path);
  } catch {
    throw new Error('Could not reach the suggestions service. Check your connection and try again.');
  }
  if (res.status === 404) return null;
  if (!res.ok) throw new Error('Suggestions are unavailable right now. Try again in a moment.');
  return res.json();
}

/** True for a YYYY-MM-DD date in the future — announced but not yet released titles/episodes are not suggestions. */
const isFutureDate = (d: unknown): boolean =>
  typeof d === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(d) && d > new Date().toISOString().slice(0, 10);

/** The TMDB collection a movie belongs to (its `belongs_to_collection`), if any. */
export async function fetchMovieCollectionId(movieId: number): Promise<number | null> {
  const data = (await getJson(`/details/movie/${movieId}`)) as {
    belongs_to_collection?: { id?: unknown } | null;
  } | null;
  const id = data?.belongs_to_collection?.id;
  return typeof id === 'number' && Number.isFinite(id) ? id : null;
}

export interface TmdbCollection {
  name: string;
  parts: MediaItem[];
}

/** A collection's movies, in TMDB's order. */
export async function fetchCollection(collectionId: number): Promise<TmdbCollection | null> {
  const data = (await getJson(`/collection/${collectionId}`)) as {
    name?: unknown;
    parts?: TmdbResult[];
  } | null;
  if (!data) return null;
  return {
    name: typeof data.name === 'string' && data.name ? data.name : 'Collection',
    // Collection parts are movies by definition, even where TMDB omits media_type.
    // Parts with a future release date are announced, not yet watchable.
    parts: (data.parts ?? [])
      .filter((p) => !isFutureDate(p.release_date))
      .map((p) => toMediaItem({ ...p, media_type: 'movie' }))
      .filter((m): m is MediaItem => m !== null && m.mediaType === 'movie'),
  };
}

/** Episode numbers of one TV season that have aired, ascending. Empty when the season does not exist. */
export async function fetchSeasonEpisodes(tvId: number, season: number): Promise<number[]> {
  const data = (await getJson(`/season/${tvId}/${season}`)) as {
    episodes?: { episode_number?: unknown; air_date?: unknown }[];
  } | null;
  const numbers = (data?.episodes ?? [])
    .filter((e) => !isFutureDate(e.air_date))
    .map((e) => e.episode_number)
    .filter((n): n is number => typeof n === 'number' && Number.isInteger(n) && n >= 1);
  return [...new Set(numbers)].sort((a, b) => a - b);
}
