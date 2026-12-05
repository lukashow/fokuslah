'use client';

import { useEffect } from 'react';
import { useTranslations } from 'next-intl';
import { FOCUS_AIMS, USER_CATEGORIES, type FocusAim, type UserCategory } from '@fokuslah/shared';
import { Icon, type IconName } from '@fokuslah/ui';
import { cn } from '@fokuslah/ui/lib/utils';

const CATEGORY_META: Record<UserCategory, { icon: IconName; hint: string }> = {
  STUDENT: { icon: 'school', hint: '1' },
  PROFESSIONAL: { icon: 'briefcase', hint: '2' },
  WORKER: { icon: 'tools', hint: '3' },
  OTHER: { icon: 'user-question', hint: '4' },
};

export function WelcomeStep({
  name,
  category,
  aims,
  onCategory,
  onToggleAim,
}: {
  name: string;
  category: UserCategory | null;
  aims: FocusAim[];
  onCategory: (category: UserCategory) => void;
  onToggleAim: (aim: FocusAim) => void;
}) {
  const t = useTranslations('onboarding.welcome');
  const first = name.trim().split(/\s+/)[0] ?? '';

  // 1–4 select the primary focus without leaving the keyboard.
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.metaKey || event.ctrlKey || event.altKey) return;
      const target = event.target as HTMLElement | null;
      if (target && /input|textarea|select/i.test(target.tagName)) return;
      const index = Number(event.key) - 1;
      const value = USER_CATEGORIES[index];
      if (value) {
        event.preventDefault();
        onCategory(value);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onCategory]);

  return (
    <div className="flex flex-col gap-6">
      <div>
        <p className="text-xs font-semibold uppercase tracking-[0.14em] text-muted-foreground">
          {t('eyebrow')}
        </p>
        <h1 className="mt-2 text-3xl font-normal leading-tight tracking-tight text-ink dark:text-white sm:text-[34px]">
          {first ? t('greetingNamed', { name: first }) : t('greeting')}
        </h1>
        <p className="mt-1 text-sm text-muted-foreground">{t('subtitle')}</p>
      </div>

      <fieldset className="flex flex-col gap-2">
        <legend className="mb-1 text-sm font-medium text-ink dark:text-white">
          {t('categoryLabel')}
        </legend>
        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
          {USER_CATEGORIES.map((value) => {
            const meta = CATEGORY_META[value];
            const selected = category === value;
            return (
              <button
                key={value}
                type="button"
                aria-pressed={selected}
                onClick={() => onCategory(value)}
                className={cn(
                  'group relative flex min-h-[5.25rem] flex-col justify-between rounded-tile border p-4 text-left transition-[background-color,border-color,transform] duration-150 ease-out active:scale-[0.98]',
                  'border-black/10 bg-white/60 hover:border-black/25 hover:bg-black/[0.02]',
                  'dark:border-white/10 dark:bg-white/[0.03] dark:hover:border-white/25 dark:hover:bg-white/[0.05]',
                  'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ink/40 dark:focus-visible:ring-white/60',
                  selected &&
                    'border-ink bg-lavender/70 hover:border-ink dark:border-white dark:bg-lavender/15',
                )}
              >
                <span className="flex items-center justify-between">
                  <Icon
                    name={meta.icon}
                    className={cn(
                      'size-5',
                      selected ? 'text-ink dark:text-white' : 'text-ink/60 dark:text-white/60',
                    )}
                  />
                  <kbd
                    aria-hidden="true"
                    className="grid size-5 place-items-center rounded border border-black/10 text-[10px] font-medium tabular-nums text-muted-foreground dark:border-white/15"
                  >
                    {meta.hint}
                  </kbd>
                </span>
                <span>
                  <span className="block text-sm font-semibold text-ink dark:text-white">
                    {t(`categories.${value}`)}
                  </span>
                  <span className="mt-0.5 block text-xs text-muted-foreground">
                    {t(`categoryHints.${value}`)}
                  </span>
                </span>
              </button>
            );
          })}
        </div>
      </fieldset>

      <fieldset className="flex flex-col gap-2">
        <legend className="text-sm font-medium text-ink dark:text-white">
          {t('aimsLabel')}{' '}
          <span className="font-normal text-muted-foreground">{t('optional')}</span>
        </legend>
        <div className="flex flex-wrap gap-2">
          {FOCUS_AIMS.map((aim) => {
            const selected = aims.includes(aim);
            return (
              <button
                key={aim}
                type="button"
                aria-pressed={selected}
                onClick={() => onToggleAim(aim)}
                className={cn(
                  'inline-flex items-center gap-1.5 rounded-control border px-3 py-1.5 text-xs font-medium transition-colors duration-150 ease-out active:scale-[0.98]',
                  'border-black/10 bg-transparent text-muted-foreground hover:border-black/25 hover:text-ink',
                  'dark:border-white/15 dark:text-white/60 dark:hover:border-white/30 dark:hover:text-white',
                  'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ink/40 dark:focus-visible:ring-white/60',
                  selected &&
                    'border-ink bg-ink text-white hover:text-white dark:border-white dark:bg-white dark:text-ink',
                )}
              >
                {selected ? <Icon name="check" className="size-3.5" /> : null}
                {t(`aims.${aim}`)}
              </button>
            );
          })}
        </div>
      </fieldset>
    </div>
  );
}
