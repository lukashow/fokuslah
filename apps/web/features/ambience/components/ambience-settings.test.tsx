import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import type { ReactNode } from 'react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { AmbienceSettings } from './ambience-settings';
import { useAmbienceStore } from '../stores/ambience';

const { save } = vi.hoisted(() => ({ save: vi.fn() }));
vi.mock('next-intl', () => ({
  useTranslations: () => (key: string, params?: { title?: string }) => params?.title ?? key,
}));
vi.mock('@/i18n/navigation', () => ({ Link: 'a' }));
vi.mock('@/components/layout/settings-section', () => ({
  SettingsSection: ({ children }: { children: ReactNode }) => <>{children}</>,
}));
vi.mock('@/features/users', () => ({
  usePreferencesQuery: () => ({}),
  useUpdatePreferencesMutation: () => ({ mutate: save }),
}));
vi.mock('../api/catalog', () => ({
  useMediaAssetsQuery: () => ({
    data: [
      { id: 'quiet', kind: 'MUSIC', title: 'Quiet Keys' },
      { id: 'rain', kind: 'MUSIC', title: 'Rain on Paper' },
    ],
  }),
}));
vi.mock('./canyon-ambience', () => ({ CanyonAmbience: () => null }));
vi.mock('./fireplace-ambience', () => ({ FireplaceAmbience: () => null }));
vi.mock('./scene-backdrop', () => ({ FocusSceneBackdrop: () => null }));

beforeEach(() => {
  useAmbienceStore.setState({
    musicAssetId: null,
    currentId: null,
    isPlaying: false,
    backgroundScene: 'NONE',
    backgroundAssetId: null,
  });
  save.mockClear();
});
afterEach(cleanup);

it('plays each track from its only list control and stops when No music is selected', () => {
  render(<AmbienceSettings />);
  const title = screen.getByRole('button', { name: /^Quiet Keys$/ });
  expect(title.getAttribute('aria-pressed')).toBe('false');
  fireEvent.click(title);
  expect(title.getAttribute('aria-pressed')).toBe('true');
  expect(useAmbienceStore.getState()).toMatchObject({
    musicAssetId: 'quiet',
    currentId: 'quiet',
    isPlaying: true,
  });
  expect(save).toHaveBeenLastCalledWith({ ambience: { musicAssetId: 'quiet' } });

  fireEvent.click(screen.getByRole('button', { name: /^Rain on Paper$/ }));
  expect(useAmbienceStore.getState()).toMatchObject({ currentId: 'rain', isPlaying: true });
  expect(screen.getByRole('button', { name: 'pause' })).toBeTruthy();

  fireEvent.click(screen.getByRole('button', { name: 'music.none' }));
  expect(useAmbienceStore.getState()).toMatchObject({
    musicAssetId: null,
    currentId: null,
    isPlaying: false,
  });
  expect(save).toHaveBeenLastCalledWith({ ambience: { musicAssetId: null } });
});
