// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { SceneBackgroundDrawer } from './scene-drawers';

const state = vi.hoisted(() => ({
  store: {
    backgroundScene: 'NONE',
    backgroundAssetId: null as string | null,
    youtubeVideoId: 'saved-video',
    setSelection: vi.fn(),
  },
  assets: [
    {
      id: 'near',
      title: 'Local background',
      kind: 'BACKGROUND_IMAGE',
      source: 'STATIC',
      url: '/media/near.jpg',
    },
    {
      id: 'external',
      title: 'YouTube catalog video',
      kind: 'BACKGROUND_VIDEO',
      url: 'https://youtube.com/watch?v=a',
      source: 'YOUTUBE',
    },
  ],
  update: vi.fn(),
}));

vi.mock('next-intl', () => ({ useTranslations: () => (key: string) => key }));
vi.mock('@/features/ambience/stores/ambience', () => ({ useAmbienceStore: () => state.store }));
vi.mock('@/features/ambience/api/catalog', () => ({
  useMediaAssetsQuery: () => ({ data: state.assets }),
}));
vi.mock('@/features/users', () => ({
  useUpdatePreferencesMutation: () => ({ mutate: state.update }),
}));
vi.mock('./ambience-player', () => ({ AmbiencePlayer: () => null }));
vi.mock('./canyon-ambience', () => ({ CanyonAmbience: () => null }));
vi.mock('./fireplace-ambience', () => ({ FireplaceAmbience: () => null }));

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.clearAllMocks();
});

it('skips the current scene and never shuffles to the saved YouTube link', () => {
  state.store.backgroundScene = 'CANYON';
  vi.spyOn(Math, 'random').mockReturnValue(0.5);
  render(<SceneBackgroundDrawer />);
  fireEvent.click(screen.getByRole('button', { name: 'pickBackground' }));
  expect(state.store.setSelection).toHaveBeenCalledExactlyOnceWith({
    backgroundAssetId: null,
    backgroundScene: 'FIREPLACE',
  });
  expect(state.update).toHaveBeenCalledExactlyOnceWith({
    ambience: { backgroundAssetId: null, backgroundScene: 'FIREPLACE' },
  });
});

it('shuffles to a catalog background via the same preference write as a manual selection', () => {
  state.store.backgroundScene = 'FIREPLACE';
  vi.spyOn(Math, 'random').mockReturnValue(0.99);
  render(<SceneBackgroundDrawer />);
  fireEvent.click(screen.getByRole('button', { name: 'pickBackground' }));
  expect(state.update).toHaveBeenCalledExactlyOnceWith({
    ambience: { backgroundAssetId: 'near', backgroundScene: 'NONE' },
  });
});
