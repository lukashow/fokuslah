'use client';
import { useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { useTranslations } from 'next-intl';
import { PillButton } from '@/components/design';
import { api } from '@/lib/api-client';
import { userKeys } from '@/features/users/hooks';
import { notifyEnrichmentStop } from '../screen-consent';

/** A distinct, server-versioned disclosure. Enabling SCREEN never checks this control. */
export function EnrichmentSettings({ granted }: { granted: boolean }) {
  const t = useTranslations('screen.settings'),
    queries = useQueryClient();
  const [busy, setBusy] = useState(false),
    [failed, setFailed] = useState(false);
  const change = async () => {
    if (busy) return;
    if (granted) notifyEnrichmentStop();
    setBusy(true);
    setFailed(false);
    try {
      const r = granted
        ? await api.DELETE('/users/me/consents/{type}', {
            params: { path: { type: 'BROWSER_ENRICHMENT' } },
          })
        : await api.POST('/users/me/consents', { body: { type: 'BROWSER_ENRICHMENT' } });
      if (r.error) throw r.error;
      await queries.invalidateQueries({ queryKey: userKeys.preferences });
    } catch {
      setFailed(true);
    } finally {
      setBusy(false);
    }
  };
  return (
    <section
      aria-labelledby="enrichment-title"
      className="grid justify-items-start gap-2 border-t border-border pt-4"
    >
      <h2 id="enrichment-title" className="text-xl font-semibold">
        {t('enrichmentTitle')}
      </h2>
      <p id="enrichment-disclosure" className="text-sm text-muted-foreground">
        {t('enrichmentDisclosure')}
      </p>
      <PillButton
        size="sm"
        variant="outline"
        disabled={busy}
        aria-describedby="enrichment-disclosure"
        onClick={() => void change()}
      >
        {t(granted ? 'enrichmentRevoke' : 'enrichmentGrant')}
      </PillButton>
      {failed && <p role="alert">{t('enrichmentError')}</p>}
    </section>
  );
}
