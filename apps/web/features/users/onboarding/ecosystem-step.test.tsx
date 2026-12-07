import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import type { ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const fixture = vi.hoisted(() => ({
  devices: undefined as
    | {
        data: Array<{ type: string; revokedAt: string | null; online: boolean }>;
        isPending: boolean;
      }
    | undefined,
  installations: undefined as { data: Array<{ id: string }>; isPending: boolean } | undefined,
}));

vi.mock('next-intl', () => ({
  useTranslations: () => (key: string) => key,
}));
vi.mock('@/components/design', () => ({
  Badge: ({ children }: { children?: ReactNode }) => <span>{children}</span>,
  PillButton: ({
    children,
    onClick,
    type = 'button',
  }: {
    children?: ReactNode;
    onClick?: () => void;
    type?: 'button' | 'submit';
  }) => (
    <button type={type} onClick={onClick}>
      {children}
    </button>
  ),
  pillButtonClasses: () => '',
}));
vi.mock('@/features/devices', () => ({
  useDevicesQuery: () => fixture.devices,
}));
vi.mock('@/features/enforcement/blocking-api', () => ({
  useBrowserInstallations: () => fixture.installations,
}));

const { EcosystemStep } = await import('./ecosystem-step');

beforeEach(() => {
  fixture.devices = { data: [], isPending: false };
  fixture.installations = { data: [], isPending: false };
  Object.defineProperty(navigator, 'mediaDevices', {
    configurable: true,
    value: {
      getUserMedia: vi.fn(),
      getDisplayMedia: vi.fn(),
      enumerateDevices: vi.fn().mockResolvedValue([{ kind: 'videoinput' }]),
    },
  });
  Object.defineProperty(window, 'isSecureContext', { configurable: true, value: true });
  HTMLDialogElement.prototype.showModal = function () {
    this.setAttribute('open', '');
  };
  HTMLDialogElement.prototype.close = function () {
    this.removeAttribute('open');
  };
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe('EcosystemStep', () => {
  it('lists all five proctoring methods with live browser and companion status', async () => {
    render(<EcosystemStep />);

    for (const title of [
      'headTracking.title',
      'screenMonitoring.title',
      'appBlocking.title',
      'handDetection.title',
      'websiteBlocking.title',
    ]) {
      expect(screen.getByText(title)).toBeTruthy();
    }

    expect(await screen.findByText('status.cameraReady')).toBeTruthy();
    expect(await screen.findByText('status.screenReady')).toBeTruthy();
    expect(screen.getAllByText('status.notConfigured').length).toBe(2);
    expect(screen.getByText('status.extensionUnavailable')).toBeTruthy();
  });

  it('counts logged-in Android devices and offers setup on both install paths', async () => {
    fixture.devices = {
      data: [{ type: 'ANDROID', revokedAt: null, online: true }],
      isPending: false,
    };
    render(<EcosystemStep />);

    expect(screen.getByText('status.loggedIn')).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'actions.configure' }));
    expect(document.querySelector('dialog')?.hasAttribute('open')).toBe(true);

    fireEvent.click(screen.getByRole('button', { name: /audiences.invited.title/ }));
    expect(screen.getByText('invited.steps.link')).toBeTruthy();
    expect(screen.getByText('invited.steps.install')).toBeTruthy();
    expect(screen.getAllByText('title').length).toBeGreaterThan(0);

    fireEvent.click(screen.getByRole('button', { name: 'back' }));
    fireEvent.click(screen.getByRole('button', { name: /audiences.public.title/ }));
    expect(screen.getByText('public.title')).toBeTruthy();
    expect(screen.getByText('public.adbNote')).toBeTruthy();
    expect(screen.getAllByText('title').length).toBeGreaterThan(0);
  });
});
