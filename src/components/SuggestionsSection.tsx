import { useState } from 'react';
import { useSuggestions } from '../hooks/useSuggestions';
import { MEDIA_FILTERS, mediaKey, type HistoryFilter } from '../types/media';
import { GRID_CLASS } from './grid';
import { ChevronDownIcon } from './icons';
import { SegmentedControl } from './SegmentedControl';
import { EmptyState, ErrorState, GridSkeleton } from './States';
import { SuggestionCard } from './SuggestionCard';

const STEP = 20;

function SuggestionList() {
  const { data, error, refetch } = useSuggestions();
  const [filter, setFilter] = useState<HistoryFilter>('all');
  const [visible, setVisible] = useState(STEP);

  if (error) return <ErrorState message={error.message} onRetry={refetch} />;
  if (!data) return <GridSkeleton count={5} />;
  if (data.length === 0) {
    return (
      <EmptyState title="Nothing to suggest yet">
        Set your progress on a show, or watch a movie that belongs to a collection, and what comes next appears here.
      </EmptyState>
    );
  }

  const items = data.filter((s) => filter === 'all' || s.mediaType === filter);
  const changeFilter = (next: HistoryFilter) => {
    setFilter(next);
    setVisible(STEP);
  };

  return (
    <>
      <div className="mb-6">
        <SegmentedControl label="Filter suggestions" options={MEDIA_FILTERS} value={filter} onChange={changeFilter} />
      </div>
      {items.length === 0 ? (
        <EmptyState title="Nothing here yet">
          {filter === 'movie'
            ? 'Watch a movie that belongs to a collection, and the rest of it appears here.'
            : 'Set your progress on a show, and its next episode appears here.'}
        </EmptyState>
      ) : (
        <ul className={GRID_CLASS}>
          {items.slice(0, visible).map((suggestion, i) => (
            <SuggestionCard key={mediaKey(suggestion)} suggestion={suggestion} index={i % STEP} />
          ))}
        </ul>
      )}
      {items.length > visible && (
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
    </>
  );
}

/** Collapsible list of what to watch next. Nothing is looked up until it is opened. */
export function SuggestionsSection() {
  const [open, setOpen] = useState(false);

  return (
    <section className="mt-14 border-t border-line pt-4">
      <h2>
        <button
          type="button"
          aria-expanded={open}
          aria-controls="suggestions"
          onClick={() => setOpen((o) => !o)}
          className="flex w-full items-center justify-between gap-4 rounded-md py-2 text-left"
        >
          <span>
            <span className="block font-display text-lg font-semibold">Suggestions</span>
            <span className="block text-sm text-mute">Next episodes of your shows, and more from the collections of movies you’ve watched.</span>
          </span>
          <ChevronDownIcon className={`shrink-0 text-mute transition-transform duration-300 ${open ? 'rotate-180' : ''}`} />
        </button>
      </h2>

      <div id="suggestions" hidden={!open} className="mt-6">
        {open && <SuggestionList />}
      </div>
    </section>
  );
}
