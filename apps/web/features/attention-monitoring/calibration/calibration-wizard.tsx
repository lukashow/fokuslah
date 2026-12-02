'use client';

import { useEffect, useRef } from 'react';
import { useTranslations } from 'next-intl';
import { PillButton, Surface } from '@/components/design';
import { useCalibrationWizard, type WizardStep } from './use-calibration-wizard';

type Props = {
  components?: ('FACE' | 'GAZE')[];
  profileName?: string;
  isDefault?: boolean;
  onDone?: (profileId: string) => void;
  onCancel?: () => void;
};

const DIRECTION_ARROWS: Record<string, string> = {
  'head-left': '←',
  'head-right': '→',
  'head-up': '↑',
  'head-down': '↓',
};

const GAZE_POSITIONS: Record<string, { top: string; left: string }> = {
  'gaze-TL': { top: '10%', left: '10%' },
  'gaze-TR': { top: '10%', left: '90%' },
  'gaze-BL': { top: '90%', left: '10%' },
  'gaze-BR': { top: '90%', left: '90%' },
};

function stepLabel(step: WizardStep): string {
  if (step.startsWith('head-')) return step.replace('head-', '');
  if (step.startsWith('gaze-')) return step.replace('gaze-', '');
  return step;
}

export function CalibrationWizard({
  components = ['FACE', 'GAZE'],
  profileName = 'Default',
  isDefault,
  onDone,
  onCancel,
}: Props) {
  const t = useTranslations('calibration');
  const { state, start, confirmFace, startGaze, retry, cleanup } = useCalibrationWizard({
    components,
    profileName,
    isDefault,
    onDone,
  });

  const videoRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (state.videoElement && videoRef.current) {
      const el = state.videoElement;
      el.style.width = '100%';
      el.style.height = '100%';
      el.style.objectFit = 'cover';
      el.style.borderRadius = '0.75rem';
      el.style.transform = 'scaleX(-1)';
      videoRef.current.appendChild(el);
      return () => {
        el.remove();
      };
    }
  }, [state.videoElement]);

  useEffect(() => {
    return cleanup;
  }, [cleanup]);

  const isHeadStep = state.step.startsWith('head-') && state.step !== 'head-center';
  const isGazeStep = state.step.startsWith('gaze-');
  const isCollecting = isHeadStep || isGazeStep || state.step === 'head-center';

  return (
    <Surface className="grid max-w-2xl gap-6 p-6">
      <h2 className="text-2xl font-semibold">{t('wizard.title')}</h2>

      {/* Camera preview */}
      {state.step !== 'setup' && state.step !== 'done' && state.step !== 'error' && (
        <div className="relative mx-auto aspect-video w-full max-w-md overflow-hidden rounded-xl bg-neutral-900">
          <div ref={videoRef} className="h-full w-full" />

          {/* Face detection indicator */}
          <div
            className={`absolute left-3 top-3 rounded-full px-3 py-1 text-sm font-medium ${
              state.faceDetected
                ? 'bg-emerald-500/80 text-white'
                : 'bg-red-500/80 text-white'
            }`}
          >
            {state.faceDetected ? t('wizard.faceOk') : t('wizard.faceNotFound')}
          </div>

          {/* Head direction arrow overlay */}
          {isHeadStep && (
            <div className="absolute inset-0 flex items-center justify-center">
              <span className="text-8xl text-white/80 drop-shadow-lg">
                {DIRECTION_ARROWS[state.step]}
              </span>
            </div>
          )}

          {/* Gaze target dot */}
          {isGazeStep && GAZE_POSITIONS[state.step] && (
            <div
              className="absolute h-6 w-6 -translate-x-1/2 -translate-y-1/2 rounded-full border-4 border-white bg-emerald-400 shadow-lg"
              style={GAZE_POSITIONS[state.step]}
            />
          )}

          {/* Progress bar */}
          {isCollecting && (
            <div className="absolute bottom-0 left-0 right-0 h-1.5 bg-neutral-700">
              <div
                className="h-full bg-emerald-400 transition-all duration-100"
                style={{ width: `${state.progress * 100}%` }}
              />
            </div>
          )}
        </div>
      )}

      {/* Instructions per step */}
      <div className="text-center">
        {state.step === 'setup' && (
          <div className="grid gap-4">
            <p>{t('wizard.setupInfo')}</p>
            <div className="flex justify-center gap-3">
              <PillButton onClick={() => void start()}>{t('wizard.startCamera')}</PillButton>
              {onCancel && (
                <PillButton variant="outline" onClick={onCancel}>
                  {t('wizard.cancel')}
                </PillButton>
              )}
            </div>
          </div>
        )}

        {state.step === 'face-check' && (
          <div className="grid gap-4">
            <p>{t('wizard.faceCheckInfo')}</p>
            <PillButton disabled={!state.faceDetected} onClick={confirmFace}>
              {t('wizard.continue')}
            </PillButton>
          </div>
        )}

        {state.step === 'head-center' && (
          <p className="text-lg font-medium">{t('wizard.headCenter')}</p>
        )}

        {isHeadStep && (
          <p className="text-lg font-medium">
            {t(`wizard.headDirection.${stepLabel(state.step)}`)}
          </p>
        )}

        {state.step === 'gaze-intro' && (
          <div className="grid gap-4">
            <p>{t('wizard.gazeIntro')}</p>
            <PillButton onClick={startGaze}>{t('wizard.continue')}</PillButton>
          </div>
        )}

        {isGazeStep && (
          <p className="text-lg font-medium">
            {t(`wizard.gazeCorner.${stepLabel(state.step)}`)}
          </p>
        )}

        {state.step === 'saving' && (
          <p role="status">{t('wizard.saving')}</p>
        )}

        {state.step === 'done' && (
          <div className="grid gap-4">
            <p className="text-lg font-medium text-emerald-600 dark:text-emerald-400">
              {t('wizard.done')}
            </p>
            {onCancel && (
              <PillButton onClick={onCancel}>{t('wizard.close')}</PillButton>
            )}
          </div>
        )}

        {state.step === 'error' && (
          <div className="grid gap-4">
            <p role="alert" className="text-red-600 dark:text-red-400">
              {state.error}
            </p>
            <div className="flex justify-center gap-3">
              <PillButton onClick={retry}>{t('wizard.retry')}</PillButton>
              {onCancel && (
                <PillButton variant="outline" onClick={onCancel}>
                  {t('wizard.cancel')}
                </PillButton>
              )}
            </div>
          </div>
        )}
      </div>

      {/* Step indicator */}
      {state.step !== 'setup' && state.step !== 'done' && state.step !== 'error' && (
        <StepIndicator currentStep={state.step} components={components} />
      )}
    </Surface>
  );
}

function StepIndicator({
  currentStep,
  components,
}: {
  currentStep: WizardStep;
  components: ('FACE' | 'GAZE')[];
}) {
  const t = useTranslations('calibration');
  const includeHead = components.includes('FACE');
  const includeGaze = components.includes('GAZE');

  const steps: { label: string; active: boolean; done: boolean }[] = [];

  const headSteps: WizardStep[] = ['head-center', 'head-left', 'head-right', 'head-up', 'head-down'];
  const gazeSteps: WizardStep[] = ['gaze-TL', 'gaze-TR', 'gaze-BL', 'gaze-BR'];
  const allSteps: WizardStep[] = [
    'face-check',
    ...(includeHead ? headSteps : ['head-center' as WizardStep]),
    ...(includeGaze ? ['gaze-intro' as WizardStep, ...gazeSteps] : []),
    'saving',
  ];

  const currentIdx = allSteps.indexOf(currentStep);
  steps.push({ label: t('wizard.stepFace'), active: currentStep === 'face-check', done: currentIdx > 0 });
  if (includeHead) {
    const headIdx = allSteps.indexOf('head-center');
    const headEnd = allSteps.indexOf('head-down');
    steps.push({
      label: t('wizard.stepHead'),
      active: currentIdx >= headIdx && currentIdx <= headEnd,
      done: currentIdx > headEnd,
    });
  }
  if (includeGaze) {
    const gazeIdx = allSteps.indexOf('gaze-intro');
    const gazeEnd = allSteps.indexOf('gaze-BR');
    steps.push({
      label: t('wizard.stepGaze'),
      active: currentIdx >= gazeIdx && currentIdx <= gazeEnd,
      done: currentIdx > gazeEnd,
    });
  }
  steps.push({ label: t('wizard.stepSave'), active: currentStep === 'saving', done: false });

  return (
    <div className="flex items-center justify-center gap-2">
      {steps.map((s, i) => (
        <div key={i} className="flex items-center gap-2">
          {i > 0 && <div className="h-px w-6 bg-neutral-300 dark:bg-neutral-600" />}
          <span
            className={`rounded-full px-3 py-1 text-xs font-medium ${
              s.done
                ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-900 dark:text-emerald-300'
                : s.active
                  ? 'bg-blue-100 text-blue-700 dark:bg-blue-900 dark:text-blue-300'
                  : 'bg-neutral-100 text-neutral-500 dark:bg-neutral-800 dark:text-neutral-400'
            }`}
          >
            {s.label}
          </span>
        </div>
      ))}
    </div>
  );
}
