import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { ApiError } from '@fokuslah/sdk';
import type { HydrationSummary } from '@fokuslah/schemas';
import { useAuthStore } from '@/providers/auth-provider';
import { api } from '@/lib/api-client';
import { hydrationKeys } from './keys';

function unwrap<T>(data: T | undefined, error: ApiError | undefined): T {
  if (error) throw error;
  if (data === undefined) throw new Error('The hydration endpoint returned no content.');
  return data;
}

export function useHydrationSummaryQuery(date?: string) {
  const token = useAuthStore(({ session }) => session?.accessToken);
  return useQuery({
    enabled: Boolean(token),
    queryKey: hydrationKeys.summary(date ?? 'today'),
    queryFn: async () => {
      const { data, error } = await api.GET('/hydration-logs/summary', {
        params: { query: date ? { date } : {} },
      });
      return unwrap(data, error) as unknown as HydrationSummary;
    },
  });
}

export function useCreateHydrationLogMutation() {
  const queries = useQueryClient();
  return useMutation({
    mutationFn: async (amountMl?: number) => {
      const { data, error } = await api.POST('/hydration-logs', {
        body: amountMl === undefined ? {} : { amountMl },
      });
      return unwrap(data, error);
    },
    onSuccess: () => {
      void queries.invalidateQueries({ queryKey: hydrationKeys.all });
    },
  });
}
