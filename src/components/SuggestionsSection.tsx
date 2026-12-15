import { useState } from 'react';
import { useSuggestions } from '../hooks/useSuggestions';
import type { ContinueEntry, Suggestion } from '../types/media';
import { GRID_CLASS } from './grid';
import { ChevronDownIcon } from './icons';
import { ErrorState, GridSkeleton } from './States';
import { SuggestionCard } from './SuggestionCard';

function SuggestionGroup({ title, items, offset = 0 }: { title: string; items: Suggestion[]; offset?: number }) {
  if (items.length === 0) return null;
  return (
    <div>
      <h3 className="font-display text-lg font-semibold tracking-tight">{title}</h3>
      <ul className={`${GRID_CLASS} mt-4`}>
        {items.map((suggestion, i) => (
          <SuggestionCard key={`${suggestion.mediaType}:${suggestion.id}`} suggestion={suggestion} index={offset + i} />
        ))}
      </ul>
    </div>
  );
}

/**
 * Collapsible Suggestions section below Continue: next episodes of tracked shows
 * that are not in Continue yet, and movies from the collections of tracked movies.
 * Suggestions are only looked up when the section is opened.
 */
export function SuggestionsSection({ continueEntries }: { continueEntries: ContinueEntry[] }) {
  const [open, setOpen] = useState(true);
  const { data, isPending, isError, error, refetch } = useSuggestions(continueEntries, open);
  const total = (data?.tv.length ?? 0) + (data?.movies.length ?? 0);

  return (
    <section className="mt-14" aria-labelledby="suggestions-heading">
      <div className="border-t border-line pt-6">
        <h2 id="suggestions-heading" className="font-display text-2xl font-bold tracking-tight">
          <button
            type="button"
            aria-expanded={open}
            aria-controls="suggestions-panel"
            onClick={() => setOpen((v) => !v)}
            className="flex w-full items-center justify-between gap-4 text-left"
          >
            <span>Suggestions</span>
            <span className="flex items-center gap-2 text-mute">
              {open && data && total > 0 && (
                <span className="text-sm font-normal">{total} {total === 1 ? 'title' : 'titles'}</span>
              )}
              <ChevronDownIcon className={`transition-transform duration-300 ${open ? 'rotate-180' : ''}`} />
            </span>
          </button>
        </h2>
        <p className="mt-1 max-w-xl text-sm text-mute">
          Next episodes from shows you track, and movies from the collections of films you’ve watched.
        </p>
      </div>

      {open && (
        <div id="suggestions-panel" className="mt-8">
          {isPending ? (
            <GridSkeleton count={5} />
          ) : isError ? (
            <ErrorState message={error.message} onRetry={() => refetch()} />
          ) : total === 0 ? (
            <p className="max-w-xl animate-fade-up text-sm text-mute">
              Nothing to suggest yet. Track a show’s progress in History, or watch a movie that belongs to a
              collection, and the next episode or the rest of that collection shows up here.
            </p>
          ) : (
            <div className="animate-fade-up space-y-10">
              <SuggestionGroup title="Next episodes" items={data.tv} />
              <SuggestionGroup title="More from your collections" items={data.movies} offset={data.tv.length} />
            </div>
          )}
        </div>
      )}
    </section>
  );
}
