'use client';

import { useEffect, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { useLocale, useTranslations } from 'next-intl';
import { useQuery } from '@tanstack/react-query';
import { APP_ROUTES } from '@fokuslah/shared';
import { Icon } from '@fokuslah/ui';
import { PillButton } from '@/components/design';
import { api } from '@/lib/api-client';
import { useAuthStore } from '@/providers/auth-provider';
import { useRouter } from '@/i18n/navigation';
import { AuthErrorAlert } from './auth-error-alert';
import { authErrorCode, useLogoutMutation } from './hooks';

const PKCE_CHALLENGE_PATTERN = /^[A-Za-z0-9_-]{43,128}$/;
const STATE_PATTERN = /^[A-Za-z0-9_-]{16,128}$/;

export function AndroidHandoffPanel() {
  const t = useTranslations('auth.androidHandoff');
  const tError = useTranslations('errors');
  const locale = useLocale();
  const router = useRouter();
  const params = useSearchParams();
  const session = useAuthStore((state) => state.session);
  const restored = useAuthStore((state) => state.restored);
  const logout = useLogoutMutation();

  const codeChallenge = params.get('code_challenge') ?? '';
  const state = params.get('state') ?? '';
  const validParams = PKCE_CHALLENGE_PATTERN.test(codeChallenge) && STATE_PATTERN.test(state);

  const [issuing, setIssuing] = useState(false);
  const [issueError, setIssueError] = useState<string | null>(null);
  const [callbackUrl, setCallbackUrl] = useState<string | null>(null);

  const handoffPath = `/${locale}/android-handoff?code_challenge=${encodeURIComponent(codeChallenge)}&state=${encodeURIComponent(state)}`;
  const loginHref = `${APP_ROUTES.LOGIN}?next=${encodeURIComponent(handoffPath)}`;

  useEffect(() => {
    if (!validParams || !restored || session) return;
    router.replace(loginHref);
  }, [validParams, restored, session, router, loginHref]);

  const meQuery = useQuery({
    queryKey: ['auth', 'android-handoff-me', session?.userId],
    enabled: validParams && restored && Boolean(session),
    queryFn: async () => {
      const { data, error } = await api.GET('/users/me');
      if (error || !data) throw error ?? new Error('Could not load account.');
      return data;
    },
  });

  useEffect(() => {
    const me = meQuery.data;
    if (!me) return;
    if (me.status === 'PENDING_VERIFICATION') {
      router.replace(APP_ROUTES.VERIFY_EMAIL_PENDING);
    } else if (me.status === 'PENDING_DELETION') {
      router.replace(APP_ROUTES.SETTINGS_PRIVACY);
    }
  }, [meQuery.data, router]);

  if (!validParams) {
    return (
      <div className="flex w-full flex-col gap-5">
        <header className="flex flex-col gap-2 text-center">
          <p className="text-xs font-medium tracking-wide text-muted-foreground">{t('eyebrow')}</p>
          <h1 className="text-3xl font-normal leading-tight tracking-tight text-ink dark:text-white">
            {t('invalidTitle')}
          </h1>
          <p className="text-sm leading-relaxed text-muted-foreground">{t('invalidBody')}</p>
        </header>
      </div>
    );
  }

  if (!restored || !session || meQuery.isLoading) {
    return (
      <div className="flex w-full flex-col gap-3 text-center">
        <p className="text-xs font-medium tracking-wide text-muted-foreground">{t('eyebrow')}</p>
        <h1 className="text-3xl font-normal leading-tight tracking-tight text-ink dark:text-white">
          {t('loadingTitle')}
        </h1>
        <p className="text-sm text-muted-foreground">{t('loadingBody')}</p>
      </div>
    );
  }

  const me = meQuery.data;

  async function handleAuthorize() {
    if (issuing) return;
    setIssuing(true);
    setIssueError(null);
    try {
      const { data, error } = await api.POST('/auth/handoff/issue', {
        body: { codeChallenge, clientType: 'ANDROID' },
      });
      if (error || !data) {
        setIssueError(authErrorCode(error, 'GENERIC'));
        return;
      }
      const deepLink = `fokuslah://auth-callback?code=${encodeURIComponent(data.code)}&state=${encodeURIComponent(state)}`;
      setCallbackUrl(deepLink);
      window.location.assign(deepLink);
    } catch (error) {
      setIssueError(authErrorCode(error, 'GENERIC'));
    } finally {
      setIssuing(false);
    }
  }

  async function handleSwitchAccount() {
    setCallbackUrl(null);
    setIssueError(null);
    try {
      await logout.mutateAsync();
    } catch {
      // Clear local session even if server logout fails.
    }
    router.replace(loginHref);
  }

  return (
    <div className="flex w-full flex-col gap-6">
      <header className="flex flex-col gap-2 text-center">
        <p className="text-xs font-medium tracking-wide text-muted-foreground">{t('eyebrow')}</p>
        <h1 className="text-3xl font-normal leading-tight tracking-tight text-ink dark:text-white sm:text-[38px]">
          {t('title')}
        </h1>
        <p className="text-sm leading-relaxed text-muted-foreground">{t('body')}</p>
      </header>

      {me ? (
        <div className="flex items-center gap-3 rounded-[22px] border border-border/70 bg-white/80 px-4 py-3.5 dark:bg-white/5">
          <span
            aria-hidden="true"
            className="grid size-10 shrink-0 place-items-center rounded-full bg-lavender text-ink"
          >
            <Icon name="device-mobile" className="size-5" />
          </span>
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-semibold text-ink dark:text-white">
              {me.displayName}
            </p>
            <p className="truncate text-xs text-muted-foreground">{me.email}</p>
          </div>
        </div>
      ) : null}

      {meQuery.isError ? <AuthErrorAlert>{t('loadAccountError')}</AuthErrorAlert> : null}
      {issueError ? <AuthErrorAlert>{tError(issueError)}</AuthErrorAlert> : null}

      {callbackUrl ? (
        <div className="flex flex-col gap-3 rounded-[24px] border border-border/70 bg-sage/50 p-4 text-center dark:bg-sage/15">
          <p className="text-sm font-medium text-ink dark:text-white">{t('returningTitle')}</p>
          <p className="text-xs text-muted-foreground">{t('returningBody')}</p>
          <a
            href={callbackUrl}
            className="inline-flex items-center justify-center gap-2 rounded-full bg-ink px-5 py-3 text-sm font-medium text-white transition hover:opacity-90 dark:bg-white dark:text-ink"
          >
            <Icon name="external-link" className="size-4" />
            {t('openAppButton')}
          </a>
        </div>
      ) : (
        <PillButton
          type="button"
          className="w-full justify-center py-3 text-sm"
          disabled={issuing || !me}
          onClick={() => void handleAuthorize()}
        >
          {issuing ? t('authorizing') : t('continueButton')}
        </PillButton>
      )}

      <button
        type="button"
        onClick={() => void handleSwitchAccount()}
        disabled={issuing || logout.isPending}
        className="text-center text-sm font-medium text-muted-foreground underline-offset-2 transition hover:text-ink hover:underline dark:hover:text-white"
      >
        {t('switchAccount')}
      </button>
    </div>
  );
}
