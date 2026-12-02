'use client';
import { useTranslations } from 'next-intl';
import type { DistractionTarget, WebAllowlistEntry } from '@fokuslah/schemas';
import { PillButton } from '@/components/design';
import { rowClass } from '@/components/catalog/presentation';
import {
  useDeleteDistractionTarget,
  useUpdateDistractionTarget,
} from '@/features/screen-monitoring/api/distractions';
import { useDeleteAllowedDomain } from '../list-api';
import { ListFailure } from './list-actions';

function Remove({ domain, busy, remove }: { domain: string; busy: boolean; remove: () => void }) {
  const t = useTranslations('catalog');
  return (
    <PillButton
      type="button"
      variant="outline"
      size="sm"
      aria-label={t('targets.remove', { value: domain })}
      disabled={busy}
      onClick={remove}
    >
      {t('remove')}
    </PillButton>
  );
}
export function TargetSiteRow({ site }: { site: DistractionTarget }) {
  const t = useTranslations('blockingLists');
  const update = useUpdateDistractionTarget(),
    remove = useDeleteDistractionTarget();
  const busy = update.isPending || remove.isPending;
  return (
    <li className={rowClass}>
      <strong className="min-w-0 break-all">{site.value}</strong>
      <div className="flex flex-wrap items-center gap-3">
        {(['blockInFocusMode', 'blockUntilDailyGoal'] as const).map((key) => (
          <label key={key} className="flex min-h-11 items-center gap-2 text-sm">
            <input
              type="checkbox"
              className="size-4 accent-ink focus-visible:ring-2 focus-visible:ring-ring"
              checked={site[key]}
              disabled={busy}
              aria-label={t(key === 'blockInFocusMode' ? 'focusFlag' : 'dailyFlag', {
                domain: site.value,
              })}
              onChange={(e) => update.mutate({ id: site.id, body: { [key]: e.target.checked } })}
            />
            {t(key === 'blockInFocusMode' ? 'focus' : 'daily')}
          </label>
        ))}
        <Remove domain={site.value} busy={busy} remove={() => remove.mutate(site.id)} />
      </div>
      <ListFailure error={update.error ?? remove.error} />
    </li>
  );
}
export function AllowedSiteRow({ site }: { site: WebAllowlistEntry }) {
  const remove = useDeleteAllowedDomain();
  return (
    <li className={rowClass}>
      <strong className="min-w-0 break-all">{site.domain}</strong>
      <Remove domain={site.domain} busy={remove.isPending} remove={() => remove.mutate(site.id)} />
      <ListFailure error={remove.error} />
    </li>
  );
}
