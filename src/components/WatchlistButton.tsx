import { useToggleWatchlist } from '../hooks/useWatchlist';
import type { MediaItem } from '../types/media';
import { BookmarkIcon } from './icons';

/** Small save button that sits on a poster. Filled and accented when the title is on the Watchlist. */
export function WatchlistButton({ item, saved, disabled }: { item: MediaItem; saved: boolean; disabled?: boolean }) {
  const toggle = useToggleWatchlist();

  return (
    <button
      type="button"
      aria-pressed={saved}
      aria-label={saved ? `Remove ${item.title} from Watchlist` : `Save ${item.title} to Watchlist`}
      title={saved ? 'Saved to Watchlist' : 'Save to Watchlist'}
      disabled={disabled}
      onClick={() => toggle.mutate({ item, saved })}
      className={`grid h-9 w-9 place-items-center rounded-full shadow-md backdrop-blur-sm disabled:opacity-60 sm:h-8 sm:w-8 ${
        saved ? 'bg-accent text-on-accent hover:bg-accent-hover' : 'bg-black/55 text-white hover:bg-black/75'
      }`}
    >
      <BookmarkIcon size={16} filled={saved} />
    </button>
  );
}
