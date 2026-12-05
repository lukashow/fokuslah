import { NextResponse } from 'next/server';

const REPO = 'lukashow/fokuslah';
const TAG = 'android-release';
const GITHUB_API = `https://api.github.com/repos/${REPO}/releases/tags/${TAG}`;
const FALLBACK_URL = `https://github.com/${REPO}/releases/tag/${TAG}`;

export async function GET() {
  try {
    const res = await fetch(GITHUB_API, {
      headers: { Accept: 'application/vnd.github.v3+json' },
      next: { revalidate: 300 },
    });

    if (!res.ok) {
      return NextResponse.redirect(FALLBACK_URL);
    }

    const release = await res.json();
    const apk = release.assets?.find(
      (a: { name: string }) => a.name.endsWith('.apk'),
    );

    if (apk?.browser_download_url) {
      return NextResponse.redirect(apk.browser_download_url);
    }

    return NextResponse.redirect(FALLBACK_URL);
  } catch {
    return NextResponse.redirect(FALLBACK_URL);
  }
}
