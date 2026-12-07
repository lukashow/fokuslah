import type { ReactNode } from 'react';
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { APP_ROUTES } from '@fokuslah/shared';
import { FocusProctoringPanel, type ProctoringSelection } from './focus-proctoring-panel';

const fixture = vi.hoisted(() => ({
  companion: {
    state: { kind: 'idle' } as { kind: string },
    offer: vi.fn(),
    cancel: vi.fn(),
    busy: false,
    errorCode: null as string | null,
    secondsLeft: 0,
  },
  devices: {
    isSuccess: true,
    data: [] as Array<{
      id: string;
      type: 'BROWSER_EXTENSION' | 'ANDROID';
      revokedAt: string | null;
      online: boolean;
    }>,
    refetch: vi.fn(),
  },
  installations: { isSuccess: true, data: [] as Array<{ id: string; online: boolean }> },
  calibrated: { calibrated: false, calibratedAt: null as number | null, clear: vi.fn() },
  screen: {
    selected: false,
    dialog: false,
    pending: false,
    error: false,
    select: vi.fn(),
    accept: vi.fn(),
    dismiss: vi.fn(),
    control: {
      share: null as null | { surface: 'monitor' | 'window' },
      pick: vi.fn(),
      picking: false,
      failure: false,
      notShared: false,
    },
  },
  push: vi.fn(),
  getUserMedia: vi.fn(),
  enumerateDevices: vi.fn(),
}));

vi.mock('next-intl', () => ({
  useLocale: () => 'en',
  useTranslations: () => Object.assign((key: string) => key, { has: () => true }),
  useFormatter: () => ({ dateTime: () => '5 Dec 2026' }),
}));
vi.mock('@/lib/env', () => ({ isBrowserEnforcementEnabled: () => true }));
vi.mock('@/i18n/navigation', () => ({
  useRouter: () => ({ push: fixture.push }),
  Link: ({
    children,
    href,
    onClick,
  }: {
    children?: ReactNode;
    href: string;
    onClick?: () => void;
  }) => (
    <a href={href} onClick={onClick}>
      {children}
    </a>
  ),
}));
vi.mock('@/components/design', () => ({
  Surface: ({ children }: { children?: ReactNode }) => <div>{children}</div>,
  Badge: ({ children }: { children?: ReactNode }) => <span>{children}</span>,
  PillButton: ({
    children,
    onClick,
    disabled,
  }: {
    children?: ReactNode;
    onClick?: () => void;
    disabled?: boolean;
  }) => (
    <button type="button" onClick={onClick} disabled={disabled}>
      {children}
    </button>
  ),
}));
vi.mock('@fokuslah/ui', () => ({
  Icon: ({ name, className }: { name: string; className?: string }) => (
    <span data-icon={name} className={className} />
  ),
}));
vi.mock('@/features/devices/hooks', () => ({
  useCompanionOffer: () => fixture.companion,
  useDevicesQuery: () => fixture.devices,
}));
vi.mock('@/features/enforcement/blocking-api', () => ({
  useBrowserInstallations: () => fixture.installations,
}));
vi.mock('@/features/attention-monitoring/components/use-local-webcam-calibration', () => ({
  useLocalWebcamCalibration: () => fixture.calibrated,
}));
vi.mock('@/features/screen-monitoring/components/consent-dialog', () => ({
  ScreenConsentDialog: () => null,
}));

const emptySelection: ProctoringSelection = {
  mobileAppBlocking: false,
  components: [],
};

function renderPanel(
  overrides: Partial<ProctoringSelection> = {},
  onChange = vi.fn(),
  cameraConsented = false,
  onFaceReadyChange = vi.fn(),
) {
  render(
    <FocusProctoringPanel
      selection={{ ...emptySelection, ...overrides }}
      cameraConsented={cameraConsented}
      onFaceReadyChange={onFaceReadyChange}
      onSelectionChange={onChange}
      // The panel only reads the fields declared by useScreenSetup.
      screen={fixture.screen as unknown as Parameters<typeof FocusProctoringPanel>[0]['screen']}
    />,
  );
  return onChange;
}

const card = (method: string) =>
  screen.getByRole('button', { name: new RegExp(`methods\\.${method}`) });

afterEach(() => cleanup());

beforeEach(() => {
  vi.clearAllMocks();
  fixture.companion.state = { kind: 'idle' };
  fixture.companion.secondsLeft = 0;
  fixture.devices = { isSuccess: true, data: [], refetch: vi.fn() };
  fixture.installations = { isSuccess: true, data: [] };
  fixture.calibrated = { calibrated: false, calibratedAt: null, clear: vi.fn() };
  fixture.screen = {
    ...fixture.screen,
    selected: false,
    dialog: false,
    control: { ...fixture.screen.control, share: null },
  };
  HTMLDialogElement.prototype.showModal = function () {
    this.open = true;
  };
  HTMLDialogElement.prototype.close = function () {
    this.open = false;
  };
  fixture.enumerateDevices.mockReset().mockResolvedValue([{ kind: 'videoinput' }]);
  Object.defineProperty(navigator, 'mediaDevices', {
    configurable: true,
    value: Object.assign(new EventTarget(), {
      getUserMedia: fixture.getUserMedia,
      enumerateDevices: fixture.enumerateDevices,
    }),
  });
  Object.defineProperty(navigator, 'permissions', {
    configurable: true,
    value: undefined,
  });
});

describe('Focus Proctoring cards', () => {
  it('shows the five methods with their not-ready status', () => {
    renderPanel();
    for (const method of ['screen', 'faceGaze', 'browserBlocking', 'mobileAppBlocking', 'hand']) {
      expect(card(method)).toBeTruthy();
    }
    expect(screen.getByTestId('proctoring-selected-count').getAttribute('data-selected')).toBe('0');
    expect(screen.getByText('status.screenNotShared')).toBeTruthy();
    expect(screen.getByText('status.notCalibrated')).toBeTruthy();
    expect(screen.getByText('status.extensionNotReady')).toBeTruthy();
    expect(screen.getByText('status.appNotConnected')).toBeTruthy();
    expect(screen.getByText('status.cameraNotReady')).toBeTruthy();
  });

  it('marks ready methods with a strong selected inversion and the n/5 count', () => {
    fixture.installations = { isSuccess: true, data: [{ id: 'ext-1', online: true }] };
    fixture.devices = {
      isSuccess: true,
      data: [{ id: 'and-1', type: 'ANDROID', revokedAt: null, online: true }],
      refetch: vi.fn(),
    };
    fixture.calibrated = { calibrated: true, calibratedAt: Date.now(), clear: vi.fn() };
    fixture.companion.state = { kind: 'connected' };
    renderPanel({ mobileAppBlocking: true, components: ['HAND'] });

    expect(screen.getByText('status.extensionConnected')).toBeTruthy();
    expect(screen.getByText('status.faceSetupNeeded')).toBeTruthy();
    expect(screen.getByText('status.appConnected')).toBeTruthy();
    expect(screen.getByText('status.cameraReady')).toBeTruthy();
    expect(card('browserBlocking').getAttribute('aria-pressed')).toBeNull();
    expect(card('mobileAppBlocking').getAttribute('aria-pressed')).toBe('true');
    expect(card('hand').getAttribute('aria-pressed')).toBe('true');
    expect(card('mobileAppBlocking').className).toContain('bg-ink');
    expect(card('mobileAppBlocking').className).toContain('text-white');
    expect(screen.getByTestId('proctoring-selected-count').getAttribute('data-selected')).toBe('3');
  });

  it('counts screen and face/gaze as separate selected methods', () => {
    fixture.screen.selected = true;
    fixture.screen.control.share = { surface: 'monitor' };
    renderPanel({ components: ['FACE', 'GAZE'] });
    expect(screen.getByTestId('proctoring-selected-count').getAttribute('data-selected')).toBe('2');
    expect(card('screen').getAttribute('aria-pressed')).toBe('true');
    expect(card('faceGaze').getAttribute('aria-pressed')).toBe('true');
  });

  it('shows an online browser extension as connected without toggling it', () => {
    fixture.installations = { isSuccess: true, data: [{ id: 'ext-1', online: true }] };
    const onChange = renderPanel();
    expect(screen.getByText('status.extensionConnected')).toBeTruthy();
    expect(screen.getByTestId('proctoring-selected-count').getAttribute('data-selected')).toBe('1');
    expect(card('browserBlocking').className).toContain('bg-ink');
    fireEvent.click(card('browserBlocking'));
    expect(onChange).not.toHaveBeenCalled();
    expect(card('browserBlocking').getAttribute('aria-pressed')).toBeNull();
  });

  it('toggles mobile app blocking independently without starting hand detection', () => {
    fixture.devices = {
      isSuccess: true,
      data: [{ id: 'and-1', type: 'ANDROID', revokedAt: null, online: true }],
      refetch: vi.fn(),
    };
    fixture.companion.state = { kind: 'idle' };
    const onChange = renderPanel();
    expect(screen.getByText('status.appConnected')).toBeTruthy();
    expect(screen.getByText('status.cameraNotReady')).toBeTruthy();

    fireEvent.click(card('mobileAppBlocking'));
    expect(onChange).toHaveBeenCalledWith({
      ...emptySelection,
      mobileAppBlocking: true,
      components: [],
    });
    expect(fixture.companion.offer).not.toHaveBeenCalled();
    expect(document.getElementById('companion-offer-heading')).toBeNull();
  });

  it('opens setup without toggling a saved Android preference when the device is offline', () => {
    fixture.devices = {
      isSuccess: true,
      data: [{ id: 'and-1', type: 'ANDROID', revokedAt: null, online: false }],
      refetch: vi.fn(),
    };
    const onChange = renderPanel({ mobileAppBlocking: true });
    expect(card('mobileAppBlocking').getAttribute('aria-pressed')).toBe('false');
    fireEvent.click(card('mobileAppBlocking'));
    expect(document.getElementById('android-install-heading')).not.toBeNull();
    expect(onChange).not.toHaveBeenCalled();
  });

  it('opens the install dialog for a missing extension instead of selecting it', () => {
    const onChange = renderPanel();
    fireEvent.click(card('browserBlocking'));
    expect(onChange).not.toHaveBeenCalled();
    expect(document.getElementById('extension-install-heading')?.textContent).toBe('title');
    const extensionDialog = document.getElementById('extension-install-heading')?.closest('dialog');
    expect(extensionDialog).toBeTruthy();
    expect(within(extensionDialog as HTMLElement).getByText('body')).toBeTruthy();
    expect(
      within(extensionDialog as HTMLElement)
        .getByRole('link', { name: /chrome/ })
        .getAttribute('href'),
    ).toBe('https://chromewebstore.google.com/detail/fokuslah/icplnblgggnhmgelhidpmgpogaabbhdj');
    expect(
      within(extensionDialog as HTMLElement)
        .getByRole('link', { name: /firefox/ })
        .getAttribute('href'),
    ).toBe('https://addons.mozilla.org/en-US/firefox/addon/fokuslah/');
  });

  it('opens the Android install dialog without triggering a companion offer when no Android device is registered', () => {
    const onChange = renderPanel();
    fireEvent.click(card('mobileAppBlocking'));
    expect(onChange).not.toHaveBeenCalled();
    expect(fixture.companion.offer).not.toHaveBeenCalled();
    expect(document.getElementById('android-install-heading')?.textContent).toBe('title');
    expect(document.getElementById('companion-offer-heading')).toBeNull();
  });

  it('opens the 120-second phone popup only for hand tracking when camera companion is not connected', async () => {
    fixture.companion.state = { kind: 'waiting' };
    fixture.companion.secondsLeft = 120;
    renderPanel();
    fireEvent.click(card('hand'));
    expect(document.getElementById('companion-offer-heading')?.textContent).toBe('title');
    expect(screen.getByText('120')).toBeTruthy();
  });

  it('starts a companion offer when hand tracking opens the phone popup', async () => {
    renderPanel();
    fireEvent.click(card('hand'));
    await waitFor(() => expect(fixture.companion.offer).toHaveBeenCalledTimes(1));
  });

  it('refreshes registered devices from the mobile app blocking card action without opening the install dialog', () => {
    const refetch = vi.fn();
    fixture.devices = {
      isSuccess: true,
      data: [{ id: 'and-1', type: 'ANDROID', revokedAt: null, online: true }],
      refetch,
    };
    const onChange = renderPanel();
    const mobileCard = card('mobileAppBlocking').parentElement as HTMLElement;
    fireEvent.click(within(mobileCard).getByRole('button', { name: 'actions.refresh' }));
    expect(refetch).toHaveBeenCalledTimes(1);
    expect(document.getElementById('android-install-heading')).toBeNull();
    expect(onChange).not.toHaveBeenCalled();
  });

  it('opens calibration from the face card recalibrate action without toggling the method', () => {
    fixture.calibrated = { calibrated: true, calibratedAt: Date.now(), clear: vi.fn() };
    const onChange = renderPanel();
    const faceCard = card('faceGaze').parentElement as HTMLElement;
    fireEvent.click(within(faceCard).getByRole('button', { name: 'actions.recalibrate' }));
    expect(fixture.push).toHaveBeenCalledWith(APP_ROUTES.FOCUS_CALIBRATE);
    expect(onChange).not.toHaveBeenCalled();
  });

  it('selects only HAND when finishing the companion dialog', () => {
    fixture.companion.state = { kind: 'connected' };
    const onChange = renderPanel();
    // Clicking hand while connected toggles HAND directly without touching mobileAppBlocking
    fireEvent.click(card('hand'));
    expect(onChange).toHaveBeenCalledWith({
      ...emptySelection,
      mobileAppBlocking: false,
      components: ['HAND'],
    });
  });

  it.each([
    ['granted', true, true],
    ['prompt', true, false],
    ['denied', true, false],
    ['granted', false, false],
  ] as const)(
    'checks readiness without starting capture (%s, consent %s)',
    async (state, consent, ready) => {
      fixture.calibrated = { calibrated: true, calibratedAt: Date.now(), clear: vi.fn() };
      const permission = Object.assign(new EventTarget(), { state });
      const query = vi.fn().mockResolvedValue(permission);
      Object.defineProperty(navigator, 'permissions', { configurable: true, value: { query } });
      const onFaceReadyChange = vi.fn();
      renderPanel({}, vi.fn(), consent, onFaceReadyChange);
      await waitFor(() => expect(query).toHaveBeenCalledWith({ name: 'camera' }));
      await waitFor(() => expect(onFaceReadyChange).toHaveBeenLastCalledWith(ready));
      expect(fixture.getUserMedia).not.toHaveBeenCalled();
      expect(fixture.screen.select).not.toHaveBeenCalled();
      expect(fixture.companion.offer).not.toHaveBeenCalled();
    },
  );

  it('clears readiness when the granted camera is unplugged without starting capture', async () => {
    fixture.calibrated = { calibrated: true, calibratedAt: Date.now(), clear: vi.fn() };
    const permission = Object.assign(new EventTarget(), { state: 'granted' });
    const query = vi.fn().mockResolvedValue(permission);
    Object.defineProperty(navigator, 'permissions', { configurable: true, value: { query } });
    const onFaceReadyChange = vi.fn();
    renderPanel({}, vi.fn(), true, onFaceReadyChange);
    await waitFor(() => expect(onFaceReadyChange).toHaveBeenLastCalledWith(true));
    fixture.enumerateDevices.mockResolvedValue([]);
    act(() => {
      navigator.mediaDevices.dispatchEvent(new Event('devicechange'));
    });
    await waitFor(() => expect(onFaceReadyChange).toHaveBeenLastCalledWith(false));
    expect(fixture.getUserMedia).not.toHaveBeenCalled();
  });

  it('asks for camera access then opens calibration when face tracking is not calibrated', async () => {
    const stop = vi.fn();
    fixture.getUserMedia.mockResolvedValue({ getTracks: () => [{ stop }] });
    renderPanel();
    fireEvent.click(card('faceGaze'));
    await waitFor(() => expect(fixture.push).toHaveBeenCalledWith(APP_ROUTES.FOCUS_CALIBRATE));
    expect(fixture.getUserMedia).toHaveBeenCalledWith({ audio: false, video: true });
    expect(stop).toHaveBeenCalled();
  });
});
