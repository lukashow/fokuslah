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
    if (!user.ok) return false;
    const authenticated = viewer.safeParse(await user.json());
    if (!authenticated.success || String(authenticated.data.id) !== signedId.data[0]) return false;
    const emails = await fetch('https://api.github.com/user/emails?per_page=100', request);
    if (!emails.ok) return false;
    const rows = emailRows.safeParse(await emails.json());
    if (!rows.success) return false;
    const primary = rows.data.filter((row) => row.primary);
    const match = primary[0];
    return (
      primary.length === 1 &&
      match?.verified === true &&
      match.email.trim().toLowerCase() === normalizedEmail
    );
  } catch {
    // Do not forward provider errors or log authorization headers or email rows.
    return false;
  }
}
