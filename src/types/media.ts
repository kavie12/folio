export type MediaType = 'movie' | 'tv';
export type HistoryFilter = 'all' | MediaType;

/** Options for the type filter, the same on every list. */
export const MEDIA_FILTERS: { id: HistoryFilter; label: string }[] = [
  { id: 'all', label: 'All' },
  { id: 'movie', label: 'Movies' },
  { id: 'tv', label: 'TV shows' },
];

export interface MediaItem {
  id: number; // TMDB id
  mediaType: MediaType;
  title: string;
  posterPath: string | null;
  releaseYear: number | null;
}

/** Latest watched point in a TV show. */
export interface TvProgress {
  season: number;
  episode: number | null; // optional
}

export interface WatchEntry extends MediaItem {
  watchedAt: string; // ISO timestamp
  progress: TvProgress | null; // TV shows only
}

/** One episode of a TV show. */
export interface Episode {
  season: number;
  episode: number;
}

/** The next episode to watch for a show, or a movie that was started, with the link to open it. */
export type ContinueEntry = MediaItem & {
  url: string;
  updatedAt: string; // ISO timestamp
} & (({ mediaType: 'tv' } & Episode) | { mediaType: 'movie' });

/** Something to watch next, worked out from the history: a show's next episode, or a movie from a collection. */
export type CatchUpItem = MediaItem & (({ mediaType: 'tv' } & Episode) | { mediaType: 'movie'; collection: string });

/** A title saved to watch later. */
export interface WatchlistEntry extends MediaItem {
  addedAt: string; // ISO timestamp
}

export const mediaKey = (m: Pick<MediaItem, 'id' | 'mediaType'>) => `${m.mediaType}:${m.id}`;

export const kindLabel = (m: Pick<MediaItem, 'mediaType'>) => (m.mediaType === 'movie' ? 'Movie' : 'TV show');

/** Short form, e.g. "S3E3", or "S3" when no episode is set. */
export const progressLabel = (p: TvProgress) => `S${p.season}${p.episode !== null ? `E${p.episode}` : ''}`;
