'use client';

import { useEffect, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { api } from '@/lib/api-client';

/** Shared cache key so the header avatar updates when Settings changes it. */
export function profileAvatarKey(owner: string) {
  return ['users', 'private-avatar', owner] as const;
}

/**
 * Fetches the private profile avatar once per account and exposes it as an
 * object URL. Both the account settings card and the navigation header use the
 * same query key, so an upload or removal refreshes every avatar at once.
 */
export function useProfileAvatar(owner: string | undefined, present: boolean) {
  const [url, setUrl] = useState<string>();
  const picture = useQuery({
    queryKey: profileAvatarKey(owner ?? 'anonymous'),
    enabled: Boolean(owner) && present,
    gcTime: 0,
    queryFn: async () => {
      const { data, error } = await api.GET('/users/me/avatar', { parseAs: 'blob' });
      if (error || !(data instanceof Blob)) throw error ?? new Error('Missing avatar');
      return data;
    },
  });

  useEffect(() => {
    if (!picture.data || !present) {
      setUrl(undefined);
      return;
    }
    const object = URL.createObjectURL(picture.data);
    setUrl(object);
    return () => URL.revokeObjectURL(object);
  }, [picture.data, present]);

  return { url, isError: picture.isError };
}
