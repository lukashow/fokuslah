/** GitHub's commit-only alias cannot receive a Firebase verification email. */
export function hasUsableGitHubEmail(email: string | null | undefined): boolean {
  const address = email?.trim().toLowerCase();
  return !!address && !address.endsWith('@users.noreply.github.com');
}
