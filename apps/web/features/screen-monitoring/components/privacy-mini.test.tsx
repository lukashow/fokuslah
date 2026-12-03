import { act, fireEvent, render, screen, within } from '@testing-library/react';
vi.mock('next-intl', () => ({ useTranslations: () => (key: string) => key }));
import { afterEach, expect, it, vi } from 'vitest';

import { PrivacyMini } from './privacy-mini';
import { ScreenLease } from '../screen-lease';

afterEach(() => {
  vi.unstubAllGlobals();
});
it('AC-SCR-20: Mini and its focused shortcut toggle the same live share without stopping it', async () => {
  const frame = document.createElement('iframe');
  document.body.append(frame);
  const mini = frame.contentWindow;
  if (!mini) throw new Error('Missing fixture document');
  const close = vi.spyOn(mini, 'close').mockImplementation(() => undefined);
  vi.stubGlobal('documentPictureInPicture', { requestWindow: async () => mini });
  const lease = new ScreenLease(),
    stop = vi.fn();
  lease.attach('a', 'session', { surface: 'window', isLive: () => true, stop, capture: vi.fn() });
  const ui = render(<PrivacyMini lease={lease} owner="a" session="session" paused={false} />);
  await act(async () => {
    fireEvent.click(screen.getByRole('button', { name: 'miniTitle' }));
  });
  fireEvent.click(within(mini.document.body).getByRole('button', { name: 'live.pauseChecks' }));
  expect(lease.checksPaused('a', 'session')).toBe(true);
  fireEvent.keyDown(mini.document.body, { code: 'KeyP', altKey: true, shiftKey: true });
  expect(lease.checksPaused('a', 'session')).toBe(false);
  expect(stop).not.toHaveBeenCalled();
  ui.unmount();
  expect(close).toHaveBeenCalled();
  frame.remove();
});
