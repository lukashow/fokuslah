'use client';

import { useRef, useState } from 'react';
import { useTranslations } from 'next-intl';
import { Checkbox, Icon } from '@fokuslah/ui';
import { onboardingWebsiteLabel } from './website-labels';
import {
  DISTRACTION_SITE_SUGGESTIONS,
  DISTRACTION_TARGET_MAX,
  normalizeRegistrableDomain,
  type DistractionCategory,
} from '@fokuslah/shared';
import { PillButton } from '@/components/design';
import {
  useBlockingSettings,
  useBrowserInstallations,
  useSaveBlockingSettings,
} from '@/features/enforcement/blocking-api';
import { useSitePresets } from '@/features/enforcement/list-api';
import {
  useCreateDistractionTargets,
  useDistractionTargetList,
} from '@/features/screen-monitoring/api/distractions';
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
  const installations = useBrowserInstallations();
  const extensionConnected = installations.isSuccess && (installations.data ?? []).length > 0;
  const add = useCreateDistractionTargets();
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
  // A fresh database may not have the catalog presets seeded yet; fall back to
  // the built-in suggestions so onboarding still works without a seed step.
  if (groups.size === 0) {
    for (const preset of DISTRACTION_SITE_SUGGESTIONS) {
      const domains = preset.domains
        .map((domain) => normalizeRegistrableDomain(domain))
        .filter((domain): domain is string => domain !== null)
        .slice(0, 5);
      if (domains.length) groups.set(preset.category, domains);
    }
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
      if (additions.length > 0) {
        await add.mutateAsync(
          additions.map((domain) => ({
            type: 'DOMAIN' as const,
            value: domain,
            category:
              [...groups.entries()].find(([, domains]) => domains.includes(domain))?.[0] ?? 'OTHER',
            blockInFocusMode: true,
            blockUntilDailyGoal: false,
          })),
        );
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
        {installations.isSuccess && !extensionConnected ? (
          <p className="flex items-start gap-2 text-sm text-red-600 dark:text-red-400">
            <Icon name="alert-triangle" className="mt-0.5 size-4 shrink-0" />
            {t('blocking.extensionMissing')}
          </p>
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
            <Checkbox
              checked={
                allSelected
                  ? true
                  : visible.some((domain) => selected.includes(domain))
                    ? 'indeterminate'
                    : false
              }
              disabled={saving}
              onCheckedChange={(checked) => onSelected(checked === true ? visible : [])}
            />
            {t('blocking.selectAll')}
          </label>
        ) : null}
        <div className="grid gap-3 sm:grid-cols-2">
          {[...groups.entries()].map(([category, domains]) => (
            <fieldset key={category} className="flex flex-col gap-2 rounded-card border p-3">
              <legend className="px-1 text-sm font-medium">{categories(category)}</legend>
              {domains.map((domain) => {
                const { name, icon } = onboardingWebsiteLabel(domain);
                return (
                  <label
                    key={domain}
                    title={domain}
                    className="flex min-h-9 cursor-pointer items-center gap-2.5 rounded-lg px-2 text-sm transition-colors hover:bg-black/5 dark:hover:bg-white/5"
                  >
                    <Checkbox
                      checked={selected.includes(domain)}
                      disabled={saving}
                      onCheckedChange={(checked) =>
                        onSelected(
                          checked === true
                            ? [...selected, domain]
                            : selected.filter((value) => value !== domain),
                        )
                      }
                    />
                    <Icon name={icon} className="size-4 shrink-0" />
                    <span>{name}</span>
                  </label>
                );
              })}
            </fieldset>
          ))}
        </div>
      </fieldset>

      <fieldset disabled={saving} className="flex flex-col gap-2">
        <legend className="mb-2 text-xl font-semibold">{t('blocking.phone')}</legend>
        {(['focus', 'daily'] as const).map((option) => (
          <label
            key={option}
            className="flex min-h-9 items-center gap-2.5 rounded-lg px-2 text-sm has-[:enabled]:cursor-pointer has-[:enabled]:hover:bg-black/5 dark:has-[:enabled]:hover:bg-white/5"
          >
            <input
              type="radio"
              name="onboarding-phone-timing"
              checked={timing === option}
              disabled={option === 'daily' && !dailyGoal}
              onClick={() => onPhone(option)}
              onChange={() => onPhone(option)}
              className="peer sr-only"
            />
            <span
              aria-hidden="true"
              className="grid size-5 shrink-0 place-items-center rounded-full border border-ink/35 peer-focus-visible:ring-2 peer-focus-visible:ring-ring peer-focus-visible:ring-offset-2 peer-disabled:opacity-50 dark:border-white/40"
            >
              {timing === option ? (
                <span className="size-2.5 rounded-full bg-ink dark:bg-white" />
              ) : null}
            </span>
            {t(`blocking.${option}`)}
          </label>
        ))}
        {!androidAvailable ? (
          <p className="flex items-start gap-2 text-sm text-red-600 dark:text-red-400">
            <Icon name="alert-triangle" className="mt-0.5 size-4 shrink-0" />
            {t('blocking.phoneUnavailable')}
          </p>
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
