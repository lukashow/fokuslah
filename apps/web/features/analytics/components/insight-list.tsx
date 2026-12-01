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
      <h2 id="insights" className="text-lg font-semibold text-slate-900">
        {t('title')}
      </h2>
      {insights.length === 0 ? (
        <p className="text-sm text-slate-600">{t('empty')}</p>
      ) : (
        <ul className="flex flex-col gap-2">
          {insights.map((insight, index) => (
            <li
              key={`${insight.code}-${index}`}
              className="flex items-start gap-2 rounded-lg border border-slate-200 p-3 text-sm"
            >
              <Icon
                name={insight.severity === 'SUGGESTION' ? 'info-circle' : 'chart-line'}
                className="mt-0.5 size-4 shrink-0 text-slate-500"
              />
              <span className="text-slate-800">{t(insight.code, paramsFor(insight))}</span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
