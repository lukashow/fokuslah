'use client';

import { format } from 'date-fns';
import { enUS, ms, zhCN } from 'date-fns/locale';
import { useLocale, useTranslations } from 'next-intl';
import {
  Bar,
  CartesianGrid,
  ComposedChart,
  Legend,
  Line,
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

  return (
    <div className="flex flex-col gap-2">
      <h2 className="text-lg font-semibold text-slate-900">{t('title')}</h2>
      <div className="h-72 w-full" aria-hidden="true">
        <ResponsiveContainer width="100%" height="100%">
          <ComposedChart data={data} margin={{ top: 8, right: 16, bottom: 0, left: 0 }}>
            <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
            <XAxis dataKey="label" tick={{ fontSize: 12 }} />
            <YAxis yAxisId="minutes" tick={{ fontSize: 12 }} width={40} />
            <YAxis
              yAxisId="percent"
              orientation="right"
              domain={[0, 100]}
              tick={{ fontSize: 12 }}
              width={40}
            />
            <Tooltip />
            <Legend />
            <Bar
              yAxisId="minutes"
              dataKey="focus"
              name={t('focus')}
              fill="#cbd5e1"
              radius={[3, 3, 0, 0]}
            />
            <Bar
              yAxisId="minutes"
              dataKey="productive"
              name={t('productive')}
              fill="#0f766e"
              radius={[3, 3, 0, 0]}
            />
            <Line
              yAxisId="minutes"
              type="monotone"
              dataKey="goal"
              name={t('goal')}
              stroke="#f59e0b"
              strokeDasharray="4 4"
              dot={false}
            />
            <Line
              yAxisId="percent"
              type="monotone"
              dataKey="productivity"
              name={t('productivity')}
              stroke="#334155"
              dot={false}
            />
          </ComposedChart>
        </ResponsiveContainer>
      </div>
      <table className="sr-only">
        <caption>{t('tableCaption')}</caption>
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
