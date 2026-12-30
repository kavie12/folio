import { kindLabel, progressLabel, type Suggestion } from '../types/media';
import { Poster } from './Poster';

/** Card in Suggestions: what to watch next and why. It has no actions. */
export function SuggestionCard({ suggestion, index = 0 }: { suggestion: Suggestion; index?: number }) {
  return (
    <li className="group flex animate-fade-up flex-col gap-2" style={{ animationDelay: `${Math.min(index, 14) * 40}ms` }}>
      <Poster item={suggestion}>
        {suggestion.mediaType === 'tv' && (
          <span className="absolute left-2 top-2 animate-pop rounded-full bg-accent px-2.5 py-1 text-xs font-semibold text-on-accent shadow-md">
            {progressLabel(suggestion)}
          </span>
        )}
      </Poster>

      <div className="min-h-[3.25rem]">
        <h3 className="line-clamp-2 text-sm font-semibold leading-snug">{suggestion.title}</h3>
        <p className="mt-0.5 text-xs text-mute">
          {suggestion.releaseYear ?? 'Year unknown'}, {kindLabel(suggestion)}
        </p>
        <p className="line-clamp-2 text-xs text-mute">
          {suggestion.mediaType === 'tv' ? `Season ${suggestion.season}, episode ${suggestion.episode}` : suggestion.collection}
        </p>
      </div>
    </li>
  );
}
