import { test, expect } from '@playwright/test';
import { DEFAULT_PREFERENCES } from '@fokuslah/schemas';
import en from '../../messages/en.json';
import ms from '../../messages/ms.json';
import zh from '../../messages/zh-CN.json';

for (const [locale, m] of Object.entries({ en, ms, 'zh-CN': zh })) {
  test(
    '@smoke M4-03/M4-04 ' + locale + ' disclosure, fail-closed picker and metadata-only timeline',
    async ({ page, baseURL }) => {
      const origin = new URL(baseURL ?? '').origin,
        external: string[] = [],
        consent: string[] = [],
        attempts: string[] = [];
      const id = '40000000-0000-4000-8000-000000000001',
        user = { id, role: 'USER', displayName: 'Test' };
      const at = '2026-12-01T08:00:00.000Z';
      let enrichment = false,
        empty = false;
      await page.context().addCookies([{ url: origin, name: 'fk_auth', value: '1' }]);
      await page.addInitScript(() => {
        Object.defineProperty(navigator.mediaDevices, 'getDisplayMedia', {
          value: () => {
            document.documentElement.dataset.pickerInvoked = 'yes';
            throw Error('Unexpected picker');
          },
        });
      });
      const inspect = (value: string) => {
        const url = new URL(value);
        if (!['http:', 'https:', 'ws:', 'wss:'].includes(url.protocol)) return;
        const ws = url.protocol === 'ws:' || url.protocol === 'wss:';
        if (url.protocol === 'ws:') url.protocol = 'http:';
        if (url.protocol === 'wss:') url.protocol = 'https:';
        if (url.origin === origin) return;
        // playwright.config.ts serves our own realtime API separately from Next.
        // Only Engine.IO v4's exact Socket.IO endpoint is first-party on that port.
        if (
          url.origin === 'http://127.0.0.1:4317' &&
          url.pathname === '/socket.io/' &&
          url.searchParams.get('EIO') === '4' &&
          url.searchParams.get('transport') === (ws ? 'websocket' : 'polling')
        )
          return;
        external.push(url.origin + url.pathname);
      };
      page.context().on('request', (r) => inspect(r.url()));
      page.on('websocket', (socket) => inspect(socket.url()));
      await page.route('**/api/v1/**', async (route) => {
        const url = new URL(route.request().url()).pathname.slice('/api/v1'.length),
          method = route.request().method();
        const send = (json: unknown) => route.fulfill({ json });
        if (url === '/auth/refresh')
          return send({
            accessToken: 'test',
            accessTokenExpiresAt: '2099-01-01T00:00:00.000Z',
            user,
          });
        if (url === '/users/me') return send(user);
        if (url === '/users/me/preferences' && method === 'GET')
          return send({
            ...DEFAULT_PREFERENCES,
            screenConsentAt: at,
            browserEnrichmentConsentAt: enrichment ? at : null,
          });
        if (url === '/users/me/consents' && method === 'POST') {
          const type = route.request().postDataJSON().type;
          consent.push(type);
          if (type === 'BROWSER_ENRICHMENT') enrichment = true;
          return route.fulfill({ status: 204 });
        }
        if (url === '/users/me/consents/BROWSER_ENRICHMENT' && method === 'DELETE') {
          enrichment = false;
          return route.fulfill({ status: 204 });
        }
        if (url === '/tasks') return send({ items: [], total: 0 });
        if (url === '/focus-sessions/' + id + '/summary')
          return send({
            name: 'Reading',
            status: 'COMPLETED',
            startedAt: at,
            metrics: {
              focusSeconds: 0,
              productiveSeconds: 0,
              productivityPercent: null,
              violationCount: 0,
              breakSeconds: 0,
              pausedSeconds: 0,
              perTask: [],
            },
            goals: { daily: null, weekly: null, monthly: null },
            tasksCompleted: [],
            tasksAdded: [],
          });
        if (url === '/focus-sessions/' + id)
          return send({ session: { id, tasks: [], monitoringConfig: { components: ['SCREEN'] } } });
        if (url === '/focus-sessions/' + id + '/screen-checks')
          return send(
            empty
              ? []
              : [
                  {
                    id,
                    checkedAt: at,
                    relevance: 'RELEVANT',
                    category: null,
                    reasonCode: 'MATCHES_ACTIVITY',
                    confidence: 0.9,
                  },
                  {
                    id: id + '2',
                    checkedAt: at,
                    relevance: 'IRRELEVANT',
                    category: 'SOCIAL_MEDIA',
                    reasonCode: 'SOCIAL_FEED',
                    confidence: 0.8,
                  },
                ],
          );
        if (method === 'POST' && (url === '/screen-checks' || url === '/focus-sessions'))
          attempts.push(url);
        return route.fulfill({ status: 404 });
      });
      await page.goto('/' + locale + '/focus');
      const toggle = page.getByRole('checkbox', { name: m.screen.setup.select });
      await toggle.click();
      const dialog = page.getByRole('dialog', { name: m.screen.consent.title });
      await expect(dialog).toBeVisible();
      await dialog.getByRole('button', { name: m.screen.consent.cancel }).click();
      await expect(toggle).not.toBeChecked();
      expect(consent).toEqual([]);
      await toggle.click();
      await page.getByRole('button', { name: m.screen.consent.accept }).click();
      await expect(toggle).toBeChecked();
      await expect(page.getByText(m.screen.binding.MISSING)).toBeVisible();
      await expect(page.getByText(m.screen.fallbackDisclosure)).toBeVisible();
      await expect(page.getByRole('button', { name: m.screen.fallbackAccept })).toBeVisible();
      await expect(
        page.getByRole('button', { name: m.focus.setup.start, exact: true }),
      ).toBeDisabled();
      await page.getByRole('button', { name: m.screen.retry }).click();
      expect(await page.locator('html').getAttribute('data-picker-invoked')).toBeNull();
      await toggle.click();
      await expect(
        page.getByRole('button', { name: m.focus.setup.start, exact: true }),
      ).toBeEnabled();
      expect(consent).toEqual(['SCREEN_MONITORING']);
      expect(attempts).toEqual([]);
      await page.goto('/' + locale + '/focus/session/' + id + '/summary');
      await expect(page.getByRole('heading', { name: m.screen.timeline.title })).toBeVisible();
      await expect(page.getByText(m.screen.verdict.RELEVANT, { exact: true })).toBeVisible();
      const rows = page
        .getByRole('list')
        .filter({ hasText: m.screen.timeline.reason.MATCHES_ACTIVITY });
      await expect(rows.last().getByRole('listitem').first()).toContainText(
        m.screen.timeline.reason.MATCHES_ACTIVITY,
      );
      await expect(
        page.getByRole('listitem').filter({ hasText: m.screen.timeline.reason.SOCIAL_FEED }),
      ).toContainText(m.catalog.category.SOCIAL_MEDIA);
      empty = true;
      const history = page.waitForResponse(
        (r) => r.url().endsWith('/screen-checks') && r.status() === 200,
      );
      await page.reload();
      await history;
      await expect(page.getByRole('heading', { name: m.screen.timeline.title })).toHaveCount(0);
      await expect(page.getByText(m.screen.timeline.empty)).toHaveCount(0);
      await page.goto('/' + locale + '/settings/monitoring');
      await expect(page.getByText(m.screen.settings.enrichmentDisclosure)).toBeVisible();
      await page.getByRole('button', { name: m.screen.settings.enrichmentGrant }).click();
      await page.getByRole('button', { name: m.screen.settings.enrichmentRevoke }).click();
      await expect(
        page.getByRole('button', { name: m.screen.settings.enrichmentGrant }),
      ).toBeVisible();
      expect(consent).toEqual(['SCREEN_MONITORING', 'BROWSER_ENRICHMENT']);
      await expect(page.getByRole('button', { name: m.screen.settings.revoke })).toBeVisible();
      expect(external).toEqual([]);
    },
  );
}
