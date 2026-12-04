'use client';
import { useFormatter, useTranslations } from 'next-intl';
import { Badge, PillButton, Surface, SkeletonRows } from '@/components/design';
import { useScreenHistory } from '../api/screen-checks';
export function ScreenTimeline({ sessionId }: { sessionId: string }) {
  const t = useTranslations('screen'),
    category = useTranslations('catalog.category'),
    format = useFormatter(),
    list = useScreenHistory(sessionId);
  if (list.isSuccess && !list.data.length) return null;
  return (
    <Surface className="grid gap-3" aria-labelledby="screen-timeline-title">
      <Badge className="w-fit" variant="sky">
        {t('eyebrow')}
      </Badge>
      <h2 id="screen-timeline-title" className="text-xl font-semibold">
        {t('timeline.title')}
      </h2>
      {list.isPending ? (
        <div role="status" aria-label={t('loading')}>
          <SkeletonRows count={3} />
          <span className="sr-only">{t('loading')}</span>
        </div>
      ) : list.isError ? (
        <div>
          <p role="alert">{t('error')}</p>
          <PillButton variant="outline" onClick={() => void list.refetch()}>
            {t('retry')}
          </PillButton>
        </div>
      ) : (
        <ol className="divide-y divide-border">
          {list.data.map((row) => (
            <li key={row.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
              <time dateTime={row.checkedAt}>
                {format.dateTime(new Date(row.checkedAt), { timeStyle: 'medium' })}
              </time>
              <Badge
                variant={
                  row.relevance === 'RELEVANT'
                    ? 'sage'
                    : row.relevance === 'IRRELEVANT'
                      ? 'peach'
                      : 'neutral'
                }
              >
                {t('verdict.' + row.relevance)}
              </Badge>
              <span>{t('timeline.reason.' + row.reasonCode)}</span>
              {row.category && <span>{category(row.category)}</span>}
            </li>
          ))}
        </ol>
      )}
    </Surface>
  );
}
