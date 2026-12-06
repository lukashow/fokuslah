'use client';

import { useEffect, useId, useRef, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import Image from 'next/image';
import { useTranslations } from 'next-intl';
import {
  PROFILE_AVATAR_EDGE,
  PROFILE_AVATAR_SOURCE_MAX_BYTES,
  PROFILE_AVATAR_SOURCE_MAX_EDGE,
} from '@fokuslah/shared';
import { Icon } from '@fokuslah/ui';
import { PillButton } from '@/components/design';
import { api } from '@/lib/api-client';
import { userKeys } from './hooks';
import { AccountStatusDot, type AccountStatus } from './account-status-dot';

function dimensions(buffer: ArrayBuffer): [number, number] | undefined {
  const v = new DataView(buffer);
  const tag = (i: number) =>
    String.fromCharCode(v.getUint8(i), v.getUint8(i + 1), v.getUint8(i + 2), v.getUint8(i + 3));
  if (v.byteLength < 24) return;
  if (v.getUint32(0) === 0x89504e47 && v.getUint32(4) === 0x0d0a1a0a && tag(12) === 'IHDR') {
    for (let i = 8; i + 12 <= v.byteLength;) {
      const len = v.getUint32(i);
      if (len > v.byteLength - i - 12 || tag(i + 4) === 'acTL') return;
      if (tag(i + 4) === 'IEND') return [v.getUint32(16), v.getUint32(20)];
      i += len + 12;
    }
    return;
  }
  if (tag(0) === 'RIFF' && tag(8) === 'WEBP' && v.byteLength >= 30) {
    switch (tag(12)) {
      case 'VP8X': {
        if (v.getUint8(20) & 2) return;
        const size = (i: number) =>
          1 + v.getUint8(i) + (v.getUint8(i + 1) << 8) + (v.getUint8(i + 2) << 16);
        return [size(24), size(27)];
      }
      case 'VP8L': {
        if (v.getUint8(20) !== 0x2f) return;
        const bits = v.getUint32(21, true);
        return [1 + (bits & 0x3fff), 1 + ((bits >>> 14) & 0x3fff)];
      }
      case 'VP8 ': {
        if (v.getUint8(23) !== 0x9d || v.getUint16(24) !== 0x012a) return;
        return [v.getUint16(26, true) & 0x3fff, v.getUint16(28, true) & 0x3fff];
      }
    }
    return;
  }
  if (v.getUint16(0) !== 0xffd8) return;
  for (let i = 2; i + 4 < v.byteLength;) {
    if (v.getUint8(i) !== 0xff) return;
    const marker = v.getUint8(i + 1);
    if (marker === 0xff) {
      i += 1;
      continue;
    }
    if (marker === 0xda || marker === 0xd9) return;
    const length = v.getUint16(i + 2);
    if (length < 2 || i + 2 + length > v.byteLength) return;
    if (marker >= 0xc0 && marker <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(marker)) {
      if (length < 7) return;
      return [v.getUint16(i + 7), v.getUint16(i + 5)];
    }
    i += 2 + length;
  }
  return;
}

async function raster(file: File): Promise<Blob> {
  if (!file.size || file.size > PROFILE_AVATAR_SOURCE_MAX_BYTES) throw new Error('image size');
  const size = dimensions(await file.arrayBuffer());
  if (!size?.every((edge) => edge > 0 && edge <= PROFILE_AVATAR_SOURCE_MAX_EDGE)) {
    throw new Error('image dimensions or format');
  }
  const image = await createImageBitmap(file);
  try {
    if (Math.max(image.width, image.height) > PROFILE_AVATAR_SOURCE_MAX_EDGE)
      throw new Error('image dimensions');
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = PROFILE_AVATAR_EDGE;
    const context = canvas.getContext('2d', { willReadFrequently: true });
    if (!context) throw new Error('image context');
    const side = Math.min(image.width, image.height);
    context.drawImage(
      image,
      (image.width - side) / 2,
      (image.height - side) / 2,
      side,
      side,
      0,
      0,
      canvas.width,
      canvas.height,
    );
    const raw = context.getImageData(0, 0, canvas.width, canvas.height).data;
    return new Blob([new Uint8Array(raw)], { type: 'application/octet-stream' });
  } finally {
    image.close();
  }
}

export function AccountAvatar({
  owner,
  present,
  initials,
  status,
  statusLabel,
}: {
  owner: string;
  present: boolean;
  initials: string;
  status: AccountStatus;
  statusLabel: string;
}) {
  const t = useTranslations('settings.account');
  const queries = useQueryClient();
  const field = useRef<HTMLInputElement>(null);
  const id = useId();
  const [url, setUrl] = useState<string>();
  const key = ['users', 'private-avatar', owner] as const;
  const picture = useQuery({
    queryKey: key,
    enabled: present,
    gcTime: 0,
    queryFn: async () => {
      const { data, error } = await api.GET('/users/me/avatar', { parseAs: 'blob' });
      if (error || !(data instanceof Blob)) throw error ?? new Error('Missing avatar');
      return data;
    },
  });
  useEffect(() => {
    if (!picture.data || !present) return;
    const object = URL.createObjectURL(picture.data);
    setUrl(object);
    return () => URL.revokeObjectURL(object);
  }, [picture.data, present]);
  const edit = useMutation({
    mutationFn: async (file: File | null) => {
      if (!file) {
        const { error } = await api.DELETE('/users/me/avatar', {});
        if (error) throw error;
        setUrl(undefined);
        return;
      }
      const bytes = await raster(file);
      const { error } = await api.PUT('/users/me/avatar', {
        body: { pixels: 'avatar.rgba' },
        bodySerializer: () => {
          const parts = new FormData();
          parts.append('pixels', bytes, 'avatar.rgba');
          return parts;
        },
      });
      if (error) throw error;
    },
    onSuccess: async () => {
      await Promise.all([
        queries.invalidateQueries({ queryKey: key }),
        queries.invalidateQueries({ queryKey: userKeys.me }),
      ]);
    },
  });
  return (
    <div className="flex flex-wrap items-center gap-3">
      <div className="relative mr-2 shrink-0">
        <span className="grid size-14 place-items-center overflow-hidden rounded-full bg-muted font-semibold text-foreground">
          {url && present ? (
            <Image alt={t('avatarAlt')} src={url} width={56} height={56} unoptimized />
          ) : (
            <span aria-hidden="true">{initials || <Icon name="user" className="size-5" />}</span>
          )}
        </span>
        <button
          type="button"
          className="absolute -top-2 -right-2 grid size-8 place-items-center rounded-full border border-border bg-background text-foreground hover:bg-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring disabled:opacity-50"
          aria-label={t('changePhoto')}
          title={t('changePhoto')}
          disabled={edit.isPending}
          aria-controls={id}
          onClick={() => field.current?.click()}
        >
          <Icon name="pencil" className="size-4" />
        </button>
        {status !== 'NONE' ? (
          <span
            className="absolute right-0 bottom-0 rounded-full bg-card p-0.5"
            title={statusLabel}
          >
            <AccountStatusDot status={status} />
            <span className="sr-only">{statusLabel}</span>
          </span>
        ) : null}
      </div>
      <input
        id={id}
        ref={field}
        type="file"
        accept="image/jpeg,image/png,image/webp"
        hidden
        aria-label={t('changePhoto')}
        onChange={(event) => {
          const file = event.target.files?.[0];
          event.target.value = '';
          if (file) edit.mutate(file);
        }}
      />
      {present ? (
        <PillButton
          size="sm"
          variant="outline"
          disabled={edit.isPending}
          onClick={() => edit.mutate(null)}
        >
          {t('removePhoto')}
        </PillButton>
      ) : null}
      {edit.isError || picture.isError ? (
        <p role="alert" className="text-sm text-destructive">
          {t('photoError')}
        </p>
      ) : null}
    </div>
  );
}
