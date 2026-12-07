// @vitest-environment jsdom
import { cleanup, render, screen, within } from '@testing-library/react';
import { NextIntlClientProvider } from 'next-intl';
import { afterEach, expect, it } from 'vitest';
import en from '../../messages/en.json';
import { LandingFooter } from './landing-footer';

afterEach(cleanup);

it('shows only the brand, legal links and copyright in the public footer', () => {
  render(
    <NextIntlClientProvider locale="en" messages={en} timeZone="UTC">
      <LandingFooter />
    </NextIntlClientProvider>,
  );
  const footer = within(screen.getByRole('contentinfo'));
  const links = footer.getAllByRole('link');
  expect(links.map((link) => link.getAttribute('href'))).toEqual(['/', '/en/privacy', '/en/terms']);
  expect(footer.getByText(/All Rights Reserved/i)).toBeTruthy();
});
