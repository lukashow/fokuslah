'use client';
import { useTranslations } from 'next-intl';
import { DISTRACTION_CATEGORIES } from '@fokuslah/shared';
export function CategoryOptions() {
  const t = useTranslations('catalog.category');
  return (
    <>
      {DISTRACTION_CATEGORIES.map((c) => (
        <option value={c} key={c}>
          {t(c)}
        </option>
      ))}
    </>
  );
}
export function Invalid({ show }: { show: unknown }) {
  const t = useTranslations('catalog');
  return show ? (
    <p role="alert" className="text-sm font-medium text-destructive">
      {t('invalid')}
    </p>
  ) : null;
}
export function PresetName({ preset }: { preset: { key: string; nameKey: string } }) {
  const t = useTranslations('presets');
  // Only known preset labels are translated. An administrator-defined nameKey
  // must never resolve unrelated UI copy or an entire message namespace.
  const name = /^presets\.([a-z0-9-]+)$/.exec(preset.nameKey)?.[1];
  return <>{name && t.has(name) ? t(name) : preset.key}</>;
}
