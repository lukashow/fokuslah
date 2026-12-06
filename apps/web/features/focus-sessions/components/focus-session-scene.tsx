'use client';

import { useState } from 'react';
import { useTranslations } from 'next-intl';
import { AnimatePresence } from 'framer-motion';
import { Icon, Kbd } from '@fokuslah/ui';
import { cn } from '@fokuslah/ui/lib/utils';
import {
  HudIconSquare,
  SceneBackgroundDrawer,
  SceneDrawerHeader,
  SceneMusicDrawer,
} from '@/features/ambience/components/scene-drawers';
import { FocusSceneBackdrop } from '@/features/ambience/components/scene-backdrop';
import { ModalPanel } from '@/components/motion/dashboard-motion';
import { useAnalyticsOverviewQuery } from '@/features/analytics';
import { useSessionTaskPanelQuery } from '../hooks';
import { SessionTaskPanel } from '../session-task-panel';
import type { FocusSessionState } from '@fokuslah/schemas';

export type SceneDrawerId =
  'background' | 'music' | 'stats' | 'tasks' | 'screen' | 'face' | 'habits';

/**
 * The immersive focus scene (WEB_DEMO FocusPage step 5): the rounded scene
 * container with its background, and the HUD — the six HUD controls on the
 * right (background, soundscapes, stats, tasks, screen monitoring, due
 * habits) with one open drawer at a time (the goals count lives inside the
 * tasks drawer), and the session controls in the middle. Widgets without a
 * real backend (live camera, vision drawer, telemetry) are intentionally not shown.
 */
export function FocusSessionScene({
  session,
  immersive,
  connectionId,
  header,
  children,
  renderScreenHud,
  renderFaceHud,
  monitoring,
  habitsDrawer,
}: {
  session: FocusSessionState;
  immersive: boolean;
  connectionId?: string;
  /** The page header (title + subtitle) shares the top row with the HUD controls. */
  header?: React.ReactNode;
  children: React.ReactNode;
  /** The one screen runtime stays mounted in the HUD; only its details use the drawer. */
  renderScreenHud?: (details: HTMLDivElement | null) => React.ReactNode;
  /** The webcam runtime stays mounted in the HUD; the drawer holds its live view. */
  renderFaceHud?: (details: HTMLDivElement | null) => React.ReactNode;
  /** Green: live monitoring, red: stopped. Shown as a corner dot on the matching HUD control. */
  monitoring?: Partial<Record<'face' | 'screen', boolean>>;
  /** Due-habits content for the current phase (habits feature). */
  habitsDrawer?: React.ReactNode;
}) {
  const t = useTranslations('focus.scene');
  const [drawer, setDrawer] = useState<SceneDrawerId | null>(null);
  const [screenDetails, setScreenDetails] = useState<HTMLDivElement | null>(null);
  const [faceDetails, setFaceDetails] = useState<HTMLDivElement | null>(null);
  const overview = useAnalyticsOverviewQuery('DAILY');
  const taskPanel = useSessionTaskPanelQuery(session.id);

  const toggle = (id: SceneDrawerId) => setDrawer((open) => (open === id ? null : id));
  const close = (id: SceneDrawerId) => setDrawer((open) => (open === id ? null : open));

  const goals = taskPanel.data?.selected ?? [];
  const doneGoals = goals.filter((task) => task.status === 'DONE').length;
  const focusHours = ((overview.data?.focusSeconds ?? 0) / 3600).toFixed(1);
  const goalPct = Math.round(overview.data?.completionPercentCapped ?? 0);

  const controls = [
    { id: 'background', icon: 'sparkles', label: t('drawer.background') },
    { id: 'music', icon: 'music', label: t('drawer.music') },
    { id: 'stats', icon: 'chart-bar', label: t('drawer.stats') },
    { id: 'tasks', icon: 'list-check', label: t('drawer.tasks') },
    { id: 'screen', icon: 'device-desktop', label: t('drawer.screen') },
    { id: 'face', icon: 'face-id', label: t('drawer.face') },
    { id: 'habits', icon: 'flame', label: t('drawer.habits') },
  ] as const;

  return (
    <>
      {/* Fullscreen paint: while immersive, the scene background spans the
          whole viewport as a fixed layer. It crossfades in/out with the card
          chrome so the transition animates; it sits below the header chrome
          (which is merely invisible, keeping its space) and above the app
          aura background. */}
      <div
        className={cn(
          'pointer-events-none fixed inset-0 z-0 overflow-hidden transition-opacity duration-500 ease-in-out',
          immersive ? 'opacity-100' : 'opacity-0',
        )}
        aria-hidden="true"
      >
        <FocusSceneBackdrop active={immersive} />
      </div>

      <div
        className={cn(
          'relative flex w-full flex-col justify-between overflow-hidden rounded-card border transition-[opacity,border-radius,padding] duration-500 ease-in-out',
          immersive
            ? 'h-dvh rounded-none border-0 bg-transparent p-4 shadow-none dark:shadow-none sm:p-6'
            : 'min-h-[640px] p-4 sm:p-6',
          'border-white/80 dark:border-white/15',
        )}
      >
        {/* The in-card backdrop crossfades out as the fullscreen layer takes
            over — geometry never changes, so nothing shifts. */}
        <div
          className={cn(
            'absolute inset-0 z-0 transition-opacity duration-500 ease-in-out',
            immersive ? 'opacity-0' : 'opacity-100',
          )}
          aria-hidden="true"
        >
          <FocusSceneBackdrop active={!immersive} />
        </div>

        {/* Top row: the page header on the left, the HUD controls pinned to the
          right. The controls stay on one row (no wrap) so the header keeps a
          fixed height; on narrow screens the header sits above them. The
          drawer anchors to the controls container, so it always hangs below
          the buttons. */}
        <div className="relative z-20 flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
          <div className="grid min-w-0 flex-1 gap-2">
            {header}
            {renderScreenHud?.(screenDetails)}
            {renderFaceHud?.(faceDetails)}
          </div>
          <div className="relative flex shrink-0 flex-col items-end">
            <div className="flex items-center gap-2">
              {controls
                .filter(
                  (button) =>
                    (button.id !== 'screen' || renderScreenHud) &&
                    (button.id !== 'face' || renderFaceHud),
                )
                .map((button) => {
                  const active = drawer === button.id;
                  return (
                    <button
                      key={button.id}
                      type="button"
                      title={button.label}
                      aria-label={button.label}
                      aria-pressed={active}
                      onClick={() => toggle(button.id)}
                      className={cn(
                        'relative grid size-11 place-items-center rounded-card border transition',
                        active
                          ? 'border-ink bg-ink text-white shadow-md dark:border-white dark:bg-white dark:text-ink'
                          : 'border-white/80 bg-white/90 text-ink shadow-[0_8px_30px_rgb(0,0,0,0.03)] backdrop-blur-md hover:brightness-95 dark:border-white/10 dark:bg-[#1d1e24]/90 dark:text-white dark:shadow-xl',
                      )}
                    >
                      <Icon name={button.icon} className="size-4" />
                      {monitoring?.[button.id as 'face' | 'screen'] !== undefined ? (
                        <span className="absolute right-1 top-1 flex size-2" aria-hidden="true">
                          <span
                            className={cn(
                              'absolute inline-flex size-full rounded-full opacity-75',
                              monitoring[button.id as 'face' | 'screen']
                                ? 'animate-ping bg-emerald-400'
                                : 'bg-red-500',
                            )}
                          />
                          <span
                            className={cn(
                              'relative inline-flex size-2 rounded-full',
                              monitoring[button.id as 'face' | 'screen']
                                ? 'bg-emerald-500'
                                : 'bg-red-500',
                            )}
                          />
                        </span>
                      ) : null}
                    </button>
                  );
                })}
            </div>

            {/* A single open drawer below the HUD controls; opening another
              replaces it so the active scene keeps enough room. */}
            <div className="design-scrollbar pointer-events-none absolute right-0 top-[calc(100%+0.75rem)] z-20 flex max-h-[60dvh] w-[calc(100vw-2rem)] flex-col items-end gap-3 overflow-y-auto pb-1 sm:w-80">
              <AnimatePresence initial={false}>
                {renderScreenHud && drawer === 'screen' ? (
                  <SceneDrawerCard key="screen" onClose={() => close('screen')}>
                    <div ref={setScreenDetails} />
                  </SceneDrawerCard>
                ) : null}
                {renderFaceHud && drawer === 'face' ? (
                  <SceneDrawerCard key="face" onClose={() => close('face')}>
                    <div ref={setFaceDetails} />
                  </SceneDrawerCard>
                ) : null}
                {drawer && drawer !== 'screen' && drawer !== 'face' ? (
                  <SceneDrawerCard key={drawer} onClose={() => close(drawer)}>
                    {drawer === 'background' ? <SceneBackgroundDrawer /> : null}
                    {drawer === 'music' ? <SceneMusicDrawer /> : null}
                    {drawer === 'stats' ? (
                      <SceneStatsDrawer
                        focusHours={focusHours}
                        goalPct={goalPct}
                        doneGoals={doneGoals}
                        openGoals={goals.length - doneGoals}
                      />
                    ) : null}
                    {drawer === 'tasks' ? (
                      <SceneTasksDrawer
                        sessionId={session.id}
                        connectionId={connectionId}
                        currentTaskId={session.currentTaskId}
                        doneGoals={doneGoals}
                        totalGoals={goals.length}
                      />
                    ) : null}
                    {drawer === 'habits' ? habitsDrawer : null}
                  </SceneDrawerCard>
                ) : null}
              </AnimatePresence>
            </div>
          </div>
        </div>

        {children}

        {/* The keyboard shortcut hint takes the place of the old cycle pill. */}
        <p className="relative z-10 flex flex-wrap items-center gap-x-4 gap-y-1.5 pt-6 text-xs text-muted-foreground">
          <span className="inline-flex items-center gap-1.5">
            <Kbd>Space</Kbd>
            {t('shortcutsHint.pause')}
          </span>
          <span className="inline-flex items-center gap-1.5">
            <Kbd>E</Kbd>
            {t('shortcutsHint.extend')}
          </span>
          <span className="inline-flex items-center gap-1.5">
            <Kbd>S</Kbd>
            {t('shortcutsHint.skip')}
          </span>
        </p>
      </div>
    </>
  );
}

/** One entry of the stacked drawer rail: glass card with a close button. */
function SceneDrawerCard({
  children,
  onClose,
}: {
  children: React.ReactNode;
  onClose: () => void;
}) {
  const t = useTranslations('focus.scene');
  return (
    <ModalPanel className="pointer-events-auto relative w-full rounded-card border border-white/80 bg-white/90 text-ink shadow-[0_8px_30px_rgb(0,0,0,0.03)] backdrop-blur-md dark:border-white/10 dark:bg-[#1d1e24]/90 dark:text-white dark:shadow-xl">
      {children}
      <button
        type="button"
        aria-label={t('drawerClose')}
        onClick={onClose}
        className="absolute right-3 top-3 z-10 grid size-7 place-items-center rounded-control text-muted-foreground hover:bg-black/5 dark:hover:bg-white/10"
      >
        <Icon name="x" className="size-3.5" />
      </button>
    </ModalPanel>
  );
}

/**
 * Session tasks drawer (the 4th HUD control): the session goals count (the
 * former HUD pill) above the full session task panel — selected tasks with
 * the current-task switch, quick-add and the completion prompt.
 */
function SceneTasksDrawer({
  sessionId,
  connectionId,
  currentTaskId,
  doneGoals,
  totalGoals,
}: {
  sessionId: string;
  connectionId?: string;
  currentTaskId: string | null;
  doneGoals: number;
  totalGoals: number;
}) {
  const t = useTranslations('focus.scene');
  const tTasks = useTranslations('focus.session.tasks');
  return (
    <div className="flex flex-col gap-2 p-4">
      <SceneDrawerHeader title={tTasks('title')} />
      <div className="flex items-center gap-3 rounded-lg bg-black/[0.03] p-3.5 dark:bg-white/5">
        <HudIconSquare name="target" tone="sky" />
        <span>
          <span className="block text-[11px] font-medium text-muted-foreground">{t('goals')}</span>
          <span className="block text-sm font-bold tabular-nums">
            {doneGoals} <span className="font-normal text-muted-foreground">/ {totalGoals}</span>
          </span>
        </span>
      </div>
      <SessionTaskPanel
        sessionId={sessionId}
        connectionId={connectionId}
        currentTaskId={currentTaskId}
      />
    </div>
  );
}

/** Focus stats drawer (WEB_DEMO stats widget) fed by the analytics overview. */
function SceneStatsDrawer({
  focusHours,
  goalPct,
  doneGoals,
  openGoals,
}: {
  focusHours: string;
  goalPct: number;
  doneGoals: number;
  openGoals: number;
}) {
  const t = useTranslations('focus.scene.stats');
  return (
    <div className="flex flex-col gap-2.5 p-4">
      <SceneDrawerHeader title={t('title')} />
      <div className="flex flex-col gap-2.5">
        <div className="flex items-center gap-3.5 rounded-lg bg-black/[0.03] p-3.5 dark:bg-white/5">
          <HudIconSquare name="clock" tone="lavender" className="size-10" />
          <span>
            <span className="block text-[11px] text-muted-foreground">{t('focusToday')}</span>
            <span className="text-lg font-bold">
              {focusHours} <span className="text-xs font-normal">h</span>
            </span>
          </span>
        </div>
        <div className="rounded-lg bg-black/[0.03] p-3.5 dark:bg-white/5">
          <div className="mb-2.5 flex items-center gap-3">
            <HudIconSquare name="flame" tone="sky" className="size-9" />
            <span>
              <span className="block text-[11px] text-muted-foreground">{t('dailyGoal')}</span>
              <span className="text-xs font-semibold">{t('dailyGoalValue', { pct: goalPct })}</span>
            </span>
          </div>
          <div className="h-2 overflow-hidden rounded-full bg-black/10 dark:bg-white/10">
            <div
              className="h-full rounded-full bg-gradient-to-r from-lavender to-sky"
              style={{ width: `${goalPct}%` }}
            />
          </div>
        </div>
        <div className="rounded-lg bg-black/[0.03] p-3.5 dark:bg-white/5">
          <span className="mb-2 block text-[11px] font-medium text-muted-foreground">
            {t('sessionGoals')}
          </span>
          <div className="grid grid-cols-2 divide-x divide-black/10 dark:divide-white/10">
            <div className="pr-3">
              <span className="text-xl font-bold">{openGoals}</span>
              <span className="block text-[10px] text-muted-foreground">{t('openTasks')}</span>
            </div>
            <div className="pl-3">
              <span className="text-xl font-bold text-sage">{doneGoals}</span>
              <span className="block text-[10px] text-muted-foreground">{t('completed')}</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
