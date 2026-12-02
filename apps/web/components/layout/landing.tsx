import { getTranslations } from 'next-intl/server';
import { APP_ROUTES } from '@fokuslah/shared';
import { Icon } from '@fokuslah/ui';
import { pillButtonClasses } from '@/components/design';
import { FeatureBento } from '@/components/marketing/feature-bento';
import { FeatureSplit } from '@/components/marketing/feature-split';
import { Link } from '@/i18n/navigation';

export async function Landing() {
  const t = await getTranslations('landing');
  return (
    <main id="main-content" tabIndex={-1} className="focus:outline-none">
      <div className="mx-auto max-w-6xl px-5 py-12 sm:px-8 sm:py-20">
        <div className="grid items-center gap-12 lg:grid-cols-[1.1fr_0.9fr] lg:gap-20">
          <section aria-labelledby="landing-title">
            <p className="mb-5 inline-flex items-center gap-2 text-sm font-semibold tracking-wide text-muted-foreground">
              <span className="h-px w-8 bg-ink dark:bg-white" aria-hidden="true" />
              {t('eyebrow')}
            </p>
            <h1
              id="landing-title"
              className="max-w-xl text-balance text-5xl font-normal leading-[1.05] tracking-tight text-foreground sm:text-7xl"
            >
              {t('heading')}
            </h1>
            <p className="mt-6 max-w-lg text-pretty text-lg leading-relaxed text-ink/70 dark:text-white/70">
              {t('description')}
            </p>
            <Link
              href={APP_ROUTES.LOGIN}
              className={pillButtonClasses({
                variant: 'primary',
                size: 'lg',
                className: 'mt-8 dark:bg-white dark:text-ink dark:hover:bg-white/85',
              })}
            >
              {t('action')}
              <Icon name="arrow-right" className="size-4" />
            </Link>
          </section>
          <section
            id="focus-note"
            tabIndex={-1}
            aria-labelledby="note-title"
            className="scroll-mt-6 rounded-card border border-white/80 bg-white/90 p-6 text-ink shadow-[0_8px_30px_rgb(0,0,0,0.03)] backdrop-blur-md focus-visible:outline-2 dark:border-white/15 dark:bg-[#1E1F24]/90 dark:text-white dark:shadow-[0_8px_30px_rgb(0_0_0/0.4)] sm:p-9"
          >
            <div className="mb-6 flex items-center justify-between border-b border-black/5 pb-5 dark:border-white/10">
              <p className="text-sm font-semibold uppercase tracking-widest text-muted-foreground">
                {t('noteLabel')}
              </p>
              <span className="grid size-10 place-items-center rounded-full bg-lavender dark:bg-white/10">
                <Icon name="target" className="size-5" />
              </span>
            </div>
            <h2 id="note-title" className="text-3xl font-medium tracking-tight">
              {t('noteTitle')}
            </h2>
            <ol className="mt-6 list-decimal space-y-4 ps-6 text-base leading-relaxed marker:font-semibold marker:text-ink dark:marker:text-white">
              {(['task', 'space', 'start'] as const).map((step) => (
                <li key={step} className="ps-2">
                  {t(`steps.${step}`)}
                </li>
              ))}
            </ol>
          </section>
        </div>
        <FeatureSplit />
        <FeatureBento />
      </div>
    </main>
  );
}
