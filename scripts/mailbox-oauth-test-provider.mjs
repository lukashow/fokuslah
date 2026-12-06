// Node preload for the disposable browser smoke. No route or runtime feature accepts fixture proof.
import { generateKeyPairSync, sign } from 'node:crypto';
import assert from 'node:assert/strict';

assert.equal(process.env.FIREBASE_AUTH_PROJECT_ID, 'demo-fokuslah');
assert.equal(process.env.FIREBASE_AUTH_EMULATOR_HOST, '127.0.0.1:9099');
assert.equal(process.env.WEB_APP_URL, 'http://localhost:3000');
assert.equal(process.env.NODE_ENV, 'development');
assert.equal(process.env.MAILBOX_GOOGLE_CLIENT_SECRET, 'disposable-fixture-secret');
assert.equal(process.env.MAILBOX_GITHUB_CLIENT_SECRET, 'disposable-fixture-secret');

const google = 'https://oauth2.googleapis.com/token';
const github = 'https://github.com/login/oauth/access_token';
const { privateKey, publicKey } = generateKeyPairSync('rsa', { modulusLength: 2048 });
const jwk = { ...publicKey.export({ format: 'jwk' }), kid: 'fixture', alg: 'RS256', use: 'sig' };
const fetchOriginal = globalThis.fetch;
const accessTokens = new Map();
const encode = (data) => Buffer.from(JSON.stringify(data)).toString('base64url');
const decode = (data) => JSON.parse(Buffer.from(data, 'base64url').toString('utf8'));

globalThis.fetch = async (input, init) => {
  if (input === google || input === github) {
    const form = new URLSearchParams(init.body);
    const fixture = decode(form.get('code'));
    if (
      !/^cr0040-[a-z0-9-]+@example\.test$/.test(fixture.email) ||
      !/^\d{1,15}$/.test(fixture.subject) ||
      !/^[A-Za-z0-9_-]{43}$/.test(form.get('code_verifier') ?? '') ||
      form.get('client_secret') !== 'disposable-fixture-secret'
    )
      return Response.json({}, { status: 400 });
    const kind = input === google ? 'google' : 'github';
    if (
      form.get('redirect_uri') !==
      `http://localhost:3000/api/v1/auth/firebase/mailbox/callback/${kind}`
    )
      return Response.json({}, { status: 400 });
    if (input === github) {
      const token = 'fixture-' + fixture.subject;
      accessTokens.set(token, fixture);
      return Response.json({ access_token: token });
    }
    const now = Math.floor(Date.now() / 1000);
    const payload = encode({
      iss: 'https://accounts.google.com',
      aud: form.get('client_id'),
      nonce: fixture.nonce,
      iat: now,
      exp: now + 300,
      sub: fixture.subject,
      email: fixture.email,
      email_verified: true,
    });
    const unsigned = encode({ kid: jwk.kid, alg: 'RS256' }) + '.' + payload;
    return Response.json({
      id_token:
        unsigned +
        '.' +
        sign('RSA-SHA256', Buffer.from(unsigned), privateKey).toString('base64url'),
    });
  }
  if (input === 'https://www.googleapis.com/oauth2/v3/certs') return Response.json({ keys: [jwk] });
  if (typeof input === 'string' && input.startsWith('https://api.github.com/user')) {
    const fixture = accessTokens.get(new Headers(init.headers).get('Authorization')?.slice(7));
    if (!fixture) return Response.json({}, { status: 401 });
    return input.endsWith('/user')
      ? Response.json({ id: Number(fixture.subject) })
      : Response.json([{ email: fixture.email, verified: true, primary: true }]);
  }
  return fetchOriginal(input, init);
};
