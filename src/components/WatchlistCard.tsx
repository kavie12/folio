import { useState } from 'react';
import { useToggleWatched } from '../hooks/useHistory';
import { useToggleWatchlist } from '../hooks/useWatchlist';
import { timeAgo } from '../lib/time';
import { kindLabel, type WatchlistEntry } from '../types/media';
import { CardMenu } from './CardMenu';
import { ConfirmDialog } from './ConfirmDialog';
import { Poster } from './Poster';

/** Card on the Watchlist page: mark it watched, or remove it from the list. */
export function WatchlistCard({ entry, index = 0 }: { entry: WatchlistEntry; index?: number }) {
  const [confirming, setConfirming] = useState(false);
  const watched = useToggleWatched();
  const watchlist = useToggleWatchlist();

  return (
    <li
      className="group relative flex animate-fade-up flex-col gap-2 hover:z-20 has-[[aria-expanded=true]]:z-20"
      style={{ animationDelay: `${Math.min(index, 14) * 40}ms` }}
    >
      <Poster item={entry}>
        <div className="absolute right-2 top-2">
          <CardMenu
            label={`Options for ${entry.title}`}
            items={[{ label: 'Remove from Watchlist', danger: true, onSelect: () => setConfirming(true) }]}
          />
        </div>
      </Poster>

      <div className="min-h-[3.25rem]">
        <h3 className="line-clamp-2 text-sm font-semibold leading-snug">{entry.title}</h3>
        <p className="mt-0.5 text-xs text-mute">
          {entry.releaseYear ?? 'Year unknown'}, {kindLabel(entry)}
        </p>
        <p className="text-xs text-mute">Saved {timeAgo(entry.addedAt)}</p>
      </div>

      <button
        type="button"
        onClick={() => watched.mutate({ item: entry, watched: false })}
        className="w-full rounded-md bg-accent px-3 py-2 text-sm font-medium text-on-accent hover:bg-accent-hover"
      >
        Mark as watched
      </button>

      {confirming && (
        <ConfirmDialog
          title={`Remove “${entry.title}” from your Watchlist?`}
          body="You can save it again from Search."
          confirmLabel="Remove"
          onCancel={() => setConfirming(false)}
          onConfirm={() => {
            setConfirming(false);
            watchlist.mutate({ item: entry, saved: true });
          }}
        />
      )}
    </li>
  );
}
