import { z } from 'zod';

const viewer = z.object({ id: z.number().int().positive().max(Number.MAX_SAFE_INTEGER) });
const emailRows = z
  .array(z.object({ email: z.string(), primary: z.boolean(), verified: z.boolean() }))
  .max(100);

/** Only called after verified, revocation-checked Firebase token admission. */
export async function confirmGitHubEmail(
  token: string | undefined,
  signedGitHubIdentities: unknown,
  normalizedEmail: string,
): Promise<boolean> {
  const signedId = z.tuple([z.string().regex(/^[1-9]\d{0,15}$/)]).safeParse(signedGitHubIdentities);
  if (!token || token.length > 2048 || !/^[A-Za-z0-9_-]+$/.test(token) || !signedId.success) {
    return false;
  }
  const identity = await readVerifiedGitHubIdentity(token, signedId.data[0]);
  return identity?.email === normalizedEmail;
}

/** The token must come from an authenticated server-side OAuth code exchange. */
export async function readVerifiedGitHubIdentity(token: string, expectedSubject?: string) {
  if (token.length > 2048 || !/^[A-Za-z0-9_-]+$/.test(token)) return undefined;
  const request: RequestInit = {
    method: 'GET',
    redirect: 'error',
    signal: AbortSignal.timeout(3000),
    headers: {
      Accept: 'application/vnd.github+json',
      Authorization: `Bearer ${token}`,
      'X-GitHub-Api-Version': '2026-03-10',
      'User-Agent': 'Fokuslah-auth',
    },
  };
  try {
    const user = await fetch('https://api.github.com/user', request);
    if (!user.ok) return undefined;
    const authenticated = viewer.safeParse(await user.json());
    if (!authenticated.success) return undefined;
    const subject = String(authenticated.data.id);
    if (expectedSubject !== undefined && subject !== expectedSubject) return undefined;
    const emails = await fetch('https://api.github.com/user/emails?per_page=100', request);
    if (!emails.ok) return undefined;
    const rows = emailRows.safeParse(await emails.json());
    if (!rows.success) return undefined;
    const primary = rows.data.filter((row) => row.primary);
    const match = primary[0];
    if (primary.length !== 1 || match?.verified !== true) return undefined;
    const email = z.email().max(254).safeParse(match.email.trim().toLowerCase());
    if (!email.success) return undefined;
    return { subject, email: email.data };
  } catch {
    // Do not forward provider errors or log authorization headers or email rows.
    return undefined;
  }
}
