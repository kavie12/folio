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

export interface ShowEpisodes {
  episodeCounts: Record<number, number>; // season -> number of episodes, specials left out
  lastAired: Episode | null;
}

export async function fetchShowEpisodes(tvId: number): Promise<ShowEpisodes> {
  const data = await request<{
    seasons?: { season_number: number; episode_count: number }[];
    last_episode_to_air?: { season_number: number; episode_number: number } | null;
  }>(`/details/tv/${tvId}`);
  const last = data.last_episode_to_air;
  return {
    episodeCounts: Object.fromEntries(
      (data.seasons ?? [])
        .filter((s) => s.season_number >= 1 && s.episode_count > 0)
        .map((s) => [s.season_number, s.episode_count]),
    ),
    lastAired: last ? { season: last.season_number, episode: last.episode_number } : null,
  };
}

/** The TMDB collection a movie belongs to, if any. */
export async function fetchCollectionId(movieId: number): Promise<number | null> {
  const data = await request<{ belongs_to_collection?: { id: number } | null }>(`/details/movie/${movieId}`);
  return data.belongs_to_collection?.id ?? null;
}

/** A collection's released movies, oldest first. */
export async function fetchCollection(id: number): Promise<{ name: string; movies: MediaItem[] }> {
  const data = await request<{ name: string; parts?: TmdbResult[] }>(`/collection/${id}`);
  const today = new Date().toISOString().slice(0, 10);
  return {
    name: data.name,
    movies: (data.parts ?? [])
      .filter((p) => p.release_date && p.release_date <= today) // announced movies can't be watched yet
      .sort((a, b) => a.release_date!.localeCompare(b.release_date!))
      .map((p) => toMediaItem({ ...p, media_type: 'movie' }))
      .filter((m): m is MediaItem => m !== null),
  };
}
