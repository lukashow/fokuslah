'use client';
import { useEffect, useLayoutEffect, useMemo, useSyncExternalStore } from 'react';
import { useFormatter, useTranslations } from 'next-intl';
import type { FocusSessionState } from '@fokuslah/schemas';
import { Badge, Surface, PillButton } from '@/components/design';
import { useScreenPreferences } from '../api/screen-checks';
import { useDistractionTargetList } from '../api/distractions';
import { useShareControl } from '../use-share-control';
import { useScreenRuntime } from '../use-screen-runtime';
import { PrivacyMini, isPrivacyShortcut } from './privacy-mini';
import { ScreenViolationDialog } from './screen-violation-dialog';
export function LiveScreen({
  session,
  connection,
  offset,
  registerResume,
}: {
  session: FocusSessionState;
  connection: string | undefined;
  offset: number;
  registerResume: (read: (() => boolean) | null) => void;
}) {
  const t = useTranslations('screen'),
    category = useTranslations('catalog.category'),
    format = useFormatter(),
    prefs = useScreenPreferences(),
    targets = useDistractionTargetList();
  const domains = useMemo(
    () =>
      targets.isSuccess && !targets.isFetching
        ? new Set(targets.data.filter((row) => row.type === 'DOMAIN').map((row) => row.value))
        : undefined,
    [targets.data, targets.isSuccess, targets.isFetching],
  );
  const consent =
    prefs.isPending || prefs.isFetching
      ? undefined
      : !prefs.isError && Boolean(prefs.data?.screenConsentAt);
  const browserOnly = !!session.monitoringConfig.browserOnlyConsentVersion;
  const c = useShareControl(session.id, connection, consent, browserOnly);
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
  const { status, quota, violation, error, acknowledge } = useScreenRuntime(
    session,
    c,
    c.stoppedByConsent ? false : consent,
    offset,
    prefs.data?.notificationSettings,
    domains,
    targets.data,
  );
  useLayoutEffect(() => {
    registerResume(() => c.ready() && !!c.lease.for(c.owner, session.id)?.isLive());
    return () => registerResume(null);
  }, [registerResume, c.share, c.owner, c.binding, c.lease, c.ready, session.id]);
  const activeTask =
    session.tasks.find((x) => x.isCurrent && !x.removed)?.title ??
    session.intendedActivity ??
    session.name;
  const disconnected = session.pauseReason === 'EXTENSION_DISCONNECTED';
  return (
    <Surface className="grid justify-items-start gap-3" aria-labelledby="screen-live-title">
      <Badge variant={status?.status === 'ACTIVE' ? 'sage' : 'peach'}>{t('eyebrow')}</Badge>
      <h2 className="text-xl font-semibold" id="screen-live-title">
        {t('live.title')}
      </h2>
      {disconnected && <p role="status">{t('live.disconnect')}</p>}
      {!consent || c.stoppedByConsent ? (
        <p>{t(prefs.isPending ? 'loading' : 'live.noConsent')}</p>
      ) : !c.ready() ? (
        <>
          <p role="status">{t('binding.' + c.binding.readiness)}</p>
          <PillButton
            variant="outline"
            size="sm"
            onClick={() => (browserOnly ? void c.source.requestFallback?.(c.scope) : c.retry())}
          >
            {t('retry')}
          </PillButton>
        </>
      ) : !c.share ? (
        <>
          <p>{t('live.stopped')}</p>
          <PillButton size="sm" disabled={c.picking} onClick={() => void c.pick()}>
            {t('resumeShare')}
          </PillButton>
        </>
      ) : (
        <>
          {browserOnly && <p role="status">{t('fallbackUnavailable')}</p>}
          <p role="status">
            {paused ? t('live.privacyPaused') : t('live.' + (status?.status ?? 'SUSPENDED'))}
          </p>
          <PillButton
            variant="outline"
            size="sm"
            aria-keyshortcuts="Alt+Shift+P"
            onClick={() => c.lease.toggleChecks(c.owner, session.id)}
          >
            {t(paused ? 'live.resumeChecks' : 'live.pauseChecks')}
          </PillButton>
          <small>{t('live.pauseShortcut')}</small>
          <PrivacyMini lease={c.lease} owner={c.owner} session={session.id} paused={paused} />
          {c.share.surface !== 'monitor' && <p>{t('limited')}</p>}
          {status?.mode === 'HEARTBEAT_ONLY' && (
            <p className="text-sm text-muted-foreground">{t('live.fallback')}</p>
          )}
        </>
      )}
      {status?.lastCheck && (
        <p>
          {t('live.last', {
            at: format.dateTime(new Date(status.lastCheck.checkedAt), { timeStyle: 'short' }),
            result: t('verdict.' + status.lastCheck.relevance),
          })}
        </p>
      )}
      {quota && (
        <p className="text-sm text-muted-foreground">
          {t('live.used', { used: quota.usedToday, limit: quota.limit })}
        </p>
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
      {c.notShared && <p role="status">{t('notShared')}</p>}
      {(error || c.failure) && <p role="alert">{t(c.failure ? 'pickerError' : 'error')}</p>}
    </Surface>
  );
}
