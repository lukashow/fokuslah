'use client';

import { useFormatter, useTranslations } from 'next-intl';
import { APP_ROUTES } from '@fokuslah/shared';
import type { GoalProgress } from '@fokuslah/schemas';
import { Link } from '@/i18n/navigation';
import { ScreenTimeline } from '@/features/screen-monitoring/components/screen-timeline';
import { PageSkeleton } from '@/components/design/skeleton';
import { formatClock } from './timer';
import { productivityFormat } from './productivity-format';
import { sessionErrorCode, useFocusSessionQuery, useFocusSessionSummaryQuery } from './hooks';

export function FocusSessionSummaryView({ sessionId }: { sessionId: string }) {
  const t = useTranslations('focus.summary');
  const tError = useTranslations('errors');
  const tScreen = useTranslations('screen');
  const format = useFormatter();
  const summary = useFocusSessionSummaryQuery(sessionId);
  const detail = useFocusSessionQuery(sessionId);

  if (summary.isLoading) {
    return <PageSkeleton label={t('loading')} />;
  }
  if (summary.isError || !summary.data) {
    const code = summary.isError ? sessionErrorCode(summary.error) : 'GENERIC';
    return (
      <div className="flex flex-col items-start gap-3">
        <p role="alert" className="text-sm text-red-600 dark:text-red-400">
          {code === 'SESSION_NOT_ENDED'
            ? t('notEnded')
            : tError.has(code)
              ? tError(code)
              : tError('GENERIC')}
        </p>
        <Link prefetch className="text-sm text-ink dark:text-white underline" href={APP_ROUTES.HISTORY}>
          {t('historyLink')}
        </Link>
      </div>
    );
  }

  const data = summary.data;
  const tasks = detail.data?.session.tasks ?? [];
  const titleFor = (taskId: string) =>
    tasks.find((task) => task.taskId === taskId)?.title ?? t('unknownTask');
  const metrics = data.metrics;

  return (
    <div className="flex flex-col gap-8">
      <header className="flex flex-col gap-1">
        <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
          {t(`status.${data.status}`)}
        </p>
        <h1 className="text-3xl font-normal leading-tight tracking-tight text-ink dark:text-white sm:text-[34px]">
          {data.name}
        </h1>
        <p className="text-sm text-muted-foreground">
          {t('startedAt', {
            date: format.dateTime(new Date(data.startedAt), {
              dateStyle: 'medium',
              timeStyle: 'short',
            }),
          })}
        </p>
      </header>

      <section aria-labelledby="summary-metrics" className="flex flex-col gap-3">
        <h2 id="summary-metrics" className="text-lg font-semibold text-ink dark:text-white">
          {t('metrics.title')}
        </h2>
        <dl className="grid grid-cols-2 gap-3 sm:grid-cols-3">
          <Metric label={t('metrics.focus')} value={formatClock(metrics.focusSeconds)} />
          <Metric label={t('metrics.productive')} value={formatClock(metrics.productiveSeconds)} />
          <Metric
            label={t('metrics.productivity')}
            value={
              metrics.productivityPercent === null
                ? t('notAvailable')
                : format.number(metrics.productivityPercent / 100, productivityFormat)
            }
          />
          <Metric label={t('metrics.violations')} value={String(metrics.violationCount)} />
          <Metric label={t('metrics.breaks')} value={formatClock(metrics.breakSeconds)} />
          <Metric label={t('metrics.paused')} value={formatClock(metrics.pausedSeconds)} />
        </dl>
      </section>

      <section aria-labelledby="summary-per-task" className="flex flex-col gap-2">
        <h2 id="summary-per-task" className="text-lg font-semibold text-ink dark:text-white">
          {t('perTask')}
        </h2>
        {metrics.perTask.length === 0 ? (
          <p className="text-sm text-muted-foreground">{t('noPerTask')}</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b text-xs uppercase text-muted-foreground">
                  <th scope="col" className="py-2 pr-3">
                    {t('task')}
                  </th>
                  <th scope="col" className="py-2 pr-3">
                    {t('metrics.focus')}
                  </th>
                  <th scope="col" className="py-2">
                    {t('metrics.productive')}
                  </th>
                </tr>
              </thead>
              <tbody>
                {metrics.perTask.map((task) => (
                  <tr key={task.taskId} className="border-b border-black/5 dark:border-white/10">
                    <td className="py-2 pr-3 text-ink dark:text-white">{titleFor(task.taskId)}</td>
                    <td className="py-2 pr-3 tabular-nums">{formatClock(task.focusSeconds)}</td>
                    <td className="py-2 tabular-nums">{formatClock(task.productiveSeconds)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <section aria-labelledby="summary-goals" className="flex flex-col gap-2">
        <h2 id="summary-goals" className="text-lg font-semibold text-ink dark:text-white">
          {t('goals.title')}
        </h2>
        {data.goals.daily === null && data.goals.weekly === null && data.goals.monthly === null ? (
          <p className="text-sm text-muted-foreground">{t('goals.none')}</p>
        ) : (
          <ul className="flex flex-col gap-2">
            {(['daily', 'weekly', 'monthly'] as const).map((period) =>
              data.goals[period] ? (
                <li key={period} className="flex flex-wrap items-center gap-2 text-sm">
                  <span className="font-medium text-ink dark:text-white">
                    {t(`goals.${period}`)}
                  </span>
                  <GoalBar
                    goal={data.goals[period]}
                    label={t('goals.progress', {
                      percent: Math.round(data.goals[period]?.percent ?? 0),
                    })}
                  />
                </li>
              ) : null,
            )}
          </ul>
        )}
      </section>

      <section aria-labelledby="summary-tasks" className="flex flex-col gap-2">
        <h2 id="summary-tasks" className="text-lg font-semibold text-ink dark:text-white">
          {t('tasks')}
        </h2>
        <TaskList
          title={t('tasksCompleted')}
          empty={t('noTasksCompleted')}
          tasks={data.tasksCompleted.map((task) => task.title)}
        />
        <TaskList
          title={t('tasksAdded')}
          empty={t('noTasksAdded')}
          tasks={data.tasksAdded.map((task) => task.title)}
        />
      </section>

      {detail.data ? (
        detail.data.session.monitoringConfig.components.includes('SCREEN') && (
          <ScreenTimeline sessionId={sessionId} />
        )
      ) : (
        <section
          aria-labelledby="summary-screen-timeline"
          className="grid justify-items-start gap-2"
        >
          <h2 id="summary-screen-timeline" className="text-lg font-semibold">
            {tScreen('timeline.title')}
          </h2>
          {detail.isError ? (
            <>
              <p role="alert">{tScreen('error')}</p>
              <button type="button" className="underline" onClick={() => void detail.refetch()}>
                {tScreen('retry')}
              </button>
            </>
          ) : (
            <p role="status">{tScreen('loading')}</p>
          )}
        </section>
      )}

      <div className="flex flex-wrap gap-3">
        <Link
          prefetch
          className="rounded-control border border-black/10 dark:border-white/15 px-4 py-2 text-sm font-medium"
          href={APP_ROUTES.HISTORY}
        >
          {t('historyLink')}
        </Link>
        <Link
          prefetch
          className="rounded-control bg-ink px-4 py-2 text-sm font-medium text-white"
          href={APP_ROUTES.FOCUS}
        >
          {t('newSession')}
        </Link>
      </div>
    </div>
  );
}

function Metric({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-tile border border-black/5 bg-white/70 px-3 py-2 dark:border-white/10 dark:bg-white/5">
      <dt className="text-xs text-muted-foreground">{label}</dt>
      <dd className="text-lg font-semibold tabular-nums text-ink dark:text-white">{value}</dd>
    </div>
  );
}

function GoalBar({ goal, label }: { goal: GoalProgress; label: string }) {
  return (
    <div className="flex flex-1 items-center gap-2">
      <div className="h-2 flex-1 overflow-hidden rounded-full bg-black/10 dark:bg-white/15">
        <div
          className="h-full rounded-full bg-ink"
          style={{ width: `${Math.min(100, Math.round(goal.percent))}%` }}
        />
      </div>
      <span className="text-xs tabular-nums text-muted-foreground">{label}</span>
    </div>
  );
}

function TaskList({ title, empty, tasks }: { title: string; empty: string; tasks: string[] }) {
  return (
    <div className="flex flex-col gap-1">
      <h3 className="text-sm font-medium text-ink dark:text-white">{title}</h3>
      {tasks.length === 0 ? (
        <p className="text-xs text-muted-foreground">{empty}</p>
      ) : (
        <ul className="list-inside list-disc text-sm text-ink/80 dark:text-white/80">
          {tasks.map((task) => (
            <li key={task}>{task}</li>
          ))}
        </ul>
      )}
    </div>
  );
}
