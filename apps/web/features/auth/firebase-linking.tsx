'use client';

import { useEffect, useRef, useState } from 'react';
import { useLocale, useTranslations } from 'next-intl';
import { APP_ROUTES, AUTH_FIREBASE_REAUTH_SECONDS, hasUsableGitHubEmail } from '@fokuslah/shared';
import {
  FirebaseLinkMethodsSchema,
  FirebaseLinkAttemptSchema,
  RegisterSchema,
  type FirebaseLinkMethod,
} from '@fokuslah/schemas';
import { z } from 'zod';
import { api } from '@/lib/api-client';
import {
  AUTH_LINKING_REFRESH_CHANNEL,
  firebaseAuthEmulatorUrl,
} from '@/lib/firebase-auth-boundary';
import { Link } from '@/i18n/navigation';
import { useAuthStore } from '@/providers/auth-provider';
import { PillButton } from '@/components/design';
import { pillButtonClasses } from '@/components/design/pill-button';
import { authActionClass } from './auth-action-styles';
import { AuthErrorAlert } from './auth-error-alert';
import { AuthPasswordInput, authInputClass } from './auth-password-input';
import { AuthProgress } from './auth-progress';
import type { FirebaseUser } from './firebase-client';
import { authErrorCode } from './hooks';

const loadSdk = () => import('./firebase-client');
const methods = ['google.com', 'github.com', 'password'] as const;
const accountMethodsUrl = APP_ROUTES.SETTINGS_ACCOUNT + '#sign-in-methods';
type Client = Awaited<ReturnType<typeof loadSdk>>;
type Result = Awaited<ReturnType<Client['sdk']['signInWithPopup']>>;
type Methods = z.infer<typeof FirebaseLinkMethodsSchema>;
type Proof =
  | { kind: 'SESSION' }
  | { kind: 'LEGACY'; password: string }
  | { kind: 'FIREBASE'; idToken: string; githubAccessToken?: string };

function linkErrorCode(error: unknown): string {
  const fallback =
    typeof error === 'object' && error !== null && 'code' in error && typeof error.code === 'string'
      ? error.code
      : '';
  return authErrorCode(error, fallback);
}

function linkProblem(code: string): 'failed' | 'conflict' | 'expired' {
  if (code === 'AUTH_TOKEN_INVALID') return 'expired';
  if (
    code === 'AUTH_LINK_CONFLICT' ||
    code === 'auth/credential-already-in-use' ||
    code === 'auth/account-exists-with-different-credential'
  )
    return 'conflict';
  return 'failed';
}

function provider(client: Client, method: 'google.com' | 'github.com') {
  if (method === 'github.com') {
    const github = new client.sdk.GithubAuthProvider();
    github.addScope('user:email');
    return github;
  }
  const google = new client.sdk.GoogleAuthProvider();
  google.setCustomParameters({ prompt: 'select_account' });
  return google;
}

async function proof(
  client: Client,
  result: Result,
  method: FirebaseLinkMethod,
  priorGitHubToken?: string,
) {
  // Non-GitHub OAuth results can also carry an access token. It is not GitHub proof.
  // Emulator credentials are synthetic; the broker still verifies the ID token.
  const githubAccessToken =
    method === 'github.com' && !firebaseAuthEmulatorUrl()
      ? (client.sdk.GithubAuthProvider.credentialFromResult(result)?.accessToken ?? priorGitHubToken)
      : undefined;
  return {
    idToken: await result.user.getIdToken(true),
    ...(githubAccessToken ? { githubAccessToken } : {}),
  };
}

async function clearProviderSession(client: Client) {
  client.clearReturnedUser();
  const auth = await client.openFirebase();
  await client.sdk.signOut(auth);
}

const redirectKey = 'fk_link_redirect';
const redirectSchema = FirebaseLinkAttemptSchema.extend({
  owner: z.uuid(),
  target: z.enum(['google.com', 'github.com']),
  startedAt: z.number().int(),
});

function takeLinkReturn(owner: string, requested: string | null | undefined) {
  const raw = sessionStorage.getItem(redirectKey);
  if (!raw) return;
  sessionStorage.removeItem(redirectKey);
  const value = redirectSchema.parse(JSON.parse(raw));
  const age = Date.now() - value.startedAt;
  if (
    value.owner !== owner ||
    value.target !== requested ||
    age < 0 ||
    age >= AUTH_FIREBASE_REAUTH_SECONDS * 1000
  )
    throw new Error('Stale link');
  return value;
}

async function startLegacyRedirect(
  owner: string,
  target: 'google.com' | 'github.com',
  original: Proof,
  current: () => boolean,
) {
  const { data, error } = await api.POST('/auth/firebase/linking/start', {
    body: { method: target, original },
  });
  if (!current()) return;
  if (error || !data) throw error ?? new Error('Missing link attempt');
  const client = await loadSdk();
  const auth = await client.openFirebase();
  if (!current()) return;
  sessionStorage.setItem(
    redirectKey,
    JSON.stringify({ owner, target, attempt: data.attempt, startedAt: Date.now() }),
  );
  try {
    // Admin linking always requests GitHub email proof in production.
    await client.sdk.signInWithRedirect(auth, provider(client, target));
  } catch (error) {
    sessionStorage.removeItem(redirectKey);
    await clearProviderSession(client);
    throw error;
  }
}

export function FirebaseLinking({ requestedMethod }: { requestedMethod?: string | null }) {
  const t = useTranslations('auth.linking');
  const locale = useLocale();
  const accountHref = `/${locale}${accountMethodsUrl}`;
  const backToAccount = useRef<HTMLAnchorElement>(null);
  const directMethod = methods.find((method) => method === requestedMethod);
  const direct = directMethod !== undefined;
  const restored = useAuthStore(({ restored }) => restored);
  const owner = useAuthStore(({ session }) => session?.userId);
  const [state, setState] = useState<Methods>();
  const [target, setTarget] = useState<FirebaseLinkMethod>('github.com');
  const [original, setOriginal] = useState<FirebaseLinkMethod>('password');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [attempt, setAttempt] = useState('');
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  const [problem, setProblem] = useState<'failed' | 'conflict' | 'expired' | 'passwordPolicy'>();
  // Retrying an already-attached upstream method still starts a new local attempt.
  const [retryMethod, setRetryMethod] = useState<FirebaseLinkMethod>();
  const retryExisting = retryMethod === target;
  const attemptedSessionProof = useRef(false);
  const originalUser = useRef<FirebaseUser | undefined>(undefined);
  const clientUsed = useRef<Client | undefined>(undefined);
  const active = useRef<object | undefined>(undefined);
  const sending = useRef(false);

  useEffect(() => {
    const id = {};
    active.current = id;
    if (restored && !owner && sessionStorage.getItem(redirectKey) !== null) {
      sessionStorage.removeItem(redirectKey);
      void loadSdk()
        .then(clearProviderSession)
        .catch(() => undefined);
    }
    if (restored && owner) {
      let pendingReturn = sessionStorage.getItem(redirectKey) !== null;
      void (async () => {
        const { data: body, error } = await api.POST('/auth/firebase/linking/methods', {});
        const parsed = FirebaseLinkMethodsSchema.safeParse(body);
        if (active.current !== id) return;
        if (error || !parsed.success) {
          throw error ?? new Error('Missing sign-in methods');
        }
        const data = parsed.data;
        setState(data);
        const choices = methods.filter(
          (method) =>
            !data.methods.includes(method) && !(method === 'password' && data.legacyPassword),
        );
        const choice =
          choices.find((method) => method === requestedMethod) ??
          (choices.includes('github.com') ? 'github.com' : choices[0]);
        if (choice) setTarget(choice);
        const knownOriginal = data.currentMethod ?? data.methods[0];
        if (knownOriginal) setOriginal(knownOriginal);

        const current = () => active.current === id;
        const returned = takeLinkReturn(owner, requestedMethod);
        if (returned) {
          setBusy(true);
          const client = await loadSdk();
          pendingReturn = false;
          try {
            if (!current()) return;
            const result = await client.returnedUser();
            if (!current()) return;
            if (!result) {
              setProblem('expired');
              return;
            }
            if (result.providerId !== returned.target)
              throw new Error('Unexpected provider result');
            if (returned.target === 'github.com' && !hasUsableGitHubEmail(result.user.email))
              throw new Error('Unreachable GitHub email');
            const candidate = await proof(client, result, returned.target);
            if (!current()) return;
            const { error: linkError } = await api.POST('/auth/firebase/linking/complete', {
              body: { attempt: returned.attempt, ...candidate },
            });
            if (linkError) throw linkError;
          } finally {
            await clearProviderSession(client);
            if (current()) setBusy(false);
          }
          if (current()) setDone(true);
        } else if (
          !attemptedSessionProof.current &&
          data.canUseSessionProof &&
          (requestedMethod === 'google.com' || requestedMethod === 'github.com') &&
          choices.includes(requestedMethod)
        ) {
          attemptedSessionProof.current = true;
          setBusy(true);
          try {
            await startLegacyRedirect(owner, requestedMethod, { kind: 'SESSION' }, current);
          } catch {
            if (current()) {
              setState({ ...data, canUseSessionProof: undefined });
              setBusy(false);
            }
          }
        }
      })().catch(async (error: unknown) => {
        if (pendingReturn && active.current === id) {
          sessionStorage.removeItem(redirectKey);
          await loadSdk()
            .then(clearProviderSession)
            .catch(() => undefined);
        }
        if (active.current === id) {
          setBusy(false);
          setProblem(linkProblem(linkErrorCode(error)));
        }
      });
    }
    return () => {
      active.current = undefined;
      originalUser.current = undefined;
      const client = clientUsed.current;
      clientUsed.current = undefined;
      if (client) void clearProviderSession(client).catch(() => undefined);
    };
  }, [restored, owner, requestedMethod]);

  useEffect(() => {
    if (!direct || !done || busy) return;
    if (typeof BroadcastChannel === 'function') {
      const channel = new BroadcastChannel(AUTH_LINKING_REFRESH_CHANNEL);
      channel.postMessage('refresh');
      channel.close();
    }
    // Script-opened windows close; a manually opened link returns here instead.
    window.close();
    const fallback = window.setTimeout(() => backToAccount.current?.click(), 150);
    return () => window.clearTimeout(fallback);
  }, [accountHref, busy, direct, done]);

  async function clearAttempt(current: () => boolean) {
    if (!current()) return;
    const client = clientUsed.current;
    clientUsed.current = undefined;
    originalUser.current = undefined;
    sessionStorage.removeItem(redirectKey);
    setAttempt('');
    setPassword('');
    if (client) await clearProviderSession(client);
  }

  async function run(action: (current: () => boolean) => Promise<void>) {
    const id = active.current;
    if (!owner || !id || sending.current) return;
    const current = () => active.current === id;
    sending.current = true;
    setBusy(true);
    setProblem(undefined);
    try {
      await action(current);
    } catch (err) {
      if (!current()) return;
      const code = linkErrorCode(err);
      try {
        await clearAttempt(current);
      } catch {
        if (current()) setProblem('failed');
        return;
      }
      if (!current()) return;
      setRetryMethod(code === 'auth/provider-already-linked' ? target : undefined);
      setProblem(linkProblem(code));
    } finally {
      sending.current = false;
      if (current()) setBusy(false);
    }
  }

  async function start(current: () => boolean) {
    if (!state) return;
    let verified: Proof;
    if (!state.firebaseIdentity) {
      verified = { kind: 'LEGACY', password };
      if (
        owner &&
        requestedMethod === target &&
        (target === 'google.com' || target === 'github.com')
      ) {
        await startLegacyRedirect(owner, target, verified, current);
        return;
      }
    } else {
      const client = await loadSdk();
      if (!current()) return;
      clientUsed.current = client;
      const auth = await client.openFirebase();
      if (!current()) return;
      const result =
        original === 'password'
          ? await client.sdk.signInWithEmailAndPassword(auth, email, password)
          : await client.sdk.signInWithPopup(auth, provider(client, original));
      if (!current()) {
        await client.sdk.signOut(auth);
        return;
      }
      originalUser.current = result.user;
      verified = { kind: 'FIREBASE', ...(await proof(client, result, original)) };
    }
    if (!current()) return;
    const { data, error } = await api.POST('/auth/firebase/linking/start', {
      body: { method: target, original: verified },
    });
    if (!current()) return;
    setPassword('');
    if (error || !data) throw error ?? new Error('Missing link attempt');
    setAttempt(data.attempt);
  }

  async function complete(current: () => boolean) {
    const client = await loadSdk();
    if (!current()) return;
    clientUsed.current = client;
    const auth = await client.openFirebase();
    if (!current()) return;
    const user = originalUser.current;
    let result: Result;
    let githubAccessToken: string | undefined;
    if (target === 'password') {
      const address = user?.email;
      if (!user || !address) throw new Error('Original sign-in required');
      if (!RegisterSchema.shape.password.safeParse(password).success) {
        setProblem('passwordPolicy');
        return;
      }
      if (!retryExisting)
        await client.sdk.linkWithCredential(
          user,
          client.sdk.EmailAuthProvider.credential(address, password),
        );
      if (!current()) {
        await client.sdk.signOut(auth);
        return;
      }
      result = await client.sdk.signInWithEmailAndPassword(auth, address, password);
    } else if (
      !user ||
      retryExisting ||
      (firebaseAuthEmulatorUrl() && user.providerData?.some(({ providerId }) => providerId === target))
    ) {
      // An interrupted local attempt may already have attached the provider upstream.
      // The API still verifies the target proof against the original attempt's UID.
      result = await client.sdk.signInWithPopup(auth, provider(client, target));
    } else {
      const linked = await client.sdk.linkWithPopup(user, provider(client, target));
      if (!current()) {
        await client.sdk.signOut(auth);
        return;
      }
      if (firebaseAuthEmulatorUrl()) {
        // The emulator issues a token on link but cannot replay its synthetic OAuth credential.
        result = linked;
      } else {
        const credential =
          target === 'google.com'
            ? client.sdk.GoogleAuthProvider.credentialFromResult(linked)
            : client.sdk.GithubAuthProvider.credentialFromResult(linked);
        if (!credential) throw new Error('Missing provider proof');
        if (target === 'github.com') githubAccessToken = credential.accessToken;
        result = await client.sdk.signInWithCredential(auth, credential);
      }
    }
    if (!current()) {
      await client.sdk.signOut(auth);
      return;
    }
    if (target === 'github.com' && !hasUsableGitHubEmail(result.user.email))
      throw new Error('No reachable verified email');
    const body = { attempt, ...(await proof(client, result, target, githubAccessToken)) };
    if (!current()) return;
    const { error } = await api.POST('/auth/firebase/linking/complete', { body });
    if (!current()) return;
    if (error) throw error;
    await clearAttempt(current);
    if (current()) setDone(true);
  }

  const available = state
    ? methods.filter(
        (method) =>
          !state.methods.includes(method) && !(method === 'password' && state.legacyPassword),
      )
    : [];
  const methodLabel = (method: FirebaseLinkMethod) =>
    t(method === 'google.com' ? 'google' : method === 'github.com' ? 'github' : 'password');
  const directAlreadyConnected = !!(directMethod && state && !available.includes(directMethod));
  const needsOriginalProof =
    direct && owner && state && !attempt && !done && !directAlreadyConnected;
  const originalChoices = state?.methods.length
    ? state.methods
    : direct && state?.currentMethod
      ? [state.currentMethod]
      : methods;
  const showOriginalPicker =
    !direct || originalChoices.length !== 1 || originalChoices[0] !== original;
  const directActionClass = direct ? authActionClass : undefined;
  if (direct && !problem && (!restored || (owner && (!state || busy || done)))) {
    return (
      <section className="mx-auto w-full max-w-[420px]">
        <AuthProgress label={done ? t('connectedReturning') : t('connecting')} />
        {done ? (
          <a ref={backToAccount} href={accountHref} hidden>
            {t('back')}
          </a>
        ) : null}
      </section>
    );
  }
  return (
    <section
      className={
        direct
          ? 'mx-auto grid w-full max-w-[420px] gap-5 rounded-2xl border border-border bg-card p-5 sm:p-6'
          : 'mx-auto grid w-full max-w-[420px] gap-5'
      }
    >
      <header className="grid gap-2 text-center">
        {directMethod ? (
          <>
            <h1 className="text-xl font-semibold">
              {needsOriginalProof
                ? t('prove')
                : t('connect', { method: methodLabel(directMethod) })}
            </h1>
            {needsOriginalProof ? (
              <p className="text-sm text-muted-foreground">
                {t('connect', { method: methodLabel(directMethod) })}
              </p>
            ) : null}
          </>
        ) : (
          <>
            <h1 className="text-3xl font-semibold">{t('title')}</h1>
            <p className="text-muted-foreground">{t('description')}</p>
          </>
        )}
      </header>
      {problem ? <AuthErrorAlert>{t(problem)}</AuthErrorAlert> : null}
      {!restored || (owner && !state && !problem) ? <p role="status">{t('loading')}</p> : null}
      {restored && !owner ? (
        <p>
          <Link className="underline" href={APP_ROUTES.LOGIN}>
            {t('signInFirst')}
          </Link>
        </p>
      ) : null}
      {done ? <p role="status">{t('success', { method: methodLabel(target) })}</p> : null}
      {state && owner && !done ? (
        directMethod && directAlreadyConnected ? (
          <p role="status" className="text-center text-sm text-muted-foreground">
            {t('success', { method: methodLabel(directMethod) })}
          </p>
        ) : available.length === 0 ? (
          <p>{t('allLinked')}</p>
        ) : (
          <form
            className="grid gap-4"
            onSubmit={(event) => {
              event.preventDefault();
              void run(attempt ? complete : start);
            }}
          >
            {attempt ? (
              <>
                <p>{t('finish', { method: methodLabel(target) })}</p>
                {target === 'password' ? (
                  <AuthPasswordInput
                    label={t('newPassword')}
                    autoComplete="new-password"
                    required
                    value={password}
                    onChange={(event) => setPassword(event.target.value)}
                  />
                ) : null}
                <PillButton type="submit" className={directActionClass} disabled={busy}>
                  {retryExisting ? t('verifyAgain') : t('connect', { method: methodLabel(target) })}
                </PillButton>
              </>
            ) : (
              <>
                {!direct ? (
                  <label className="grid gap-2">
                    {t('newMethod')}
                    <select
                      className={authInputClass}
                      value={target}
                      disabled={busy}
                      onChange={(event) => {
                        const value = available.find((item) => item === event.target.value);
                        if (value) setTarget(value);
                      }}
                    >
                      {available.map((item) => (
                        <option key={item} value={item}>
                          {methodLabel(item)}
                        </option>
                      ))}
                    </select>
                  </label>
                ) : null}
                {state.firebaseIdentity && showOriginalPicker ? (
                  <label className="grid gap-2">
                    {t('originalMethod')}
                    <select
                      className={authInputClass}
                      value={original}
                      disabled={busy}
                      onChange={(event) => {
                        const value = methods.find((item) => item === event.target.value);
                        if (value) setOriginal(value);
                      }}
                    >
                      {originalChoices.map((item) => (
                        <option key={item} value={item}>
                          {methodLabel(item)}
                        </option>
                      ))}
                    </select>
                  </label>
                ) : state.firebaseIdentity && direct && original !== 'password' ? (
                  <p className="flex flex-wrap justify-center gap-2 text-sm text-muted-foreground">
                    <span>{t('originalMethod')}</span>
                    <span className="font-medium text-foreground">{methodLabel(original)}</span>
                  </p>
                ) : null}
                {state.firebaseIdentity && original === 'password' ? (
                  <label className="grid gap-2">
                    {t('email')}
                    <input
                      type="email"
                      autoComplete="username"
                      required
                      className={authInputClass}
                      value={email}
                      onChange={(event) => setEmail(event.target.value)}
                    />
                  </label>
                ) : null}
                {!state.firebaseIdentity || original === 'password' ? (
                  <AuthPasswordInput
                    label={t('originalPassword')}
                    autoComplete="current-password"
                    required
                    value={password}
                    onChange={(event) => setPassword(event.target.value)}
                  />
                ) : null}
                <PillButton type="submit" className={directActionClass} disabled={busy}>
                  {t('prove')}
                </PillButton>
              </>
            )}
            {busy ? <p role="status">{t('working')}</p> : null}
          </form>
        )
      ) : null}
      <a
        className={pillButtonClasses({
          variant: 'outline',
          size: 'sm',
          className: 'mx-auto rounded-lg',
        })}
        href={accountHref}
      >
        {t('back')}
      </a>
    </section>
  );
}
