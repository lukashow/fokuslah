'use client';

import { useRef, useState } from 'react';
import { useTranslations } from 'next-intl';
import {
  DISTRACTION_TARGET_MAX,
  normalizeRegistrableDomain,
  type DistractionCategory,
} from '@fokuslah/shared';
import { PillButton } from '@/components/design';
import { useBlockingSettings, useSaveBlockingSettings } from '@/features/enforcement/blocking-api';
import { useSitePresets } from '@/features/enforcement/list-api';
import {
  useCreateDistractionTarget,
  useDistractionTargetList,
} from '@/features/screen-monitoring/api/distractions';
import { isApiError } from '@fokuslah/sdk';
import { useCatalogOwner } from '@/lib/catalog-query';
import { getAuthStore } from '@/stores/auth';
import { isBrowserEnforcementEnabled } from '@/lib/env';

export type PhoneTiming = 'focus' | 'daily';

export function BlockingStep({
  selected,
  onSelected,
  phone,
  onPhone,
  androidAvailable,
  dailyGoal,
  onContinue,
  onBusy,
}: {
  selected: string[];
  onSelected: (domains: string[]) => void;
  phone: PhoneTiming | null;
  onPhone: (timing: PhoneTiming) => void;
  androidAvailable: boolean;
  dailyGoal: boolean;
  onContinue: () => Promise<unknown>;
  onBusy: (busy: boolean) => void;
}) {
  const t = useTranslations('onboarding');
  const categories = useTranslations('catalog.category');
  const owner = useCatalogOwner();
  const presets = useSitePresets('DISTRACTION_SITES');
  const targets = useDistractionTargetList();
  const settings = useBlockingSettings(androidAvailable || isBrowserEnforcementEnabled());
  const add = useCreateDistractionTarget();
  const save = useSaveBlockingSettings();
  const [saving, setSaving] = useState(false);
  const [failed, setFailed] = useState(false);
  const submitting = useRef(false);

  const groups = new Map<DistractionCategory, string[]>();
  for (const preset of presets.data ?? []) {
    const category = preset.category ?? 'OTHER';
    const domains = groups.get(category) ?? [];
    for (const item of preset.items) {
      const domain = normalizeRegistrableDomain(item);
      if (domain && !domains.includes(domain) && domains.length < 5) domains.push(domain);
    }
    if (domains.length) groups.set(category, domains);
  }
  const visible = [...new Set([...groups.values()].flat())];
  const allSelected = visible.length > 0 && visible.every((domain) => selected.includes(domain));
  const existing = new Set(
    (targets.data ?? []).filter((target) => target.type === 'DOMAIN').map((target) => target.value),
  );
  const additions = visible.filter((domain) => selected.includes(domain) && !existing.has(domain));
  const overLimit = (targets.data?.length ?? 0) + additions.length > DISTRACTION_TARGET_MAX;
  const canSavePhone =
    androidAvailable &&
    settings.data?.androidFocusEnabled !== undefined &&
    settings.data.androidDailyEnabled !== undefined;
  const waitingForSettings = androidAvailable && !settings.data;
  const timing = phone ?? (settings.data?.androidDailyEnabled ? 'daily' : 'focus');

  const submit = async () => {
    if (
      submitting.current ||
      waitingForSettings ||
      overLimit ||
      (selected.length > 0 && !targets.data)
    )
      return;
    const requireOwner = () => {
      if (!owner || getAuthStore().getState().session?.userId !== owner || !navigator.onLine)
        throw new Error('Onboarding owner changed or went offline');
    };
    submitting.current = true;
    setSaving(true);
    onBusy(true);
    setFailed(false);
    try {
      requireOwner();
      for (const domain of additions) {
        requireOwner();
        const category = [...groups.entries()].find(([, domains]) => domains.includes(domain))?.[0];
        try {
          await add.mutateAsync({
            type: 'DOMAIN',
            value: domain,
            category: category ?? 'OTHER',
            blockInFocusMode: true,
            blockUntilDailyGoal: false,
          });
        } catch (error) {
          if (!isApiError(error) || error.error.code !== 'DISTRACTION_TARGET_EXISTS') throw error;
        }
      }
      const previous = settings.data;
      requireOwner();
      if (
        canSavePhone &&
        (phone !== null || previous?.hasSavedSettings === false) &&
        (timing !== 'daily' || dailyGoal)
      ) {
        const next = {
          androidFocusEnabled: timing === 'focus',
          androidDailyEnabled: timing === 'daily',
        };
        if (
          previous?.androidFocusEnabled !== next.androidFocusEnabled ||
          previous?.androidDailyEnabled !== next.androidDailyEnabled
        ) {
          await save.mutateAsync(next);
        }
      }
      requireOwner();
      await onContinue();
    } catch {
      setFailed(true);
    } finally {
      submitting.current = false;
      setSaving(false);
      onBusy(false);
    }
  };

  return (
    <div className="flex flex-col gap-6">
      <fieldset disabled={saving} className="flex flex-col gap-3">
        <legend className="mb-2 text-xl font-semibold">{t('blocking.sites')}</legend>
        <p className="text-sm text-muted-foreground">{t('blocking.tip')}</p>
        {settings.data?.webStrategy === 'ALLOWLIST' ? (
          <p className="text-sm text-muted-foreground">{t('blocking.allowlist')}</p>
        ) : null}
        {presets.isPending ? <p role="status">{t('loading')}</p> : null}
        {presets.isError || targets.isError ? (
          <PillButton
            variant="outline"
            size="sm"
            onClick={() => void Promise.all([presets.refetch(), targets.refetch()])}
          >
            {t('blocking.retry')}
          </PillButton>
        ) : null}
        {visible.length > 0 ? (
          <label className="flex items-center gap-2 text-sm font-semibold">
            <input
              type="checkbox"
              checked={allSelected}
              onChange={() => onSelected(allSelected ? [] : visible)}
            />
            {t('blocking.selectAll')}
          </label>
        ) : null}
        <div className="grid gap-3 sm:grid-cols-2">
          {[...groups.entries()].map(([category, domains]) => (
            <fieldset key={category} className="flex flex-col gap-2 rounded-card border p-3">
              <legend className="px-1 text-sm font-medium">{categories(category)}</legend>
              {domains.map((domain) => (
                <label key={domain} className="flex items-center gap-2 text-sm">
                  <input
                    type="checkbox"
                    checked={selected.includes(domain)}
                    onChange={(event) =>
                      onSelected(
                        event.target.checked
                          ? [...selected, domain]
                          : selected.filter((value) => value !== domain),
                      )
                    }
                  />
                  {domain}
                </label>
              ))}
            </fieldset>
          ))}
        </div>
      </fieldset>

      <fieldset disabled={saving || !canSavePhone} className="flex flex-col gap-2">
        <legend className="mb-2 text-xl font-semibold">{t('blocking.phone')}</legend>
        {(['focus', 'daily'] as const).map((option) => (
          <label key={option} className="flex items-center gap-2 text-sm">
            <input
              type="radio"
              name="onboarding-phone-timing"
              checked={timing === option}
              disabled={option === 'daily' && !dailyGoal}
              onClick={() => onPhone(option)}
              onChange={() => onPhone(option)}
            />
            {t(`blocking.${option}`)}
          </label>
        ))}
        {!canSavePhone ? (
          <p className="text-sm text-muted-foreground">{t('blocking.phoneUnavailable')}</p>
        ) : null}
        {canSavePhone && !dailyGoal ? (
          <p className="text-sm text-muted-foreground">{t('blocking.goalRequired')}</p>
        ) : null}
      </fieldset>
      {waitingForSettings && settings.isError ? (
        <PillButton variant="outline" onClick={() => void settings.refetch()}>
          {t('blocking.retrySettings')}
        </PillButton>
      ) : null}
      {waitingForSettings && settings.isPending ? <p role="status">{t('loading')}</p> : null}
      {overLimit || failed ? (
        <p role="alert" className="text-sm text-destructive">
          {overLimit ? t('blocking.limit') : t('saveError')}
        </p>
      ) : null}
      <PillButton
        className="self-end"
        disabled={
          saving || waitingForSettings || overLimit || (selected.length > 0 && !targets.data)
        }
        aria-busy={saving}
        onClick={() => void submit()}
      >
        {saving ? t('saving') : t('continue')}
      </PillButton>
    </div>
  );
}
