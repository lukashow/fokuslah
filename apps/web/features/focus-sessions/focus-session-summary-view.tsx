'use client';

import { useFormatter, useTranslations } from 'next-intl';
import { APP_ROUTES } from '@fokuslah/shared';
import type { GoalProgress } from '@fokuslah/schemas';
import { Icon } from '@fokuslah/ui';
import { Badge, PillLink, Surface } from '@/components/design';
import { PageSkeleton } from '@/components/design/skeleton';
import { ScreenTimeline } from '@/features/screen-monitoring/components/screen-timeline';
import { formatClock } from './timer';
import { productivityFormat } from './productivity-format';
import { sessionErrorCode, useFocusSessionQuery, useFocusSessionSummaryQuery } from './hooks';

const STATUS_TONE = {
  COMPLETED: 'sage',
  ABORTED: 'peach',
  ACTIVE: 'lavender',
} as const;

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
      <Surface className="flex flex-col items-start gap-3">
        <p role="alert" className="text-sm text-red-600 dark:text-red-400">
          {code === 'SESSION_NOT_ENDED'
            ? t('notEnded')
            : tError.has(code)
              ? tError(code)
              : tError('GENERIC')}
        </p>
        <PillLink href={`${APP_ROUTES.ANALYTICS}#history`} variant="outline" size="sm">
          {t('historyLink')}
        </PillLink>
      </Surface>
    );
  }

  const data = summary.data;
  const tasks = detail.data?.session.tasks ?? [];
  const titleFor = (taskId: string) =>
    tasks.find((task) => task.taskId === taskId)?.title ?? t('unknownTask');
  const metrics = data.metrics;
  const productivity = metrics.productivityPercent ?? 0;
  const productiveShare =
    metrics.focusSeconds === 0
      ? null
      : Math.round((metrics.productiveSeconds / metrics.focusSeconds) * 100);

  return (
    <div className="flex flex-col gap-6">
      <Surface className="flex flex-col gap-5">
        <header className="flex flex-wrap items-start justify-between gap-4">
          <div className="flex min-w-0 flex-col gap-2">
            <Badge variant={STATUS_TONE[data.status]} className="w-fit">
              {t(`status.${data.status}`)}
            </Badge>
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
          </div>
          <div className="flex flex-wrap gap-2">
            <PillLink href={`${APP_ROUTES.ANALYTICS}#history`} variant="outline" size="sm">
              {t('historyLink')}
            </PillLink>
            <PillLink href={APP_ROUTES.FOCUS} variant="primary" size="sm">
              {t('newSession')}
            </PillLink>
          </div>
        </header>

        <div className="grid items-center gap-5 sm:grid-cols-[auto_minmax(0,1fr)]">
          <div className="flex items-center gap-4">
            <ProductivityRing percent={productivity} />
            <div className="flex flex-col gap-0.5">
              <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
                {t('metrics.productivity')}
              </p>
              <p className="text-2xl font-semibold tabular-nums text-ink dark:text-white">
                {metrics.productivityPercent === null
                  ? t('notAvailable')
                  : format.number(metrics.productivityPercent / 100, productivityFormat)}
              </p>
              <p className="text-xs text-muted-foreground">
                {productiveShare === null
                  ? t('notAvailable')
                  : t('productiveShare', { percent: productiveShare })}
              </p>
            </div>
          </div>
          <dl className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            <Metric
              icon="clock"
              label={t('metrics.focus')}
              value={formatClock(metrics.focusSeconds)}
            />
            <Metric
              icon="target"
              label={t('metrics.productive')}
              value={formatClock(metrics.productiveSeconds)}
            />
            <Metric
              icon="alert-triangle"
              label={t('metrics.violations')}
              value={String(metrics.violationCount)}
            />
            <Metric
              icon="player-pause"
              label={t('metrics.breaks')}
              value={formatClock(metrics.breakSeconds)}
            />
          </dl>
        </div>
      </Surface>

      <section aria-labelledby="summary-metrics" className="flex flex-col gap-3">
        <h2 id="summary-metrics" className="text-lg font-semibold text-ink dark:text-white">
          {t('metrics.title')}
        </h2>
        <dl className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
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

      <div className="grid gap-5 lg:grid-cols-2">
        <Surface className="flex flex-col gap-3">
          <h2 className="text-lg font-semibold text-ink dark:text-white">{t('perTask')}</h2>
          {metrics.perTask.length === 0 ? (
            <p className="text-sm text-muted-foreground">{t('noPerTask')}</p>
          ) : (
            <ul className="flex flex-col gap-2">
              {metrics.perTask.map((task) => {
                const share =
                  task.focusSeconds === 0
                    ? null
                    : Math.round((task.productiveSeconds / task.focusSeconds) * 100);
                return (
                  <li
                    key={task.taskId}
                    className="rounded-tile border border-black/10 p-3 dark:border-white/10"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="min-w-0 truncate text-sm font-medium text-ink dark:text-white">
                        {titleFor(task.taskId)}
                      </span>
                      <span className="text-xs tabular-nums text-muted-foreground">
                        {formatClock(task.focusSeconds)} focus ·{' '}
                        {formatClock(task.productiveSeconds)} productive
                      </span>
                    </div>
                    <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-black/5 dark:bg-white/10">
                      <div
                        className="h-full rounded-full bg-ink dark:bg-white"
                        style={{ width: `${share ?? 0}%` }}
                      />
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </Surface>

        <Surface className="flex flex-col gap-3">
          <h2 className="text-lg font-semibold text-ink dark:text-white">{t('goals.title')}</h2>
          {data.goals.daily === null &&
          data.goals.weekly === null &&
          data.goals.monthly === null ? (
            <p className="text-sm text-muted-foreground">{t('goals.none')}</p>
          ) : (
            <ul className="flex flex-col gap-3">
              {(['daily', 'weekly', 'monthly'] as const).map((period) => {
                const goal = data.goals[period];
                if (!goal) return null;
                return (
                  <li key={period} className="flex flex-col gap-1">
                    <div className="flex items-center justify-between gap-2 text-sm">
                      <span className="font-medium text-ink dark:text-white">
                        {t(`goals.${period}`)}
                      </span>
                      <span className="text-xs tabular-nums text-muted-foreground">
                        {Math.round(goal.percent)}%
                      </span>
                    </div>
                    <GoalBar goal={goal} />
                  </li>
                );
              })}
            </ul>
          )}
        </Surface>
      </div>

      <Surface className="flex flex-col gap-4">
        <h2 className="text-lg font-semibold text-ink dark:text-white">{t('tasks')}</h2>
        <TaskChips
          title={t('tasksCompleted')}
          empty={t('noTasksCompleted')}
          tasks={data.tasksCompleted.map((task) => task.title)}
          tone="sage"
        />
        <TaskChips
          title={t('tasksAdded')}
          empty={t('noTasksAdded')}
          tasks={data.tasksAdded.map((task) => task.title)}
          tone="sky"
        />
      </Surface>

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
    </div>
  );
}

function ProductivityRing({ percent }: { percent: number }) {
  const radius = 42;
  const circumference = 2 * Math.PI * radius;
  const offset = circumference * (1 - Math.min(100, Math.max(0, percent)) / 100);
  return (
    <svg viewBox="0 0 100 100" className="size-24 shrink-0" aria-hidden="true">
      <circle
        cx="50"
        cy="50"
        r={radius}
        fill="none"
        strokeWidth="10"
        className="stroke-black/5 dark:stroke-white/10"
      />
      <circle
        cx="50"
        cy="50"
        r={radius}
        fill="none"
        strokeWidth="10"
        strokeLinecap="round"
        strokeDasharray={circumference}
        strokeDashoffset={offset}
        transform="rotate(-90 50 50)"
        className="stroke-ink motion-safe:transition-[stroke-dashoffset] motion-safe:duration-[220ms] motion-safe:ease-[cubic-bezier(0.22,1,0.36,1)] dark:stroke-white"
      />
      <text
        x="50"
        y="54"
        textAnchor="middle"
        className="fill-ink text-[20px] font-semibold tabular-nums dark:fill-white"
      >
        {Math.round(percent)}%
      </text>
    </svg>
  );
}

function Metric({
  label,
  value,
  icon,
}: {
  label: string;
  value: string;
  icon?: 'clock' | 'target' | 'alert-triangle' | 'player-pause';
}) {
  return (
    <div className="rounded-tile border border-black/5 bg-white/70 px-3 py-2 dark:border-white/10 dark:bg-white/5">
      <dt className="flex items-center gap-1 text-[11px] text-muted-foreground">
        {icon ? <Icon name={icon} className="size-3.5" /> : null}
        {label}
      </dt>
      <dd className="text-lg font-semibold tabular-nums text-ink dark:text-white">{value}</dd>
    </div>
  );
}

function GoalBar({ goal }: { goal: GoalProgress }) {
  return (
    <div className="h-2 overflow-hidden rounded-full bg-black/10 dark:bg-white/15">
      <div
        className="h-full rounded-full bg-ink dark:bg-white"
        style={{ width: `${Math.min(100, Math.round(goal.percent))}%` }}
      />
    </div>
  );
}

function TaskChips({
  title,
  empty,
  tasks,
  tone,
}: {
  title: string;
  empty: string;
  tasks: string[];
  tone: 'sage' | 'sky';
}) {
  return (
    <div className="flex flex-col gap-2">
      <h3 className="text-sm font-medium text-ink dark:text-white">{title}</h3>
      {tasks.length === 0 ? (
        <p className="text-xs text-muted-foreground">{empty}</p>
      ) : (
        <ul className="flex flex-wrap gap-1.5">
          {tasks.map((task) => (
            <li key={task}>
              <Badge variant={tone}>{task}</Badge>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
