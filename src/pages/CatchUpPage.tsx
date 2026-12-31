import { useState } from 'react';
import { useCatchUp } from '../hooks/useCatchUp';
import { MEDIA_FILTERS, mediaKey, type HistoryFilter } from '../types/media';
import { GRID_CLASS } from '../components/grid';
import { SegmentedControl } from '../components/SegmentedControl';
import { EmptyState, ErrorState, GridSkeleton } from '../components/States';
import { CatchUpCard } from '../components/CatchUpCard';

const STEP = 20;

export function CatchUpPage() {
  const { data, error, refetch } = useCatchUp();
  const [filter, setFilter] = useState<HistoryFilter>('all');
  const [visible, setVisible] = useState(STEP);
  const items = data?.filter((s) => filter === 'all' || s.mediaType === filter) ?? [];
  const changeFilter = (next: HistoryFilter) => {
    setFilter(next);
    setVisible(STEP);
  };

  return (
    <div>
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-3xl font-bold tracking-tight">Catch up</h1>
          <p className="mt-1 max-w-xl text-sm text-mute">
            Next episodes of your shows, and more from the collections of movies you’ve watched.
          </p>
        </div>
        <SegmentedControl label="Filter Catch up" options={MEDIA_FILTERS} value={filter} onChange={changeFilter} />
      </div>

      <div className="mt-8">
        {error ? (
          <ErrorState message={error.message} onRetry={refetch} />
        ) : !data ? (
          <GridSkeleton count={5} />
        ) : data.length === 0 ? (
          <EmptyState title="Nothing to catch up on yet">
            Set your progress on a show, or watch a movie that belongs to a collection, and what comes next appears here.
          </EmptyState>
        ) : items.length === 0 ? (
          <EmptyState title="Nothing here yet">
            {filter === 'movie'
              ? 'Watch a movie that belongs to a collection, and the rest of it appears here.'
              : 'Set your progress on a show, and its next episode appears here.'}
          </EmptyState>
        ) : (
          <ul className={GRID_CLASS}>
            {items.slice(0, visible).map((item, i) => (
              <CatchUpCard key={mediaKey(item)} item={item} index={i % STEP} />
            ))}
          </ul>
        )}
        {!error && items.length > visible && (
          <div className="mt-10 text-center">
            <button
              type="button"
              onClick={() => setVisible((v) => v + STEP)}
              className="rounded-md border border-line px-4 py-2 text-sm font-medium text-mute hover:bg-mist hover:text-ink"
            >
              Show more
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
