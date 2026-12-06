'use client';

import { Fragment, useState, type FormEvent } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useFormatter, useNow, useTranslations } from 'next-intl';
import { APP_ROUTES } from '@fokuslah/shared';
import { FirebaseLinkMethodsSchema, UpdateMeSchema, type Me } from '@fokuslah/schemas';
import { Icon } from '@fokuslah/ui';
import { PageSkeleton, PillButton, Surface } from '@/components/design';
import { Link } from '@/i18n/navigation';
import { SettingsSection } from '@/components/layout/settings-section';
import { api } from '@/lib/api-client';
import { firebaseAccountLinkingEnabled } from '@/lib/firebase-auth-boundary';
import { useAuthStore } from '@/providers/auth-provider';
import { useMeQuery, useUpdateMeMutation } from './hooks';
import { PrivacySettings } from './privacy-settings';

const inputClass =
  'min-w-0 w-full rounded-control border border-border bg-background px-3 py-2 text-sm text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring';
const rowClass =
  'grid gap-2 border-t border-border py-4 sm:grid-cols-[minmax(0,1fr)_minmax(0,1.5fr)] sm:gap-6';

export function AccountSettings() {
  const t = useTranslations('settings.account');
  const me = useMeQuery();
  const owner = useAuthStore((state) => state.session?.userId);

  return (
    <SettingsSection title={t('title')} description={t('body')}>
      {me.isError ? (
        <Surface role="alert" className="flex flex-wrap items-center gap-3">
          <p>{t('loadError')}</p>
          <PillButton variant="outline" size="sm" onClick={() => void me.refetch()}>
            {t('retry')}
          </PillButton>
        </Surface>
      ) : me.data && me.data.id === owner ? (
        <Fragment key={me.data.id}>
          <AccountProfile user={me.data} />
          <AccountMethods user={me.data} />
        </Fragment>
      ) : (
        <PageSkeleton label={t('loading')} />
      )}
      <PrivacySettings />
    </SettingsSection>
  );
}

function AccountProfile({ user }: { user: Me }) {
  const t = useTranslations('settings.account');
  const fmt = useFormatter();
  const now = useNow();
  const mutation = useUpdateMeMutation();
  const [nameDraft, setNameDraft] = useState<string>();
  const [pronounsDraft, setPronounsDraft] = useState<string>();
  const [validation, setValidation] = useState<'name' | 'pronouns'>();
  const name = nameDraft ?? user.displayName;
  const pronouns = pronounsDraft ?? user.pronouns ?? '';
  const joined = user.createdAt ? new Date(user.createdAt) : undefined;
  const initials = user.displayName
    .trim()
    .split(/\s+/u)
    .slice(0, 2)
    .map((part) => Array.from(part)[0] ?? '')
    .join('');
  const dirty = name.trim() !== user.displayName || pronouns.trim() !== (user.pronouns ?? '');

  function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (mutation.isPending || !dirty) return;
    const nameChange = name.trim() !== user.displayName;
    const pronounsChange = pronouns.trim() !== (user.pronouns ?? '');
    const patch = UpdateMeSchema.safeParse({
      ...(nameChange ? { displayName: name.trim() } : {}),
      ...(pronounsChange ? { pronouns: pronouns.trim() || null } : {}),
    });
    if (!patch.success) {
      setValidation(
        patch.error.issues.some((issue) => issue.path[0] === 'displayName') ? 'name' : 'pronouns',
      );
      return;
    }
    setValidation(undefined);
    mutation.mutate(patch.data, {
      onSuccess: () => {
        setNameDraft(undefined);
        setPronounsDraft(undefined);
      },
    });
  }

  return (
    <Surface>
      <section aria-labelledby="account-profile-title">
        <div className="mb-4 flex items-center gap-3">
          <span
            aria-hidden="true"
            className="grid size-12 shrink-0 place-items-center rounded-full bg-muted font-semibold text-foreground"
          >
            {initials || <Icon name="user" className="size-5" />}
          </span>
          <div className="min-w-0">
            <h2 id="account-profile-title" className="text-lg font-medium">
              {t('profile')}
            </h2>
            <p className="break-all text-sm text-muted-foreground">{user.email}</p>
          </div>
        </div>
        <form onSubmit={save} noValidate>
          <div className={rowClass}>
            <label htmlFor="account-display-name" className="text-sm font-medium">
              {t('displayName')}
            </label>
            <input
              id="account-display-name"
              autoComplete="nickname"
              className={inputClass}
              value={name}
              disabled={mutation.isPending}
              aria-invalid={validation === 'name'}
              onChange={(event) => {
                setNameDraft(event.target.value);
                setValidation(undefined);
                mutation.reset();
              }}
            />
          </div>
          <div className={rowClass}>
            <div>
              <label htmlFor="account-pronouns" className="text-sm font-medium">
                {t('pronouns')}
              </label>
              <p id="account-pronouns-help" className="text-xs text-muted-foreground">
                {t('pronounsHelp')}
              </p>
            </div>
            <input
              id="account-pronouns"
              aria-describedby="account-pronouns-help"
              autoComplete="off"
              className={inputClass}
              value={pronouns}
              disabled={mutation.isPending}
              aria-invalid={validation === 'pronouns'}
              onChange={(event) => {
                setPronounsDraft(event.target.value);
                setValidation(undefined);
                mutation.reset();
              }}
            />
          </div>
          <div className={rowClass}>
            <span className="text-sm font-medium">{t('memberSince')}</span>
            {joined ? (
              <div className="text-sm">
                <time dateTime={user.createdAt}>
                  {fmt.dateTime(joined, { dateStyle: 'long', timeZone: user.preferences.timezone })}
                </time>
                <p className="text-xs text-muted-foreground">{fmt.relativeTime(joined, now)}</p>
              </div>
            ) : (
              <p className="text-sm text-muted-foreground">{t('unavailable')}</p>
            )}
          </div>
          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border pt-4">
            {validation || mutation.isError ? (
              <p role="alert" className="text-sm text-destructive">
                {t(
                  validation === 'name'
                    ? 'invalidName'
                    : validation === 'pronouns'
                      ? 'invalidPronouns'
                      : 'saveError',
                )}
              </p>
            ) : (
              <p role="status" className="text-sm text-muted-foreground">
                {mutation.isSuccess ? t('saved') : ''}
              </p>
            )}
            <PillButton type="submit" disabled={!dirty || mutation.isPending}>
              {t(mutation.isPending ? 'saving' : 'save')}
            </PillButton>
          </div>
        </form>
      </section>
    </Surface>
  );
}

const methods = [
  { value: 'google.com', label: 'google', icon: 'brand-google' },
  { value: 'github.com', label: 'github', icon: 'brand-github' },
  { value: 'password', label: 'emailPassword', icon: 'lock' },
] as const;

function AccountMethods({ user }: { user: Me }) {
  const t = useTranslations('settings.account');
  const enabled = firebaseAccountLinkingEnabled();
  const canLink = enabled && user.status === 'ACTIVE';
  const methodsQuery = useQuery({
    queryKey: ['users', 'sign-in-methods', user.id],
    enabled: canLink,
    queryFn: async () => {
      const { data, error } = await api.POST('/auth/firebase/linking/methods', {});
      if (error) throw error;
      return FirebaseLinkMethodsSchema.parse(data);
    },
  });
  const state = methodsQuery.data;
  const legacyPassword =
    state?.legacyPassword ?? (!user.firebaseSignIn || user.legacyPasswordSignIn === true);
  const uncertain = Boolean(state?.firebaseIdentity && state.methods.length === 0);

  return (
    <Surface>
      <section
        id="sign-in-methods"
        tabIndex={-1}
        aria-labelledby="account-methods-title"
        className="scroll-mt-6"
      >
        <h2 id="account-methods-title" className="mb-1 text-lg font-medium">
          {t('signInMethods')}
        </h2>
        <p className="mb-3 text-sm text-muted-foreground">
          {t(!enabled ? 'methodsDisabled' : 'methodsHelp')}
        </p>
        {canLink && methodsQuery.isPending ? (
          <p role="status" className="text-sm">
            {t('loading')}
          </p>
        ) : null}
        {canLink && methodsQuery.isError ? (
          <div role="alert" className="mb-3 flex flex-wrap items-center gap-3 text-sm">
            <p>{t('methodsError')}</p>
            <PillButton size="sm" variant="outline" onClick={() => void methodsQuery.refetch()}>
              {t('retry')}
            </PillButton>
          </div>
        ) : null}
        <ul className="divide-y divide-border">
          {methods.map(({ value, label, icon }) => {
            const connected =
              (value === 'password' && legacyPassword) || state?.methods.includes(value);
            const status = connected
              ? 'connected'
              : state
                ? uncertain
                  ? 'unconfirmed'
                  : 'notConnected'
                : 'unavailable';
            return (
              <li
                key={value}
                className="flex flex-wrap items-center justify-between gap-2 py-3 text-sm"
              >
                <span className="flex items-center gap-2 font-medium">
                  <Icon name={icon} className="size-4" />
                  {t(label)}
                </span>
                <span className="flex flex-wrap items-center gap-3">
                  <span className="text-muted-foreground">{t(status)}</span>
                  {canLink && state && !connected && !methodsQuery.isError ? (
                    <Link
                      prefetch={false}
                      className="font-medium underline underline-offset-4"
                      href={{ pathname: APP_ROUTES.LOGIN, query: { link: '1', method: value } }}
                    >
                      {t('connectMethod', { method: t(label) })}
                    </Link>
                  ) : null}
                </span>
              </li>
            );
          })}
        </ul>
      </section>
    </Surface>
  );
}
