import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { useAmbienceStore } from '../stores/ambience';
import { AmbiencePlayer } from './ambience-player';

vi.mock('next-intl', () => ({
  useTranslations: (namespace: string) => (key: string) => `${namespace}.${key}`,
}));
vi.mock('@/features/users', () => ({
  useUpdatePreferencesMutation: () => ({ mutate: vi.fn() }),
}));
vi.mock('../api/catalog', () => ({
  useMediaAssetsQuery: () => ({
    data: [
      { id: 'track-1', title: 'Rain', kind: 'MUSIC', url: '/rain.mp3', source: 'BUILT_IN' },
      { id: 'track-2', title: 'Cafe', kind: 'MUSIC', url: '/cafe.mp3', source: 'BUILT_IN' },
    ],
  }),
}));

beforeEach(() => {
  useAmbienceStore.setState({
    musicAssetId: 'track-1',
    currentId: 'track-1',
    isPlaying: false,
    loop: 'off',
    shuffle: false,
    streamVolume: 50,
  });
});

afterEach(() => cleanup());

it('shows the selected track and cycles loop and shuffle with icon buttons', () => {
  render(<AmbiencePlayer />);

  expect(screen.getByText('Rain')).toBeTruthy();
  const loop = screen.getByRole('button', { name: 'ambience.player.loop' });
  const shuffle = screen.getByRole('button', { name: 'ambience.player.shuffle' });
  expect(loop.getAttribute('aria-pressed')).toBe('false');
  expect(shuffle.getAttribute('aria-pressed')).toBe('false');

  fireEvent.click(loop);
  expect(useAmbienceStore.getState().loop).toBe('all');
  expect(loop.getAttribute('aria-pressed')).toBe('true');

  fireEvent.click(loop);
  expect(useAmbienceStore.getState().loop).toBe('one');

  fireEvent.click(shuffle);
  expect(useAmbienceStore.getState().shuffle).toBe(true);
  expect(shuffle.getAttribute('aria-pressed')).toBe('true');
});

it('renders nothing when no track is selected', () => {
  useAmbienceStore.setState({ musicAssetId: null, currentId: null });
  render(<AmbiencePlayer />);
  expect(screen.queryByTestId('ambience-player')).toBeNull();
});
