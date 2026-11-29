import { useWatchedKeys } from '../hooks/useHistory';
import { useWatchlistKeys } from '../hooks/useWatchlist';
import { mediaKey, type MediaItem } from '../types/media';
import { GRID_CLASS } from './grid';
import { MediaCard } from './MediaCard';

export function MediaGrid({ items }: { items: MediaItem[] }) {
  const { keys, ready } = useWatchedKeys(items);
  const { keys: savedKeys, ready: savedReady } = useWatchlistKeys(items);

  return (
    <ul className={GRID_CLASS}>
      {items.map((item, i) => (
        <MediaCard
          key={mediaKey(item)}
          item={item}
          index={i}
          watched={keys.has(mediaKey(item))}
          saved={savedKeys.has(mediaKey(item))}
          disabled={!ready}
          watchlistDisabled={!savedReady}
        />
      ))}
    </ul>
  );
}
