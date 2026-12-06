'use client';

import { format } from 'date-fns';
import { enUS, ms, zhCN } from 'date-fns/locale';
import { useLocale, useTranslations } from 'next-intl';
import {
  Bar,
  CartesianGrid,
  ComposedChart,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import type { AnalyticsTrend } from '@fokuslah/schemas';

const LOCALES = { en: enUS, ms, 'zh-CN': zhCN } as const;

function localeFor(locale: string) {
  return LOCALES[locale as keyof typeof LOCALES] ?? enUS;
}

/** FR-ANL-04 trend chart with a visually hidden table fallback. */
export function TrendChart({ trend }: { trend: AnalyticsTrend }) {
  const t = useTranslations('analytics.trend');
  const locale = useLocale();
  const data = trend.points.map((point) => ({
    label: format(new Date(`${point.date}T12:00:00`), 'MMM d', { locale: localeFor(locale) }),
    date: point.date,
    productive: Math.round(point.productiveSeconds / 60),
    focus: Math.round(point.focusSeconds / 60),
    productivity: point.productivityPercent,
    goal: point.goalMinutes,
  }));

  const hasProductivity = data.some((point) => point.productivity !== null);

  return (
    <div className="flex flex-col gap-3">
      <div>
        <h2 className="text-lg font-semibold text-ink dark:text-white">{t('title')}</h2>
        <p className="text-xs text-muted-foreground">
          {t('monitoredNote', { percent: Math.round(trend.monitoredShare * 100) })}
        </p>
      </div>
      <div className="h-64 w-full sm:h-72" aria-hidden="true">
        <ResponsiveContainer width="100%" height="100%">
          <ComposedChart data={data} margin={{ top: 8, right: 8, bottom: 0, left: -16 }}>
            <CartesianGrid strokeDasharray="3 3" stroke="#efeff4" vertical={false} />
            <XAxis dataKey="label" tick={{ fontSize: 11 }} tickMargin={8} minTickGap={12} />
            <YAxis
              tick={{ fontSize: 11 }}
              width={36}
              label={{
                value: t('minutesAxis'),
                angle: -90,
                position: 'insideLeft',
                style: { fontSize: 10, fill: '#8b8b93' },
              }}
            />
            <Tooltip
              formatter={(value: number | string, name: string) => [value, name]}
              labelFormatter={(label: string) => label}
            />
            <Bar
              dataKey="focus"
              name={t('focus')}
              fill="#d3d5fd"
              radius={[4, 4, 0, 0]}
              maxBarSize={48}
            />
            <Bar
              dataKey="productive"
              name={t('productive')}
              fill="#141414"
              radius={[4, 4, 0, 0]}
              maxBarSize={48}
            />
            <Line
              type="monotone"
              dataKey="goal"
              name={t('goal')}
              stroke="#8b5cf6"
              strokeDasharray="4 4"
              dot={false}
              connectNulls
            />
          </ComposedChart>
        </ResponsiveContainer>
      </div>
      <div className="flex flex-wrap items-center gap-3 text-xs text-muted-foreground">
        <span className="inline-flex items-center gap-1.5">
          <span className="size-2.5 rounded-full bg-lavender" /> {t('focus')}
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="size-2.5 rounded-full bg-ink dark:bg-white" /> {t('productive')}
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="h-0.5 w-3 border-t border-dashed border-violet-500" /> {t('goal')}
        </span>
      </div>
      {hasProductivity ? (
        <div className="flex flex-col gap-1">
          <p className="text-xs font-medium text-muted-foreground">{t('productivityAxis')}</p>
          <div className="h-24 w-full" aria-hidden="true">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={data} margin={{ top: 6, right: 8, bottom: 0, left: -16 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#efeff4" vertical={false} />
                <XAxis dataKey="label" tick={{ fontSize: 10 }} tickMargin={6} minTickGap={12} />
                <YAxis domain={[0, 100]} tick={{ fontSize: 10 }} width={36} />
                <Tooltip formatter={(value: number | string) => [`${value}%`, t('productivity')]} />
                <Line
                  type="monotone"
                  dataKey="productivity"
                  name={t('productivity')}
                  stroke="#38bdf8"
                  strokeWidth={2}
                  dot={{ r: 2 }}
                  connectNulls
                />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </div>
      ) : null}
      <table className="sr-only" aria-label={t('tableCaption')}>
        <thead>
          <tr>
            <th scope="col">{t('date')}</th>
            <th scope="col">{t('productive')}</th>
            <th scope="col">{t('focus')}</th>
            <th scope="col">{t('productivity')}</th>
          </tr>
        </thead>
        <tbody>
          {trend.points.map((point) => (
            <tr key={point.date}>
              <td>{point.date}</td>
              <td>{Math.round(point.productiveSeconds / 60)}</td>
              <td>{Math.round(point.focusSeconds / 60)}</td>
              <td>{point.productivityPercent ?? t('notAvailable')}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
