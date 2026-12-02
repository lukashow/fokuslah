'use client';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useAuthStore } from '@/providers/auth-provider';
import { IsoDateTimeSchema } from '@fokuslah/schemas';

// The API has already encoded its Date codecs. Validate the ISO wire side in the browser.
export const wireDates = { createdAt: IsoDateTimeSchema.out, updatedAt: IsoDateTimeSchema.out };

export function useCatalogOwner() {
  return useAuthStore((s) => s.session?.userId);
}
export function useCatalogList<T>(name: string, read: () => Promise<T>) {
  const owner = useCatalogOwner();
  return useQuery({ queryKey: ['catalog', owner, name], enabled: Boolean(owner), queryFn: read });
}
export function useCatalogWrite<TInput, T>(write: (input: TInput) => Promise<T>, list?: string) {
  const owner = useCatalogOwner();
  const queries = useQueryClient();
  return useMutation({
    mutationFn: write,
    // A personal-list edit never changes source presets or the owner's other lists.
    // Keep the broad default for existing writers that really do touch multiple catalogs.
    onSuccess: () =>
      queries.invalidateQueries(
        list
          ? { queryKey: ['catalog', owner, list], exact: true }
          : { queryKey: ['catalog', owner] },
      ),
  });
}
export async function result<T>(call: Promise<{ data?: T; error?: unknown }>) {
  const response = await call;
  if (response.error) throw response.error;
  return response.data;
}
