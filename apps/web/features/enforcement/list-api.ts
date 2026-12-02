'use client';
import { PresetSchema, WebAllowlistEntrySchema } from '@fokuslah/schemas';
import { api } from '@/lib/api-client';
import { result, useCatalogList, useCatalogWrite, wireDates } from '@/lib/catalog-query';

export type SitePresetKind = 'ALLOWLIST_SITES' | 'DISTRACTION_SITES';

export function useSitePresets(kind: SitePresetKind) {
  return useCatalogList('blocking-presets:' + kind, async () => {
    const data = await result(api.GET('/presets', { params: { query: { kind } } }));
    return PresetSchema.extend(wireDates)
      .array()
      .parse(data)
      .filter((preset) => preset.isActive && preset.kind === kind);
  });
}

export function useWebAllowlist() {
  return useCatalogList('web-allowlist', async () =>
    WebAllowlistEntrySchema.extend(wireDates)
      .array()
      .parse(await result(api.GET('/web-allowlist', {}))),
  );
}
export function useAddAllowedDomain() {
  return useCatalogWrite(
    (domain: string) => result(api.POST('/web-allowlist', { body: { domain } })),
    'web-allowlist',
  );
}
export function useDeleteAllowedDomain() {
  return useCatalogWrite(
    (id: string) => result(api.DELETE('/web-allowlist/{id}', { params: { path: { id } } })),
    'web-allowlist',
  );
}
export function useCopyAllowedSites() {
  return useCatalogWrite(
    (presetId: string) => result(api.POST('/web-allowlist/from-preset', { body: { presetId } })),
    'web-allowlist',
  );
}
