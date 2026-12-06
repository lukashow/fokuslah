import { expect, it, vi } from 'vitest';
import { openSignInMethod } from './open-sign-in-method';

const href = 'https://app.example.test/en/login?link=1&method=github.com';

it('uses a full same-tab navigation when the Connect popup is blocked', () => {
  const assign = vi.fn();
  const open = vi.fn().mockReturnValue(null);
  openSignInMethod(href, { open, location: { assign } as unknown as Location });
  expect(open).toHaveBeenCalledWith('about:blank', '_blank', 'popup,width=560,height=720');
  expect(assign).toHaveBeenCalledWith(href);
});

it('isolates the popup before loading the auth document and leaves the Account tab open', () => {
  const assign = vi.fn();
  const popup = {
    opener: {},
    location: { replace: vi.fn(() => expect(popup.opener).toBeNull()) },
  };
  openSignInMethod(href, {
    open: vi.fn().mockReturnValue(popup),
    location: { assign } as unknown as Location,
  });
  expect(popup.location.replace).toHaveBeenCalledWith(href);
  expect(assign).not.toHaveBeenCalled();
});
