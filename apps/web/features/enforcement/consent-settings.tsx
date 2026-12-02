'use client';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useTranslations } from 'next-intl';
import { Failure, Loading } from '@/components/catalog/presentation';
import { PillButton, Surface } from '@/components/design';
import {
  screenPrefsKey,
  useScreenPreferences,
} from '@/features/screen-monitoring/api/screen-checks';
import { EnrichmentSettings } from '@/features/screen-monitoring/components/enrichment-settings';
import { api } from '@/lib/api-client';
import { useAuthStore } from '@/providers/auth-provider';
import { getAuthStore } from '@/stores/auth';

/** Browser grant dialogs only belong to extension Options, never this account preference. */
export function BlockingPrivacySettings() {
  const t = useTranslations('blocking.privacy');
  const prefs = useScreenPreferences();
  const owner = useAuthStore((s) => s.session?.userId);
  const queries = useQueryClient();
  const save = useMutation({
    networkMode: 'always',
    retry: false,
    mutationFn: async (enabled: boolean) => {
      if (!navigator.onLine) throw new Error('Offline');
      const auth = getAuthStore();
      if (!owner || owner !== auth.getState().session?.userId) throw new Error('Session changed');
      const controller = new AbortController();
      const unsubscribe = auth.subscribe((current) => {
        if (current.session?.userId !== owner) controller.abort();
      });
      try {
        const { data, error } = await api.PATCH('/users/me/preferences', {
          body: { browserNudgesEnabled: enabled },
          signal: controller.signal,
        });
        if (controller.signal.aborted || error || !data)
          throw error ?? new Error('Update cancelled');
        return data.browserNudgesEnabled;
      } finally {
        unsubscribe();
      }
    },
    // Refetch the two independent values. Do not republish an old enrichment
    // grant from a delayed preference PATCH or pollute another owner's query.
    onSuccess: async () => {
      if (owner && owner === getAuthStore().getState().session?.userId)
        await queries.invalidateQueries({ queryKey: screenPrefsKey(owner) });
    },
  });
  if (prefs.isError) return <Failure error={prefs.error} retry={() => void prefs.refetch()} />;
  if (!owner || !prefs.data) return <Loading />;
  const nudges = prefs.data.browserNudgesEnabled;
  return (
    <Surface className="grid gap-5">
      <section aria-labelledby="blocking-nudge-title" className="grid justify-items-start gap-2">
        <h2 id="blocking-nudge-title" className="text-xl font-semibold">
          {t('nudgeTitle')}
        </h2>
        <p id="blocking-nudge-disclosure" className="text-sm text-muted-foreground">
          {t('nudgeDisclosure')}
        </p>
        <PillButton
          type="button"
          role="switch"
          aria-checked={nudges}
          aria-labelledby="blocking-nudge-title"
          aria-describedby="blocking-nudge-disclosure"
          disabled={save.isPending}
          variant={nudges ? 'sage' : 'outline'}
          size="sm"
          onClick={() => save.mutate(!nudges)}
        >
          {t(nudges ? 'on' : 'off')}
        </PillButton>
        {save.isError && <p role="alert">{t('nudgeError')}</p>}
      </section>
      <EnrichmentSettings granted={Boolean(prefs.data.browserEnrichmentConsentAt)} />
    </Surface>
  );
}
