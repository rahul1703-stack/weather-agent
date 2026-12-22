import { useQuery } from '@tanstack/react-query';
import { fetchModelMetadata } from '../lib/api';

const MODEL_META_STALE_MS = 30 * 60 * 1000;

/**
 * Fetch Phase 4 evaluation metrics, feature importances, and model limitations
 * from `/api/intelligence/model`.
 */
export function useModelMetadata(enabled = true) {
  return useQuery({
    queryKey: ['intelligence-model-meta'],
    queryFn: ({ signal }) => fetchModelMetadata(signal),
    staleTime: MODEL_META_STALE_MS,
    gcTime: 60 * 60 * 1000,
    enabled,
    retry: 1,
  });
}
