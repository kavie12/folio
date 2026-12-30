import { supabase } from '../lib/supabase';
import type { ContinueEntry, MediaItem, MediaType } from '../types/media';

interface Row {
  media_id: number;
  media_type: MediaType;
  title: string;
  poster_path: string | null;
  release_year: number | null;
  season: number | null; // TV only, like episode
  episode: number | null;
  url: string;
  updated_at: string;
}

const COLUMNS = 'media_id, media_type, title, poster_path, release_year, season, episode, url, updated_at';

const fromRow = (r: Row): ContinueEntry => {
  const entry = {
    id: r.media_id,
    title: r.title,
    posterPath: r.poster_path,
    releaseYear: r.release_year,
    url: r.url,
    updatedAt: r.updated_at,
  };
  // The database guarantees a season and an episode on every TV row.
  return r.media_type === 'movie'
    ? { ...entry, mediaType: 'movie' }
    : { ...entry, mediaType: 'tv', season: r.season!, episode: r.episode! };
};

/** One row per title, most recently saved first. The table is small (one row per show or movie being followed). */
export async function fetchContinue(): Promise<ContinueEntry[]> {
  const { data, error } = await supabase
    .from('continue_watching')
    .select(COLUMNS)
    .order('updated_at', { ascending: false })
    .limit(100);
  if (error) throw new Error(error.message);

  return (data as Row[]).map(fromRow);
}

/** Row Level Security scopes this delete to the signed-in user. */
export async function removeContinue(item: MediaItem): Promise<void> {
  const { error } = await supabase
    .from('continue_watching')
    .delete()
    .eq('media_id', item.id)
    .eq('media_type', item.mediaType);
  if (error) throw new Error(error.message);
}
