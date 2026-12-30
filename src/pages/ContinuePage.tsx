import { useState } from 'react';
import { ContinueCard } from '../components/ContinueCard';
import { GRID_CLASS } from '../components/grid';
import { SegmentedControl } from '../components/SegmentedControl';
import { EmptyState, ErrorState, GridSkeleton } from '../components/States';
import { SuggestionsSection } from '../components/SuggestionsSection';
import { useContinue } from '../hooks/useContinue';
import { MEDIA_FILTERS, mediaKey, type HistoryFilter } from '../types/media';

export function ContinuePage() {
  const { data, isPending, isError, error, refetch } = useContinue();
  const [filter, setFilter] = useState<HistoryFilter>('all');
  const entries = data?.filter((e) => filter === 'all' || e.mediaType === filter) ?? [];

  return (
    <div>
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-3xl font-bold tracking-tight">Continue</h1>
          <p className="mt-1 max-w-xl text-sm text-mute">
            The next episode of each show you’re following and the movies you’ve started, saved automatically by the Folio Tracker extension.
          </p>
        </div>
        <SegmentedControl label="Filter Continue" options={MEDIA_FILTERS} value={filter} onChange={setFilter} />
      </div>

      <div className="mt-8">
        {isPending ? (
          <GridSkeleton count={5} />
        ) : isError ? (
          <ErrorState message={error.message} onRetry={() => refetch()} />
        ) : data.length === 0 ? (
          <EmptyState title="Nothing to continue yet">
            Finish an episode or start a movie on a supported site. What to watch next shows up here with a link back to it.
          </EmptyState>
        ) : entries.length === 0 ? (
          <EmptyState title="Nothing here yet">
            {filter === 'movie' ? 'Movies you start watching will appear here.' : 'The next episodes of your shows will appear here.'}
          </EmptyState>
        ) : (
          <ul className={GRID_CLASS}>
            {entries.map((entry, i) => (
              <ContinueCard key={mediaKey(entry)} entry={entry} index={i} />
            ))}
          </ul>
        )}
      </div>

      <SuggestionsSection />
    </div>
  );
}
