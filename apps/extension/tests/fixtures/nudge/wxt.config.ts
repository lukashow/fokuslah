import { defineConfig } from 'wxt';

// QA-only post-opt-in installation. Never packaged in the product. The site is fulfilled by
// Playwright locally; no real account, host binding or browsing permission is fabricated in production.
export default defineConfig({
  manifestVersion: 3,
  manifest: {
    name: 'Fokuslah! isolated nudge QA',
    version: '0.0.1',
    default_locale: 'en',
    permissions: ['tabs', 'scripting', 'webNavigation'],
    host_permissions: ['https://nudge.fixture.test/*'],
    browser_specific_settings: { gecko: { id: 'nudge-qa@fokuslah.test' } },
  },
});
