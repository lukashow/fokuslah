'use client';

import { useTranslations } from 'next-intl';
import type { AnalyticsInsight } from '@fokuslah/schemas';
import { Icon } from '@fokuslah/ui';

/** FR-ANL-08: insights are codes + params rendered through the message catalog. */
export function InsightList({ insights }: { insights: AnalyticsInsight[] }) {
  const t = useTranslations('analytics.insights');
  const tSource = useTranslations('analytics.distractions.sources');
  const paramsFor = (insight: AnalyticsInsight) => {
    if (insight.code !== 'TOP_DISTRACTION_SOURCE' || typeof insight.params.source !== 'string') {
      return insight.params;
    }
    return {
      ...insight.params,
      source: tSource(insight.params.source as Parameters<typeof tSource>[0]),
    };
  };
  return (
    <section aria-labelledby="insights" className="flex flex-col gap-2">
      <h2 id="insights" className="text-lg font-semibold text-ink dark:text-white">
        {t('title')}
      </h2>
      {insights.length === 0 ? (
        <p className="text-sm text-muted-foreground">{t('empty')}</p>
      ) : (
        <ul className="flex flex-col gap-2">
          {insights.map((insight, index) => (
            <li
              key={`${insight.code}-${index}`}
              className="flex items-start gap-2 rounded-tile border border-black/10 dark:border-white/10 p-3 text-sm"
            >
              <Icon
                name={insight.severity === 'SUGGESTION' ? 'info-circle' : 'chart-line'}
                className="mt-0.5 size-4 shrink-0 text-muted-foreground"
              />
              <span className="text-ink/90 dark:text-white/90">
                {t(insight.code, paramsFor(insight))}
              </span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
