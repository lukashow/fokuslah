'use client';

import { useLocale, useTranslations } from 'next-intl';
import type {
  AnalyticsComparison,
  AnalyticsDistractions,
  AnalyticsHours,
  AnalyticsOverview,
  AnalyticsTrend,
} from '@fokuslah/schemas';
import { Icon } from '@fokuslah/ui';

interface Highlight {
  key: string;
  text: string;
  icon: 'sparkles' | 'clock' | 'chart-line' | 'target' | 'flame';
}

/** Client-side highlights that fill the gaps left by the rules-based insights. */
export function HighlightsCard({
  overview,
  trend,
  hours,
  distractions,
  comparison,
}: {
  overview: AnalyticsOverview;
  trend: AnalyticsTrend;
  hours: AnalyticsHours;
  distractions: AnalyticsDistractions;
  comparison: AnalyticsComparison;
}) {
  const t = useTranslations('analytics.highlights');
  const tSource = useTranslations('analytics.distractions.sources');
  const locale = useLocale();
  const highlights: Highlight[] = [];

  const focusHours = Math.floor(overview.focusSeconds / 3600);
  const focusMinutes = Math.round((overview.focusSeconds % 3600) / 60);
  if (overview.focusSeconds > 0) {
    highlights.push({
      key: 'focus',
      text: t('focusTime', { hours: focusHours, minutes: focusMinutes }),
      icon: 'clock',
    });
  }
  if (overview.productivityPercent !== null) {
    highlights.push({
      key: 'productive',
      text: t('productiveShare', { percent: Math.round(overview.productivityPercent) }),
      icon: 'target',
    });
  }
  const activeDays = trend.points.filter((point) => point.productiveSeconds > 0);
  if (activeDays.length > 0) {
    highlights.push({
      key: 'days',
      text: t('activeDays', { active: activeDays.length, total: trend.points.length }),
      icon: 'chart-line',
    });
    const best = activeDays.reduce((max, point) =>
      point.productiveSeconds > max.productiveSeconds ? point : max,
    );
    highlights.push({
      key: 'bestDay',
      text: t('bestDay', {
        date: new Intl.DateTimeFormat(locale, {
          month: 'short',
          day: 'numeric',
          timeZone: 'UTC',
        }).format(new Date(`${best.date}T12:00:00Z`)),
        minutes: Math.round(best.productiveSeconds / 60),
      }),
      icon: 'flame',
    });
  }
  if (hours.bestHour !== null) {
    highlights.push({
      key: 'bestHour',
      text: t('bestHour', { hour: String(hours.bestHour).padStart(2, '0') }),
      icon: 'clock',
    });
  }
  const topSource = distractions.bySource[0];
  if (topSource) {
    highlights.push({
      key: 'topDistraction',
      text: t('topDistraction', {
        source: tSource(topSource.source),
        count: topSource.count,
      }),
      icon: 'sparkles',
    });
  }
  const delta = Math.round(Math.abs(comparison.productiveSecondsDelta) / 60);
  if (delta > 0) {
    highlights.push({
      key: 'comparison',
      text:
        comparison.productiveSecondsDelta >= 0
          ? t('comparisonUp', { minutes: delta })
          : t('comparisonDown', { minutes: delta }),
      icon: 'chart-line',
    });
  }
  if (overview.monitoredShare < 1) {
    highlights.push({
      key: 'monitored',
      text: t('monitored', { percent: Math.round(overview.monitoredShare * 100) }),
      icon: 'target',
    });
  }

  return (
    <section aria-labelledby="highlights" className="flex flex-col gap-2">
      <h2 id="highlights" className="text-lg font-semibold text-ink dark:text-white">
        {t('title')}
      </h2>
      {highlights.length === 0 ? (
        <p className="text-sm text-muted-foreground">{t('empty')}</p>
      ) : (
        <ul className="flex flex-col gap-2">
          {highlights.slice(0, 6).map((highlight) => (
            <li
              key={highlight.key}
              className="flex items-start gap-2 rounded-tile border border-black/10 p-3 text-sm dark:border-white/10"
            >
              <Icon
                name={highlight.icon}
                className="mt-0.5 size-4 shrink-0 text-muted-foreground"
              />
              <span className="text-ink/90 dark:text-white/90">{highlight.text}</span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
