import type { Episode, TvProgress } from '../types/media';

/**
 * The episode after `progress`, or null when there is none to watch: the show is over, or the next one has not aired.
 * A progress without an episode means that season is finished. Same rule as nextEpisodeAfter in Folio Tracker.
 */
export function nextEpisode(
  progress: TvProgress,
  episodeCounts: Record<number, number>,
  lastAired: Episode | null,
): Episode | null {
  const { season, episode } = progress;
  const count = episodeCounts[season];

  let next: Episode | null = null;
  if (episode !== null && count !== undefined && episode < count) {
    next = { season, episode: episode + 1 };
  } else if ((episode === null || count !== undefined) && episodeCounts[season + 1] !== undefined) {
    next = { season: season + 1, episode: 1 };
  }
  if (!next) return null;

  const aired =
    !lastAired || next.season < lastAired.season || (next.season === lastAired.season && next.episode <= lastAired.episode);
  return aired ? next : null;
}
