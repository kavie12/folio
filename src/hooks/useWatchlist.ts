import { useMemo } from 'react';
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  addToWatchlist, fetchWatchlistKeys, fetchWatchlistPage, removeFromWatchlist, type WatchlistPage,
} from '../api/watchlist';
import { useToast } from '../components/Toast';
import { useAuth } from '../context/AuthContext';
import { mediaKey, type HistoryFilter, type MediaItem } from '../types/media';

/** One server-paginated page of the watchlist. */
export function useWatchlistPage(filter: HistoryFilter, page: number) {
  const { user } = useAuth();
  return useQuery({
    queryKey: ['watchlist', user?.id, filter, page],
    queryFn: () => fetchWatchlistPage(filter, page),
    enabled: !!user,
    placeholderData: keepPreviousData,
  });
}

/** Which of the titles on screen are saved, without loading the whole watchlist. */
export function useWatchlistKeys(items: MediaItem[]) {
  const { user } = useAuth();
  const ids = items.map(mediaKey).sort().join(',');
  const query = useQuery({
    queryKey: ['watchlist-keys', user?.id, ids],
    queryFn: () => fetchWatchlistKeys(items),
    enabled: !!user && items.length > 0,
    placeholderData: keepPreviousData,
  });
  const keys = useMemo(() => new Set(query.data ?? []), [query.data]);
  return { keys, ready: !query.isPending && !query.isPlaceholderData };
}

/** Save to / remove from the watchlist, instantly, rolling back if it fails. */
export function useToggleWatchlist() {
  const { user } = useAuth();
  const qc = useQueryClient();
  const toast = useToast();
  const listKey = ['watchlist', user?.id];
  const keysKey = ['watchlist-keys', user?.id];

  return useMutation({
    mutationFn: async ({ item, saved }: { item: MediaItem; saved: boolean }) => {
      if (!user) throw new Error('Not signed in');
      return saved ? removeFromWatchlist(item) : addToWatchlist(user.id, item);
    },
    onMutate: async ({ item, saved }) => {
      await Promise.all([qc.cancelQueries({ queryKey: listKey }), qc.cancelQueries({ queryKey: keysKey })]);
      const listSnapshot = qc.getQueriesData<WatchlistPage>({ queryKey: listKey });
      const keysSnapshot = qc.getQueriesData<string[]>({ queryKey: keysKey });
      const key = mediaKey(item);

      qc.setQueriesData<string[]>({ queryKey: keysKey }, (old = []) =>
        saved ? old.filter((k) => k !== key) : old.includes(key) ? old : [...old, key],
      );
      if (saved) {
        // Removing: drop it from any cached watchlist page straight away.
        qc.setQueriesData<WatchlistPage>({ queryKey: listKey }, (old) =>
          old && {
            entries: old.entries.filter((e) => mediaKey(e) !== key),
            total: Math.max(0, old.total - (old.entries.some((e) => mediaKey(e) === key) ? 1 : 0)),
          },
        );
      }
      return { listSnapshot, keysSnapshot };
    },
    onSuccess: (_data, { saved }) => toast.show(saved ? 'Removed from Watchlist' : 'Saved to Watchlist'),
    onError: (_err, _vars, ctx) => {
      ctx?.listSnapshot.forEach(([k, data]) => qc.setQueryData(k, data));
      ctx?.keysSnapshot.forEach(([k, data]) => qc.setQueryData(k, data));
      toast.show('Couldn’t update your Watchlist. Try again.', 'error');
    },
    onSettled: () => {
      qc.invalidateQueries({ queryKey: listKey });
      qc.invalidateQueries({ queryKey: keysKey });
    },
  });
}
