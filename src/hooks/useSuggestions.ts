import { useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';
import { fetchSuggestions } from '../api/suggestions';
import { useAuth } from '../context/AuthContext';
import { mediaKey } from '../types/media';
import { useContinue } from './useContinue';

/** What to watch next, without the shows and movies that are already in Continue. */
export function useSuggestions() {
  const { user } = useAuth();
  const inContinue = useContinue();
  const suggestions = useQuery({
    queryKey: ['suggestions', user?.id],
    queryFn: fetchSuggestions,
    enabled: !!user,
  });

  const data = useMemo(() => {
    if (!suggestions.data || !inContinue.data) return undefined;
    const keys = new Set(inContinue.data.map(mediaKey));
    return suggestions.data.filter((s) => !keys.has(mediaKey(s)));
  }, [suggestions.data, inContinue.data]);

  return {
    data,
    error: data ? null : (suggestions.error ?? inContinue.error),
    refetch: () => Promise.all([suggestions.refetch(), inContinue.refetch()]),
  };
}
