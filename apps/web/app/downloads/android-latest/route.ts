import { type NextRequest, NextResponse } from 'next/server';

const REPO = 'lukashow/fokuslah';
const LATEST_RELEASE_API = `https://api.github.com/repos/${REPO}/releases/latest`;
const LEGACY_TAG_API = `https://api.github.com/repos/${REPO}/releases/tags/android-release`;
const FALLBACK_URL = `https://github.com/${REPO}/releases/latest`;

type GitHubReleaseAsset = {
  name?: string;
  browser_download_url?: string;
};

type GitHubRelease = {
  assets?: GitHubReleaseAsset[];
};

type AndroidEdition = 'full' | 'standard';

function pickApkAsset(
  assets: GitHubReleaseAsset[] | undefined,
  edition: AndroidEdition,
): GitHubReleaseAsset | undefined {
  const apks = (assets ?? []).filter(
    (a) => typeof a.name === 'string' && a.name.toLowerCase().endsWith('.apk') && a.browser_download_url,
  );
  if (apks.length === 0) return undefined;

  const preferred = apks.find((a) => {
    if (typeof a.name !== 'string') return false;
    const lower = a.name.toLowerCase();
    return edition === 'standard' ? lower.includes('standard') : lower.includes('full');
  });
  return preferred ?? apks[0];
}

async function fetchRelease(url: string): Promise<GitHubRelease | null> {
  const res = await fetch(url, {
    headers: { Accept: 'application/vnd.github.v3+json' },
    next: { revalidate: 300 },
  });
  if (!res.ok) return null;
  return (await res.json()) as GitHubRelease;
}

export async function GET(request?: NextRequest) {
  const editionParam = request?.nextUrl?.searchParams.get('edition')?.toLowerCase();
  const edition: AndroidEdition = editionParam === 'standard' ? 'standard' : 'full';

  try {
    const release =
      (await fetchRelease(LATEST_RELEASE_API)) ?? (await fetchRelease(LEGACY_TAG_API));
    const apk = pickApkAsset(release?.assets, edition);

    if (apk?.browser_download_url) {
      return NextResponse.redirect(apk.browser_download_url);
    }

    return NextResponse.redirect(FALLBACK_URL);
  } catch {
    return NextResponse.redirect(FALLBACK_URL);
  }
}
