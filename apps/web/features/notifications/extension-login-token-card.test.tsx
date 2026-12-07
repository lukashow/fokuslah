import type { ReactNode } from 'react';
import { render, screen } from '@testing-library/react';
import { expect, it, vi } from 'vitest';
import { ExtensionLoginTokenCard } from './extension-login-token-card';

vi.mock('next-intl', () => ({ useTranslations: () => (key: string) => key }));
vi.mock('@/i18n/navigation', () => ({
  Link: ({ children, href }: { children?: ReactNode; href: string }) => <a href={href}>{children}</a>,
}));

it('links to the shared token manager rather than generating a second token', () => {
  render(<ExtensionLoginTokenCard />);
  expect(screen.getByRole('link', { name: 'manage' }).getAttribute('href')).toBe('/settings/account');
  expect(screen.queryByRole('button')).toBeNull();
});
