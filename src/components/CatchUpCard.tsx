import { kindLabel, progressLabel, type CatchUpItem } from '../types/media';
import { Poster } from './Poster';

/** Card in Catch up: what to watch next and why. It has no actions. */
export function CatchUpCard({ item, index = 0 }: { item: CatchUpItem; index?: number }) {
  return (
    <li className="group flex animate-fade-up flex-col gap-2" style={{ animationDelay: `${Math.min(index, 14) * 40}ms` }}>
      <Poster item={item}>
        {item.mediaType === 'tv' && (
          <span className="absolute left-2 top-2 animate-pop rounded-full bg-accent px-2.5 py-1 text-xs font-semibold text-on-accent shadow-md">
            {progressLabel(item)}
          </span>
        )}
      </Poster>

      <div className="min-h-[3.25rem]">
        <h3 className="line-clamp-2 text-sm font-semibold leading-snug">{item.title}</h3>
        <p className="mt-0.5 text-xs text-mute">
          {item.releaseYear ?? 'Year unknown'}, {kindLabel(item)}
        </p>
        <p className="line-clamp-2 text-xs text-mute">
          {item.mediaType === 'tv' ? `Season ${item.season}, episode ${item.episode}` : item.collection}
        </p>
      </div>
    </li>
  );
}
