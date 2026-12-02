'use client';

import { useTranslations } from 'next-intl';
import type { MonitoringComponent } from '@fokuslah/shared';
import type { MonitorStatus } from '../engine/types';

export type ComponentStatus = {
  component: MonitoringComponent;
  status: MonitorStatus;
};

type Props = {
  statuses: ComponentStatus[];
};

export function MonitoringStatusChips({ statuses }: Props) {
  const t = useTranslations('monitoring.status');

  if (statuses.length === 0) return null;

  return (
    <div role="status" aria-label="Monitoring status" className="flex flex-wrap gap-1.5">
      {statuses.map(({ component, status }) => {
        const ok = status === 'OK';
        return (
          <span
            key={component}
            className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-medium ${
              ok
                ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300'
                : 'bg-red-50 text-red-700 dark:bg-red-950 dark:text-red-300'
            }`}
          >
            {t(component)} {ok ? '✓' : '!'}
          </span>
        );
      })}
    </div>
  );
}
