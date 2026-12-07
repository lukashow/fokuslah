'use client';

import { useEffect, useState } from 'react';
import Image from 'next/image';
import { useTranslations } from 'next-intl';

const apkUrls = {
  standard: 'https://fokuslah.lukas.how/downloads/android-latest?edition=standard',
  extended: 'https://fokuslah.lukas.how/downloads/android-latest',
} as const;

type Edition = keyof typeof apkUrls;
const allEditions = ['standard', 'extended'] as const;

let qrModule: Promise<typeof import('qrcode')> | undefined;

function loadQrModule() {
  return (qrModule ??= import('qrcode').catch((error: unknown) => {
    qrModule = undefined;
    throw error;
  }));
}

function EditionQr({ edition, detail }: { edition: Edition; detail?: string }) {
  const t = useTranslations('pwa');
  const [state, setState] = useState<{ code: string } | { failed: true }>();
  const url = apkUrls[edition];
  const label = t('androidEditions.' + edition);

  useEffect(() => {
    let active = true;
    void loadQrModule()
      .then(({ toDataURL }) => toDataURL(url, { width: 192, margin: 4 }))
      .then((code) => {
        if (active) setState({ code });
      })
      .catch(() => {
        if (active) setState({ failed: true });
      });
    return () => {
      active = false;
    };
  }, [url]);

  return (
    <div className="grid justify-items-center gap-2 rounded-lg border border-border p-3">
      <h3 className="flex flex-wrap items-baseline justify-center gap-x-1 text-sm font-medium">
        {label}
        {edition === 'extended' ? (
          <span className="text-xs font-normal text-muted-foreground">
            {t('androidBlockingFeature')}
          </span>
        ) : null}
      </h3>
      {detail ? <p className="text-center text-xs text-muted-foreground">{detail}</p> : null}
      {state && 'code' in state ? (
        <Image
          src={state.code}
          alt={t('androidQr', { edition: label })}
          width={192}
          height={192}
          unoptimized
          className="h-auto max-w-full rounded bg-white"
        />
      ) : state?.failed ? (
        <p role="alert" className="text-center text-xs text-muted-foreground">
          {t('androidQrUnavailable')}
        </p>
      ) : null}
    </div>
  );
}

/** Public first-party APK URLs, encoded locally without an external QR service. */
export function AndroidDownloadQrs({
  editions = allEditions,
  details,
}: {
  editions?: readonly Edition[];
  details?: Partial<Record<Edition, string>>;
}) {
  const t = useTranslations('pwa');
  return (
    <div className="grid gap-3">
      <p className="text-sm text-muted-foreground">{t('androidScan')}</p>
      <div className={editions.length > 1 ? 'grid gap-3 sm:grid-cols-2' : 'grid gap-3'}>
        {editions.map((edition) => (
          <EditionQr key={edition} edition={edition} detail={details?.[edition]} />
        ))}
      </div>
    </div>
  );
}
