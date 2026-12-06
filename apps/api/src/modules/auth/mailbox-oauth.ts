import { createHash, createPublicKey, verify } from 'node:crypto';
import { z } from 'zod';
import { AUTH_FIREBASE_REAUTH_SECONDS } from '@fokuslah/shared';
import type Redis from 'ioredis';
import { generateToken, hashToken } from './auth-token.service';
import { readVerifiedGitHubIdentity } from './github-email-proof';

type Method = 'google.com' | 'github.com';
type Client = { id: string; secret: string };
const opaque = z.string().regex(/^[A-Za-z0-9_-]{43}$/);
const attemptSchema = z.strictObject({
  method: z.enum(['google.com', 'github.com']),
  verifier: opaque,
  nonce: opaque,
});
const providers = {
  'google.com': {
    authorize: 'https://accounts.google.com/o/oauth2/v2/auth',
    exchange: 'https://oauth2.googleapis.com/token',
    scope: 'openid email',
  },
  'github.com': {
    authorize: 'https://github.com/login/oauth/authorize',
    exchange: 'https://github.com/login/oauth/access_token',
    scope: 'user:email',
  },
};

function stateKey(
  state: string,
  browser: string,
  method: Method,
  clientId: string,
  redirectUri: string,
) {
  return (
    'fokuslah:mailbox-oauth:' +
    hashToken(JSON.stringify([state, browser, method, clientId, redirectUri]))
  );
}

export async function beginMailboxOAuth(
  redis: Pick<Redis, 'set'>,
  method: Method,
  browser: string,
  clientId: string,
  redirectUri: string,
) {
  const state = generateToken();
  const attempt = { method, verifier: generateToken(), nonce: generateToken() };
  await redis.set(
    stateKey(state, opaque.parse(browser), method, clientId, redirectUri),
    JSON.stringify(attempt),
    'EX',
    AUTH_FIREBASE_REAUTH_SECONDS,
  );
  const provider = providers[method];
  const url = new URL(provider.authorize);
  url.search = new URLSearchParams({
    state,
    client_id: clientId,
    response_type: 'code',
    redirect_uri: redirectUri,
    scope: provider.scope,
    code_challenge_method: 'S256',
    code_challenge: createHash('sha256').update(attempt.verifier).digest('base64url'),
    ...(method === 'google.com' ? { nonce: attempt.nonce, prompt: 'select_account' } : {}),
  }).toString();
  return url.href;
}

const googleHeader = z.object({ alg: z.literal('RS256'), kid: z.string().min(1).max(128) });
const googleKeys = z.object({
  keys: z
    .array(
      z.object({
        kid: z.string(),
        kty: z.literal('RSA'),
        n: z.string(),
        e: z.string(),
        alg: z.literal('RS256'),
        use: z.literal('sig'),
      }),
    )
    .max(20),
});
const googleClaims = z.object({
  iss: z.enum(['accounts.google.com', 'https://accounts.google.com']),
  aud: z.string(),
  azp: z.string().optional(),
  nonce: opaque,
  iat: z.number().int(),
  exp: z.number().int(),
  sub: z.string().min(1).max(256),
  email: z.email().max(254),
  email_verified: z.literal(true),
});
const decode = (part: string): unknown =>
  JSON.parse(Buffer.from(part, 'base64url').toString('utf8'));

async function readGoogleIdentity(token: string, clientId: string, nonce: string, now: Date) {
  const [headerPart, payload, signature, extra] = token.split('.');
  if (
    !headerPart ||
    !payload ||
    !signature ||
    extra !== undefined ||
    !/^[\w-]+\.[\w-]+\.[\w-]+$/u.test(token)
  )
    return undefined;
  const header = googleHeader.parse(decode(headerPart));
  const response = await fetch('https://www.googleapis.com/oauth2/v3/certs', {
    redirect: 'error',
    signal: AbortSignal.timeout(3000),
  });
  if (!response.ok) return undefined;
  const keys = googleKeys.parse(await response.json()).keys.filter((key) => key.kid === header.kid);
  const jwk = keys.length === 1 ? keys[0] : undefined;
  if (
    !jwk ||
    !verify(
      'RSA-SHA256',
      Buffer.from(`${headerPart}.${payload}`),
      createPublicKey({ format: 'jwk', key: jwk }),
      Buffer.from(signature, 'base64url'),
    )
  )
    return undefined;
  const claims = googleClaims.parse(decode(payload));
  const seconds = Math.floor(+now / 1000);
  if (
    claims.aud !== clientId ||
    (claims.azp !== undefined && claims.azp !== clientId) ||
    claims.nonce !== nonce ||
    claims.exp <= seconds ||
    claims.iat > seconds ||
    seconds - claims.iat >= AUTH_FIREBASE_REAUTH_SECONDS
  )
    return undefined;
  return { subject: claims.sub, email: claims.email.trim().toLowerCase() };
}

export async function finishMailboxOAuth(
  redis: Pick<Redis, 'getdel'>,
  input: { method: Method; browser: string; state: string; code?: string },
  client: Client,
  redirectUri: string,
  now: Date,
) {
  const { method, browser, state, code } = input;
  if (!opaque.safeParse(browser).success || !opaque.safeParse(state).success) return undefined;
  const raw = await redis.getdel(stateKey(state, browser, method, client.id, redirectUri));
  if (!raw || !code || code.length > 2048) return undefined;
  try {
    const attempt = attemptSchema.parse(JSON.parse(raw));
    if (attempt.method !== method) return undefined;
    const response = await fetch(providers[method].exchange, {
      method: 'POST',
      redirect: 'error',
      signal: AbortSignal.timeout(3000),
      headers: { Accept: 'application/json' },
      body: new URLSearchParams({
        code,
        client_id: client.id,
        client_secret: client.secret,
        redirect_uri: redirectUri,
        grant_type: 'authorization_code',
        code_verifier: attempt.verifier,
      }),
    });
    if (!response.ok) return undefined;
    const tokens: unknown = await response.json();
    const identity =
      method === 'github.com'
        ? await readVerifiedGitHubIdentity(
            z.object({ access_token: z.string() }).parse(tokens).access_token,
          )
        : await readGoogleIdentity(
            z.object({ id_token: z.string().max(8192) }).parse(tokens).id_token,
            client.id,
            attempt.nonce,
            now,
          );
    return identity ? { ...identity, method } : undefined;
  } catch {
    // Never expose or log provider responses or credentials.
    return undefined;
  }
}
