import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { WATCHLIST_PAGE_SIZE } from '../api/watchlist';
import { GRID_CLASS } from '../components/grid';
import { Pagination } from '../components/Pagination';
import { SegmentedControl } from '../components/SegmentedControl';
import { EmptyState, ErrorState, GridSkeleton } from '../components/States';
import { WatchlistCard } from '../components/WatchlistCard';
import { useWatchlistPage } from '../hooks/useWatchlist';
import type { HistoryFilter } from '../types/media';

const FILTERS: { id: HistoryFilter; label: string }[] = [
  { id: 'all', label: 'All' },
  { id: 'movie', label: 'Movies' },
  { id: 'tv', label: 'TV shows' },
];

export function WatchlistPage() {
  const [filter, setFilter] = useState<HistoryFilter>('all');
  const [page, setPage] = useState(1);
  const { data, isPending, isError, error, refetch, isPlaceholderData } = useWatchlistPage(filter, page);

  const total = data?.total ?? 0;
  const totalPages = Math.max(1, Math.ceil(total / WATCHLIST_PAGE_SIZE));

  // If removals leave the current page past the end, step back to the last page.
  useEffect(() => {
    if (data && !isPlaceholderData && page > totalPages) setPage(totalPages);
  }, [data, isPlaceholderData, page, totalPages]);

  const changeFilter = (next: HistoryFilter) => {
    setFilter(next);
    setPage(1);
  };

  return (
    <div>
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-3xl font-bold tracking-tight">Watchlist</h1>
          <p className="mt-1 text-sm text-mute">
            {data && total > 0
              ? `${total} ${total === 1 ? 'title' : 'titles'} saved for later`
              : 'Movies and shows you want to watch.'}
          </p>
        </div>
        <SegmentedControl label="Filter watchlist" options={FILTERS} value={filter} onChange={changeFilter} />
      </div>

      <div className="mt-8">
        {isPending ? (
          <GridSkeleton />
        ) : isError ? (
          <ErrorState message={error.message} onRetry={() => refetch()} />
        ) : total === 0 ? (
          <EmptyState title={filter === 'all' ? 'Your Watchlist is empty' : 'Nothing here yet'}>
            {filter === 'all' ? (
              <>Tap the bookmark on a title in <Link to="/" className="text-accent underline underline-offset-4">Search</Link> to save it for later.</>
            ) : (
              'Titles you save in this category will appear here.'
            )}
          </EmptyState>
        ) : (
          <div aria-busy={isPlaceholderData} className={`transition-opacity duration-200 ${isPlaceholderData ? 'opacity-50' : ''}`}>
            <ul className={GRID_CLASS}>
              {data.entries.map((entry, i) => (
                <WatchlistCard key={`${entry.mediaType}:${entry.id}`} entry={entry} index={i} />
              ))}
            </ul>
            <Pagination page={page} totalPages={totalPages} onChange={setPage} />
          </div>
        )}
      </div>
    </div>
  );
}
