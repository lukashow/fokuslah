'use client';

import { useState } from 'react';
import { useTranslations } from 'next-intl';
import { Badge, PillButton, Surface } from '@/components/design';
import {
  useCalibrationProfiles,
  useDeleteCalibrationProfile,
  useUpdateCalibrationProfile,
} from '../api/calibration-profiles';
import type { CalibrationProfile } from '@fokuslah/schemas';
import { CalibrationWizard } from './calibration-wizard';

export function CalibrationProfilesSettings() {
  const t = useTranslations('calibration');
  const profiles = useCalibrationProfiles();
  const deleteProfile = useDeleteCalibrationProfile();
  const updateProfile = useUpdateCalibrationProfile();
  const [showWizard, setShowWizard] = useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  if (showWizard) {
    return (
      <CalibrationWizard
        components={['FACE', 'GAZE']}
        profileName={t('profiles.namePlaceholder')}
        isDefault
        onDone={() => setShowWizard(false)}
        onCancel={() => setShowWizard(false)}
      />
    );
  }

  const webcamProfiles = (profiles.data ?? []).filter((p) => p.cameraSource === 'WEBCAM');
  const phoneProfiles = (profiles.data ?? []).filter((p) => p.cameraSource === 'PHONE_CAMERA');

  const handleDelete = async (id: string) => {
    await deleteProfile.mutateAsync(id);
    setConfirmDeleteId(null);
  };

  const handleSetDefault = async (profile: CalibrationProfile) => {
    await updateProfile.mutateAsync({ id: profile.id, isDefault: true });
  };

  return (
    <Surface className="grid max-w-2xl gap-6">
      <div className="flex items-center justify-between">
        <h1 className="text-3xl font-semibold">{t('profiles.title')}</h1>
        <PillButton onClick={() => setShowWizard(true)}>
          {t('profiles.newProfile')}
        </PillButton>
      </div>

      {profiles.isPending && <p role="status">Loading…</p>}

      {profiles.isError && (
        <PillButton onClick={() => void profiles.refetch()}>Retry</PillButton>
      )}

      {profiles.isSuccess && profiles.data.length === 0 && (
        <p className="text-neutral-500">{t('profiles.empty')}</p>
      )}

      {webcamProfiles.length > 0 && (
        <ProfileGroup
          label={t('profiles.webcam')}
          profiles={webcamProfiles}
          confirmDeleteId={confirmDeleteId}
          onSetDefault={handleSetDefault}
          onDelete={handleDelete}
          onConfirmDelete={setConfirmDeleteId}
          t={t}
        />
      )}

      {phoneProfiles.length > 0 && (
        <ProfileGroup
          label={t('profiles.phone')}
          profiles={phoneProfiles}
          confirmDeleteId={confirmDeleteId}
          onSetDefault={handleSetDefault}
          onDelete={handleDelete}
          onConfirmDelete={setConfirmDeleteId}
          t={t}
        />
      )}
    </Surface>
  );
}

function ProfileGroup({
  label,
  profiles,
  confirmDeleteId,
  onSetDefault,
  onDelete,
  onConfirmDelete,
  t,
}: {
  label: string;
  profiles: CalibrationProfile[];
  confirmDeleteId: string | null;
  onSetDefault: (p: CalibrationProfile) => void;
  onDelete: (id: string) => void;
  onConfirmDelete: (id: string | null) => void;
  t: ReturnType<typeof useTranslations<'calibration'>>;
}) {
  return (
    <div className="grid gap-3">
      <h2 className="text-lg font-medium text-neutral-600 dark:text-neutral-400">{label}</h2>
      {profiles.map((p) => (
        <div
          key={p.id}
          className="flex items-center justify-between rounded-lg border border-neutral-200 p-4 dark:border-neutral-700"
        >
          <div className="grid gap-1">
            <div className="flex items-center gap-2">
              <span className="font-medium">{p.name}</span>
              {p.isDefault && <Badge variant="ink">{t('profiles.default')}</Badge>}
            </div>
            <span className="text-sm text-neutral-500">
              {t('profiles.components')}: {p.components.join(', ')}
            </span>
          </div>

          <div className="flex items-center gap-2">
            {!p.isDefault && (
              <PillButton
                variant="outline"
                onClick={() => void onSetDefault(p)}
              >
                {t('profiles.setDefault')}
              </PillButton>
            )}

            {confirmDeleteId === p.id ? (
              <div className="flex items-center gap-2">
                <span className="text-sm">{t('profiles.confirmDelete')}</span>
                <PillButton
                  variant="outline"
                  onClick={() => void onDelete(p.id)}
                >
                  {t('profiles.deleteConfirm')}
                </PillButton>
                <PillButton
                  variant="outline"
                  onClick={() => onConfirmDelete(null)}
                >
                  {t('profiles.deleteCancel')}
                </PillButton>
              </div>
            ) : (
              <PillButton
                variant="outline"
                onClick={() => onConfirmDelete(p.id)}
              >
                {t('profiles.delete')}
              </PillButton>
            )}
          </div>
        </div>
      ))}
    </div>
  );
}
