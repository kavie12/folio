import { useQuery } from '@tanstack/react-query';
import { fetchAllHistory } from '../api/history';
import { fetchSuggestions } from '../api/suggestions';
import { useAuth } from '../context/AuthContext';
import { mediaKey, type ContinueEntry } from '../types/media';

/**
 * Derived suggestions for the Continue page (see api/suggestions).
 * Recomputed when the history or the Continue list changes: the Continue
 * signature is part of the key, and history changes invalidate the query.
 */
export function useSuggestions(continueEntries: ContinueEntry[], enabled: boolean) {
  const { user } = useAuth();
  const continueSignature = continueEntries.map((e) => `${mediaKey(e)}:${e.season ?? ''}x${e.episode ?? ''}`).join(',');

  return useQuery({
    queryKey: ['suggestions', user?.id, continueSignature],
    queryFn: async () => fetchSuggestions(await fetchAllHistory(), continueEntries),
    enabled: enabled && !!user,
    staleTime: 5 * 60_000,
  });
}
