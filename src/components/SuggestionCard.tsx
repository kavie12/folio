import { kindLabel, type Suggestion } from '../types/media';
import { Poster } from './Poster';

/** Card in the Suggestions section: poster and the reason it is suggested, nothing else — no watch or remove controls. */
export function SuggestionCard({ suggestion, index = 0 }: { suggestion: Suggestion; index?: number }) {
  const isTv = suggestion.mediaType === 'tv';

  return (
    <li
      className="group flex animate-fade-up flex-col gap-2"
      style={{ animationDelay: `${Math.min(index, 14) * 40}ms` }}
    >
      <Poster item={suggestion}>
        {isTv && (
          <span className="absolute left-2 top-2 animate-pop rounded-full bg-accent px-2.5 py-1 text-xs font-semibold text-on-accent shadow-md">
            S{suggestion.season}E{suggestion.episode}
          </span>
        )}
      </Poster>

      <div className="min-h-[3.25rem]">
        <h3 className="line-clamp-2 text-sm font-semibold leading-snug">{suggestion.title}</h3>
        {isTv ? (
          <>
            <p className="mt-0.5 text-xs text-mute">Season {suggestion.season}, episode {suggestion.episode}</p>
            <p className="text-xs text-mute">
              {suggestion.releaseYear ?? 'Year unknown'}, {kindLabel(suggestion)}
            </p>
          </>
        ) : (
          <>
            <p className="mt-0.5 text-xs text-mute">
              {suggestion.releaseYear ?? 'Year unknown'}, {kindLabel(suggestion)}
            </p>
            <p className="line-clamp-1 text-xs text-mute">From the “{suggestion.collectionName}” collection</p>
          </>
        )}
      </div>
    </li>
  );
}
