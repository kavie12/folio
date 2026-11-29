import { supabase } from '../lib/supabase';
import { mediaKey, type HistoryFilter, type MediaItem, type MediaType, type WatchlistEntry } from '../types/media';

export const WATCHLIST_PAGE_SIZE = 20;

interface Row {
  media_id: number;
  media_type: MediaType;
  title: string;
  poster_path: string | null;
  release_year: number | null;
  added_at: string;
}

const COLUMNS = 'media_id, media_type, title, poster_path, release_year, added_at';

const fromRow = (r: Row): WatchlistEntry => ({
  id: r.media_id,
  mediaType: r.media_type,
  title: r.title,
  posterPath: r.poster_path,
  releaseYear: r.release_year,
  addedAt: r.added_at,
});

export interface WatchlistPage {
  entries: WatchlistEntry[];
  total: number;
}

/** One page of the watchlist, most recently saved first, filtered by type on the server. */
export async function fetchWatchlistPage(filter: HistoryFilter, page: number): Promise<WatchlistPage> {
  const from = (page - 1) * WATCHLIST_PAGE_SIZE;

  let query = supabase
    .from('watchlist')
    .select(COLUMNS, { count: 'exact' })
    .order('added_at', { ascending: false })
    .order('id', { ascending: false }) // stable order when timestamps tie
    .range(from, from + WATCHLIST_PAGE_SIZE - 1);
  if (filter !== 'all') query = query.eq('media_type', filter);

  const { data, error, count } = await query;

  if (error) {
    // Page is past the end (the last item on it was just removed): report the total so the UI can step back.
    if (error.code === 'PGRST103') {
      let head = supabase.from('watchlist').select('id', { count: 'exact', head: true });
      if (filter !== 'all') head = head.eq('media_type', filter);
      const { count: total } = await head;
      return { entries: [], total: total ?? 0 };
    }
    throw new Error(error.message);
  }
  return { entries: (data as Row[]).map(fromRow), total: count ?? 0 };
}

/** Which of the given titles are on the watchlist, as `type:id` keys. */
export async function fetchWatchlistKeys(items: MediaItem[]): Promise<string[]> {
  if (items.length === 0) return [];
  const { data, error } = await supabase
    .from('watchlist')
    .select('media_id, media_type')
    .in('media_id', items.map((i) => i.id));
  if (error) throw new Error(error.message);
  return (data as Pick<Row, 'media_id' | 'media_type'>[]).map((r) =>
    mediaKey({ id: r.media_id, mediaType: r.media_type }),
  );
}

export async function addToWatchlist(userId: string, item: MediaItem): Promise<void> {
  const { error } = await supabase.from('watchlist').upsert(
    {
      user_id: userId,
      media_id: item.id,
      media_type: item.mediaType,
      title: item.title,
      poster_path: item.posterPath,
      release_year: item.releaseYear,
    },
    { onConflict: 'user_id,media_id,media_type', ignoreDuplicates: true },
  );
  if (error) throw new Error(error.message);
}

/** Row Level Security scopes this delete to the signed-in user. */
export async function removeFromWatchlist(item: MediaItem): Promise<void> {
  const { error } = await supabase
    .from('watchlist')
    .delete()
    .eq('media_id', item.id)
    .eq('media_type', item.mediaType);
  if (error) throw new Error(error.message);
}
