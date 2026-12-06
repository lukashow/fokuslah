'use client';
import { useEffect, useLayoutEffect, useMemo, useState, useSyncExternalStore } from 'react';
import { useFormatter, useTranslations } from 'next-intl';
import { createPortal } from 'react-dom';
import { Icon } from '@fokuslah/ui';
import type { FocusSessionState, ScreenCheckHistoryItem } from '@fokuslah/schemas';
import { SCREEN_HEARTBEAT_SECONDS } from '@fokuslah/shared';
import { Surface, PillButton } from '@/components/design';
import { useScreenHistory, useScreenPreferences } from '../api/screen-checks';
import { useDistractionTargetList } from '../api/distractions';
import { useShareControl } from '../use-share-control';
import { useScreenRuntime } from '../use-screen-runtime';
import { PrivacyMini, isPrivacyShortcut } from './privacy-mini';
import { ScreenViolationDialog } from './screen-violation-dialog';

/** Low-confidence compliant checks keep a yellow tint so the row is not overconfident. */
const LOW_CONFIDENCE = 0.75;
const DOT_COUNT = 7;

export function LiveScreen({
  session,
  connection,
  offset,
  registerResume,
  details,
  onAlert,
  onMonitoringChange,
  preparationPaused,
}: {
  session: FocusSessionState;
  connection: string | undefined;
  offset: number;
  registerResume: (read: (() => boolean) | null) => void;
  details: HTMLDivElement | null;
  onAlert?: () => void;
  onMonitoringChange?: (active: boolean) => void;
  preparationPaused?: boolean;
}) {
  const t = useTranslations('screen'),
    category = useTranslations('catalog.category'),
    prefs = useScreenPreferences(),
    targets = useDistractionTargetList(),
    history = useScreenHistory(session.id);
  const domains = useMemo(
    () =>
      targets.isSuccess && !targets.isFetching
        ? new Set(targets.data.filter((row) => row.type === 'DOMAIN').map((row) => row.value))
        : undefined,
    [targets.data, targets.isSuccess, targets.isFetching],
  );
  const consent =
    prefs.isPending || prefs.isFetching || prefs.isError
      ? undefined
      : Boolean(prefs.data?.screenConsentAt);
  const c = useShareControl(session.id, connection, consent);
  const paused = useSyncExternalStore(
    c.lease.subscribe,
    () => c.lease.checksPaused(c.owner, session.id),
    () => false,
  );
  useEffect(() => {
    if (!c.share) return;
    const shortcut = (event: KeyboardEvent) => {
      if (!isPrivacyShortcut(event)) return;
      event.preventDefault();
      c.lease.toggleChecks(c.owner, session.id);
    };
    window.addEventListener('keydown', shortcut);
    return () => window.removeEventListener('keydown', shortcut);
  }, [c.share, c.lease, c.owner, session.id]);
  const { status, quota, refetchQuota, violation, error, acknowledge } = useScreenRuntime(
    session,
    c,
    c.stoppedByConsent ? false : consent,
    offset,
    domains,
    targets.data,
    onAlert,
    preparationPaused,
  );
  useLayoutEffect(() => {
    registerResume(() => c.ready() && !!c.lease.for(c.owner, session.id)?.isLive());
    return () => registerResume(null);
  }, [registerResume, c.share, c.owner, c.binding, c.lease, c.ready, session.id]);

  const active = Boolean(
    c.share &&
    c.ready() &&
    consent === true &&
    !paused &&
    !preparationPaused &&
    session.currentPhase === 'FOCUS' &&
    session.runState !== 'PAUSED' &&
    status?.status === 'ACTIVE',
  );
  useEffect(() => {
    onMonitoringChange?.(active);
  }, [active, onMonitoringChange]);

  const [nowMs, setNowMs] = useState(() => Date.now() + offset);
  useEffect(() => {
    setNowMs(Date.now() + offset);
    const timer = window.setInterval(() => setNowMs(Date.now() + offset), 1000);
    return () => window.clearInterval(timer);
  }, [offset]);
  const heartbeat = Math.min(
    Math.max(1, session.monitoringConfig.screenHeartbeatSeconds),
    SCREEN_HEARTBEAT_SECONDS,
  );
  const lastCheckedAt = status?.lastCheck ? Date.parse(status.lastCheck.checkedAt) : null;
  const elapsedSeconds =
    lastCheckedAt === null ? null : Math.max(0, Math.floor((nowMs - lastCheckedAt) / 1000));
  const nextSeconds =
    elapsedSeconds === null
      ? heartbeat
      : Math.max(1, Math.ceil(heartbeat - (elapsedSeconds % heartbeat)));

  const activeTask =
    session.tasks.find((x) => x.isCurrent && !x.removed)?.title ??
    session.intendedActivity ??
    session.name;
  const disconnected = session.pauseReason === 'EXTENSION_DISCONNECTED';
  // Consent is already recorded in the active session, so a fresh picker grant is
  // enough; request the host lease after acquisition instead of refusing the click.
  const resumeShare = () =>
    void c.pick(async () => {
      c.source.refresh(c.scope);
      return Boolean(await c.source.requestFallback?.(c.scope));
    });
  const stateText = disconnected
    ? t('live.disconnect')
    : paused
      ? t('live.privacyPaused')
      : consent === undefined
        ? t(prefs.isError ? 'error' : 'loading')
        : !consent || c.stoppedByConsent
          ? t('live.noConsent')
          : !c.share
            ? t('live.stopped')
            : !c.ready()
              ? t('fallbackUnavailable')
              : t('live.' + (status?.status ?? 'SUSPENDED'));

  return (
    <>
      {details &&
        createPortal(
          <Surface className="grid justify-items-start gap-3" aria-labelledby="screen-live-title">
            <h2 className="text-lg font-semibold" id="screen-live-title">
              {t('live.title')}
            </h2>
            <p className="inline-flex items-center gap-1.5 text-sm" role="status">
              <Icon
                name={active ? 'circle-check' : 'circle-x'}
                className={active ? 'size-4 text-emerald-500' : 'size-4 text-red-500'}
              />
              <span>{stateText}</span>
            </p>

            <div className="flex flex-col gap-1.5">
              <p className="text-xs font-medium text-muted-foreground">{t('live.lastSeven')}</p>
              <CheckDots checks={history.data ?? []} />
            </div>

            {quota && (
              <p className="text-sm text-muted-foreground">
                {t('live.used', { used: quota.usedToday, limit: quota.limit })}
              </p>
            )}
            {c.share && c.share.surface !== 'monitor' && <p>{t('limited')}</p>}

            <div className="flex flex-wrap items-center gap-2">
              {c.share && consent !== false && !c.stoppedByConsent && (
                <>
                  <PillButton
                    variant="outline"
                    size="sm"
                    aria-keyshortcuts="Alt+Shift+P"
                    onClick={() => c.lease.toggleChecks(c.owner, session.id)}
                  >
                    {t(paused ? 'live.resumeChecks' : 'live.pauseChecks')}
                  </PillButton>
                  <PrivacyMini
                    lease={c.lease}
                    owner={c.owner}
                    session={session.id}
                    paused={paused}
                  />
                </>
              )}
              {c.share && !c.ready() && (
                <PillButton
                  variant="outline"
                  size="sm"
                  onClick={() => void c.source.requestFallback?.(c.scope)}
                >
                  {t('retry')}
                </PillButton>
              )}
              {!c.share && consent === true && !c.stoppedByConsent && (
                <PillButton size="sm" disabled={c.picking} onClick={resumeShare}>
                  {t('resumeShare')}
                </PillButton>
              )}
              {status?.status === 'QUOTA_UNAVAILABLE' && !paused && (
                <PillButton size="sm" variant="outline" onClick={() => void refetchQuota()}>
                  {t('retry')}
                </PillButton>
              )}
            </div>

            <p className="text-xs text-muted-foreground">
              {elapsedSeconds === null
                ? t('live.waitingFirst', { next: heartbeat })
                : t('live.last', { seconds: elapsedSeconds, next: nextSeconds })}
            </p>
            {c.notShared && <p role="status">{t('notShared')}</p>}
            {(error || c.failure) && <p role="alert">{t(c.failure ? 'pickerError' : 'error')}</p>}
            {history.isError ? <p role="alert">{t('error')}</p> : null}
          </Surface>,
          details,
        )}
      {violation && session.monitoringConfig.alertTypes.includes('OVERLAY') && (
        <ScreenViolationDialog
          since={violation.since}
          offset={offset}
          acknowledge={acknowledge}
          message={t(
            violation.source === 'DISTRACTING_SITE' ? 'live.siteViolation' : 'live.violation',
            { task: activeTask },
          )}
          category={
            violation.category
              ? t('live.category', { category: category(violation.category) })
              : undefined
          }
        />
      )}
    </>
  );
}

/** Last seven checks, oldest first; missing slots stay grey. */
function CheckDots({ checks }: { checks: readonly ScreenCheckHistoryItem[] }) {
  const t = useTranslations('screen');
  const format = useFormatter();
  const last = checks.slice(-DOT_COUNT);
  const slots: (ScreenCheckHistoryItem | null)[] = [
    ...Array<null>(DOT_COUNT - last.length).fill(null),
    ...last,
  ];
  return (
    <div className="flex items-center gap-1.5" aria-label={t('live.lastSeven')}>
      {slots.map((check, index) => {
        if (!check) {
          return (
            <span
              key={`empty-${index}`}
              title={t('live.noCheck')}
              className="size-3 rounded-full bg-black/10 dark:bg-white/15"
            />
          );
        }
        const compliant = check.relevance === 'RELEVANT';
        const nonCompliant = check.relevance === 'IRRELEVANT';
        const low = compliant && check.confidence < LOW_CONFIDENCE;
        const style = low
          ? { background: 'linear-gradient(135deg, #10b981 40%, #f59e0b 100%)' }
          : undefined;
        return (
          <span
            key={check.id}
            role="img"
            aria-label={t('live.checkTooltip', {
              time: format.dateTime(new Date(check.checkedAt), { timeStyle: 'short' }),
              result: t('verdict.' + check.relevance),
              confidence: Math.round(check.confidence * 100),
            })}
            title={t('live.checkTooltip', {
              time: format.dateTime(new Date(check.checkedAt), { timeStyle: 'short' }),
              result: t('verdict.' + check.relevance),
              confidence: Math.round(check.confidence * 100),
            })}
            style={style}
            className={`size-3 rounded-full ${
              compliant
                ? low
                  ? ''
                  : 'bg-emerald-500'
                : nonCompliant
                  ? 'bg-red-500'
                  : 'bg-amber-400'
            }`}
          />
        );
      })}
    </div>
  );
}
