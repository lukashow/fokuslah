import { useQuery } from '@tanstack/react-query';
import type { ApiError } from '@fokuslah/sdk';
import type { MediaAsset } from '@fokuslah/schemas';
import { useAuthStore } from '@/providers/auth-provider';
import { api } from '@/lib/api-client';

export const mediaKeys = {
  all: ['media-assets'] as const,
  list: (kind?: string) => ['media-assets', kind ?? 'all'] as const,
};

function unwrap<T>(data: T | undefined, error: ApiError | undefined): T {
  if (error) throw error;
  if (data === undefined) throw new Error('The media endpoint returned no content.');
  return data;
}

export function useMediaAssetsQuery(kind?: MediaAsset['kind']) {
  const token = useAuthStore(({ session }) => session?.accessToken);
  return useQuery({
    enabled: Boolean(token),
    queryKey: mediaKeys.list(kind),
    queryFn: async () => {
      const { data, error } = await api.GET('/media-assets', {
        params: { query: kind ? { kind } : {} },
      });
      return unwrap(data, error) as unknown as MediaAsset[];
    },
  });
}
