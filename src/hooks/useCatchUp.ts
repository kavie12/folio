import { useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';
import { fetchCatchUp } from '../api/catchUp';
import { useAuth } from '../context/AuthContext';
import { mediaKey } from '../types/media';
import { useContinue } from './useContinue';

/** What to watch next, without the shows and movies that are already in Up next. */
export function useCatchUp() {
  const { user } = useAuth();
  const inContinue = useContinue();
  const catchUp = useQuery({
    queryKey: ['catch-up', user?.id],
    queryFn: fetchCatchUp,
    enabled: !!user,
  });

  const data = useMemo(() => {
    if (!catchUp.data || !inContinue.data) return undefined;
    const keys = new Set(inContinue.data.map(mediaKey));
    return catchUp.data.filter((s) => !keys.has(mediaKey(s)));
  }, [catchUp.data, inContinue.data]);

  return {
    data,
    error: data ? null : (catchUp.error ?? inContinue.error),
    refetch: () => Promise.all([catchUp.refetch(), inContinue.refetch()]),
  };
}
