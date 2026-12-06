/* Disposable Auth Emulator integration probe for CR-0040. */
const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
const { createRequire } = require('node:module');
const { resolve } = require('node:path');

const project = 'demo-fokuslah-cr0040';
const host = process.env.FIREBASE_AUTH_EMULATOR_HOST;
assert.equal(host, '127.0.0.1:29099');
assert.equal(process.env.GCLOUD_PROJECT, project);
assert.notEqual(process.env.NODE_ENV, 'production');
const fromApi = createRequire(resolve('apps/api/package.json'));
const { initializeApp, deleteApp } = fromApi('firebase-admin/app');
const { getAuth } = fromApi('firebase-admin/auth');
const { FirebaseBroker } = fromApi('./dist/modules/auth/firebase-broker');
const { FakeClock } = fromApi('./dist/common/clock/clock');
const adminApp = initializeApp({ projectId: project }, 'fokuslah-web-auth-emulator-' + project);
const admin = getAuth(adminApp);
const broker = new FirebaseBroker(
  {
    NODE_ENV: 'test',
    FIREBASE_AUTH_EMULATOR_HOST: host,
    FIREBASE_AUTH_PROJECT_ID: project,
    FEATURE_FIREBASE_AUTH: true,
    FEATURE_FIREBASE_MAILBOX_LINKING: true,
  },
  undefined,
  new FakeClock(),
);

async function check() {
  const email = `password-link-${randomUUID()}@example.test`;
  const password = 'FirstPassword-234!';
  const account = await admin.createUser({ email, emailVerified: true });
  const proof = { uid: account.uid, email, issuedAt: new Date(), password };
  assert.equal(await broker.attachMailboxPassword(proof), true);
  assert.equal(
    await broker.attachMailboxPassword({
      ...proof,
      issuedAt: new Date(),
      password: 'NeverOverwrite-789!',
    }),
    false,
  );
  const response = await fetch(
    `http://${host}/identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=demo-api-key`,
    {
      method: 'POST',
      redirect: 'error',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ email, password, returnSecureToken: true }),
    },
  );
  assert.equal(response.status, 200);
  const { idToken } = await response.json();
  const claims = await admin.verifyIdToken(idToken, true);
  assert.equal(claims.uid, account.uid);
  assert.equal(claims.firebase.sign_in_provider, 'password');
  console.log('Password setup kept the existing UID and refused to overwrite the first password.');
}

check()
  .catch(() => {
    console.error('CR-0040 Auth Emulator password check failed.');
    process.exitCode = 1;
  })
  .finally(() => deleteApp(adminApp));
