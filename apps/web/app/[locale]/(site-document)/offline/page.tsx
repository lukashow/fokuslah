import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('pwa');
  return { title: t('offlineTitle') };
}

export default async function OfflinePage() {
  const t = await getTranslations('pwa');
  return (
    <main className="mx-auto grid min-h-dvh max-w-xl place-items-center px-6 text-center">
      <div>
        <h1 className="text-3xl font-normal tracking-tight">{t('offlineTitle')}</h1>
        <p className="mt-2 text-sm text-muted-foreground">{t('offlineBody')}</p>
      </div>
    </main>
  );
}
