/** Imported dynamically from the isolated auth documents only. */
import { initializeApp, getApps } from 'firebase/app';
import * as sdk from 'firebase/auth';
import { firebaseAuthEmulatorUrl, isFirebaseAuthDemoProject } from '@/lib/firebase-auth-boundary';

const appName = 'fokuslah-web-auth';
let opened: Promise<ReturnType<typeof sdk.getAuth>> | undefined;
let redirectResult: ReturnType<typeof sdk.getRedirectResult> | undefined;

export function openFirebase() {
  return (opened ??= (async () => {
    const emulatorUrl = firebaseAuthEmulatorUrl();
    if (isFirebaseAuthDemoProject() && !emulatorUrl)
      throw new Error('Demo Firebase Auth requires a local emulator');
    const app =
      getApps().find((entry) => entry.name === appName) ??
      initializeApp(
        {
          apiKey: process.env.NEXT_PUBLIC_FIREBASE_API_KEY,
          projectId: process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID,
          appId: process.env.NEXT_PUBLIC_FIREBASE_APP_ID,
          authDomain: window.location.host,
        },
        appName,
      );
    const auth = sdk.getAuth(app);
    // The Auth instance survives module re-evaluation in Next development.
    if (emulatorUrl && !auth.emulatorConfig)
      sdk.connectAuthEmulator(auth, emulatorUrl, { disableWarnings: true });
    await sdk.setPersistence(auth, sdk.browserSessionPersistence);
    auth.useDeviceLanguage();
    return auth;
  })());
}

export async function returnedUser() {
  const auth = await openFirebase();
  redirectResult ??= sdk.getRedirectResult(auth);
  return redirectResult;
}

export function clearReturnedUser() {
  // Release the cached UserCredential once the mounted screen has consumed it.
  redirectResult = Promise.resolve(null);
}

export function githubEmailToken(result: sdk.UserCredential): string | undefined {
  if (
    firebaseAuthEmulatorUrl() !== undefined ||
    process.env.NEXT_PUBLIC_FIREBASE_GITHUB_EMAIL_PROOF !== 'true' ||
    result.providerId !== 'github.com' ||
    result.user.emailVerified
  )
    return undefined;
  return sdk.GithubAuthProvider.credentialFromResult(result)?.accessToken;
}

export async function providerRedirect(provider: 'google' | 'github') {
  const auth = await openFirebase();
  const identity =
    provider === 'google' ? new sdk.GoogleAuthProvider() : new sdk.GithubAuthProvider();
  if (provider === 'google') identity.setCustomParameters({ prompt: 'select_account' });
  else if (
    !firebaseAuthEmulatorUrl() &&
    process.env.NEXT_PUBLIC_FIREBASE_GITHUB_EMAIL_PROOF === 'true'
  )
    identity.addScope('user:email');
  redirectResult = undefined;
  await sdk.signInWithRedirect(auth, identity);
}
export { sdk };
export type FirebaseUser = sdk.User;
