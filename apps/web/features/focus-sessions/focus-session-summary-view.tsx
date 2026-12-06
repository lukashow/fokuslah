'use client';

import { useFormatter, useTranslations } from 'next-intl';
import { APP_ROUTES } from '@fokuslah/shared';
import type { GoalProgress } from '@fokuslah/schemas';
import { Icon } from '@fokuslah/ui';
import { Badge, PillButton, PillLink, Surface } from '@/components/design';
import { PageSkeleton, Skeleton } from '@/components/design/skeleton';
import { ScreenTimeline } from '@/features/screen-monitoring/components/screen-timeline';
import { formatClock } from './timer';
import { productivityFormat } from './productivity-format';
import {
  sessionErrorCode,
  useFocusSessionQuery,
  useFocusSessionSummaryQuery,
  useSessionAiSummaryQuery,
} from './hooks';

const GOAL_TONE = {
  daily: 'bg-lavender',
  weekly: 'bg-sky',
  monthly: 'bg-sage',
} as const;

export function FocusSessionSummaryView({ sessionId }: { sessionId: string }) {
  const t = useTranslations('focus.summary');
  const tError = useTranslations('errors');
  const tScreen = useTranslations('screen');
  const format = useFormatter();
  const summary = useFocusSessionSummaryQuery(sessionId);
  const detail = useFocusSessionQuery(sessionId);
  // Start the AI request only once the deterministic summary is available.
  const aiSummary = useSessionAiSummaryQuery(sessionId, summary.isSuccess);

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
    <div className="flex flex-col gap-5">
      <Surface className="flex flex-col gap-5">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="flex min-w-0 flex-col gap-2">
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
          <div className="flex flex-wrap items-center gap-4">
            <ProductivityRing percent={productivity} />
            <div className="flex flex-col gap-2">
              <PillLink href={APP_ROUTES.FOCUS} variant="primary" size="sm">
                {t('newSession')}
              </PillLink>
              <PillLink href={`${APP_ROUTES.ANALYTICS}#history`} variant="outline" size="sm">
                {t('historyLink')}
              </PillLink>
            </div>
          </div>
        </div>

        <section
          aria-labelledby="summary-ai"
          className="flex flex-col gap-3 rounded-tile border border-lavender bg-lavender/30 p-4 dark:border-lavender/30 dark:bg-lavender/10"
        >
          <div className="flex items-center gap-2">
            <Icon name="sparkles" className="size-4 text-ink dark:text-white" />
            <h2 id="summary-ai" className="text-sm font-semibold text-ink dark:text-white">
              {t('ai.title')}
            </h2>
          </div>
          {!aiSummary.data && !aiSummary.isError ? (
            <div role="status" aria-label={t('ai.loading')} className="flex flex-col gap-2 py-1">
              <Skeleton className="h-4 w-full" />
              <Skeleton className="h-4 w-11/12" />
              <Skeleton className="h-4 w-4/5" />
              <div className="mt-2 flex flex-col gap-1.5">
                <Skeleton className="h-3 w-1/3" />
                <Skeleton className="h-3 w-10/12" />
                <Skeleton className="h-3 w-9/12" />
              </div>
              <span className="sr-only">{t('ai.loading')}</span>
            </div>
          ) : aiSummary.isError ? (
            <div className="flex flex-col items-start gap-2">
              <p role="alert" className="text-xs text-red-600 dark:text-red-400">
                {t('ai.error')}
              </p>
              <PillButton
                type="button"
                size="sm"
                variant="outline"
                onClick={() => void aiSummary.refetch()}
              >
                {t('ai.retry')}
              </PillButton>
            </div>
          ) : aiSummary.data ? (
            <div className="flex flex-col gap-2">
              <p className="text-sm leading-relaxed text-ink dark:text-white">
                {aiSummary.data.summary}
              </p>
              <div>
                <p className="text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">
                  {t('ai.recommendations')}
                </p>
                <ul className="mt-1 flex flex-col gap-1 text-sm text-ink/90 dark:text-white/90">
                  {aiSummary.data.recommendations.map((recommendation, index) => (
                    <li key={index} className="flex gap-2">
                      <span aria-hidden="true">•</span>
                      <span>{recommendation}</span>
                    </li>
                  ))}
                </ul>
              </div>
              <p className="text-[10px] text-muted-foreground">{t('ai.note')}</p>
            </div>
          ) : null}
        </section>

        <section aria-labelledby="summary-metrics" className="flex flex-col gap-3">
          <div className="flex flex-wrap items-end justify-between gap-2">
            <h2 id="summary-metrics" className="text-lg font-semibold text-ink dark:text-white">
              {t('metrics.title')}
            </h2>
            <p className="text-xs text-muted-foreground">
              {productiveShare === null
                ? t('notAvailable')
                : t('productiveShare', { percent: productiveShare })}
            </p>
          </div>
          <dl className="grid grid-cols-2 gap-3 sm:grid-cols-3">
            <StatCard
              tone="bg-lavender"
              icon="clock"
              label={t('metrics.focus')}
              value={formatClock(metrics.focusSeconds)}
            />
            <StatCard
              tone="bg-sage"
              icon="target"
              label={t('metrics.productive')}
              value={formatClock(metrics.productiveSeconds)}
            />
            <StatCard
              tone="bg-sky"
              icon="chart-line"
              label={t('metrics.productivity')}
              value={
                metrics.productivityPercent === null
                  ? t('notAvailable')
                  : format.number(metrics.productivityPercent / 100, productivityFormat)
              }
            />
            <StatCard
              tone="bg-peach"
              icon="alert-triangle"
              label={t('metrics.violations')}
              value={String(metrics.violationCount)}
            />
            <StatCard
              tone="bg-mist dark:bg-white/10"
              icon="coffee"
              label={t('metrics.breaks')}
              value={formatClock(metrics.breakSeconds)}
              darkText
            />
            <StatCard
              tone="bg-white/70 dark:bg-white/5"
              icon="player-pause"
              label={t('metrics.paused')}
              value={formatClock(metrics.pausedSeconds)}
              darkText
            />
          </dl>
        </section>
      </Surface>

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
                    className="rounded-tile border border-black/10 bg-white/60 p-3 dark:border-white/10 dark:bg-white/5"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      {detail.isLoading ? (
                        <Skeleton className="h-4 w-32" />
                      ) : (
                        <span className="min-w-0 truncate text-sm font-medium text-ink dark:text-white">
                          {titleFor(task.taskId)}
                        </span>
                      )}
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
                    <GoalBar goal={goal} tone={GOAL_TONE[period]} />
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
            <div role="status" aria-label={tScreen('loading')} className="grid gap-2">
              <Skeleton className="h-4 w-2/3" />
              <Skeleton className="h-4 w-full" />
              <Skeleton className="h-4 w-10/12" />
              <span className="sr-only">{tScreen('loading')}</span>
            </div>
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
  const tone = percent >= 75 ? 'stroke-sage' : percent >= 50 ? 'stroke-sky' : 'stroke-peach';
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
        className={`${tone} motion-safe:transition-[stroke-dashoffset] motion-safe:duration-[220ms] motion-safe:ease-[cubic-bezier(0.22,1,0.36,1)]`}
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

function StatCard({
  tone,
  icon,
  label,
  value,
  darkText = false,
}: {
  tone: string;
  icon: 'clock' | 'target' | 'chart-line' | 'alert-triangle' | 'coffee' | 'player-pause';
  label: string;
  value: string;
  darkText?: boolean;
}) {
  return (
    <div
      className={`rounded-tile p-3.5 ${tone} ${darkText ? 'text-ink dark:text-white' : 'text-ink'}`}
    >
      <dt className="flex items-center gap-1.5 text-[11px] font-medium uppercase tracking-wide opacity-70">
        <Icon name={icon} className="size-3.5" />
        {label}
      </dt>
      <dd className="mt-1 text-2xl font-semibold tabular-nums">{value}</dd>
    </div>
  );
}

function GoalBar({ goal, tone }: { goal: GoalProgress; tone: string }) {
  return (
    <div className="h-2 overflow-hidden rounded-full bg-black/10 dark:bg-white/15">
      <div
        className={`h-full rounded-full ${tone}`}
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
