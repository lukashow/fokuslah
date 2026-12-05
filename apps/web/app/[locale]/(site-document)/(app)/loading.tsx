import { PageSkeleton } from '@/components/design/skeleton';
import { getTranslations } from 'next-intl/server';

/**
 * Instant fallback for top-level tab navigations (dashboard, tasks, habits,
 * …): the router can swap the page immediately instead of freezing while the
 * server renders the next route's RSC payload.
 */
export default async function Loading() {
  const t = await getTranslations('shell');
  return <PageSkeleton label={t('restoring')} />;
}
