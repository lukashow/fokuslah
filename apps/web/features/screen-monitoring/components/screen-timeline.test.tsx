import { describe, it, expect, vi } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { NextIntlClientProvider } from 'next-intl';
import { SCREEN_REASON_CODES } from '@fokuslah/shared';
import en from '../../../messages/en.json';
import ms from '../../../messages/ms.json';
import zh from '../../../messages/zh-CN.json';
import { ScreenTimeline } from './screen-timeline';
// The shared design barrel also exports PillLink; this view uses no Next router.
vi.mock('@/i18n/navigation', () => ({ Link: 'a' }));
const model = vi.hoisted(() => ({ read: vi.fn() }));
vi.mock('../api/screen-checks', () => ({ useScreenHistory: model.read }));
describe('AC-SCR-22 owner history presentation', () => {
  for (const [locale, messages] of Object.entries({ en, ms, 'zh-CN': zh })) {
    const view = () =>
      renderToStaticMarkup(
        <NextIntlClientProvider locale={locale} timeZone="UTC" messages={messages}>
          <ScreenTimeline sessionId="fixture" />
        </NextIntlClientProvider>,
      );
    it('maps all shared reasons and nullable category in ' + locale, () => {
      model.read.mockReturnValue({
        isSuccess: true,
        data: SCREEN_REASON_CODES.map((reasonCode, i) => ({
          id: String(i),
          checkedAt: '2026-12-01T12:00:00Z',
          category: i === 0 ? 'SOCIAL_MEDIA' : null,
          relevance: 'RELEVANT',
          reasonCode,
        })),
      });
      const html = view();
      for (const code of SCREEN_REASON_CODES) {
        expect(html).toContain(messages.screen.timeline.reason[code]);
        expect(html).not.toContain(code);
      }
      expect(html).toContain(messages.catalog.category.SOCIAL_MEDIA);
      expect(html).toContain(messages.screen.timeline.title);
    });
    it('hides only successful empty history, not loading or a retryable error in ' + locale, () => {
      model.read.mockReturnValue({ isSuccess: true, data: [] });
      expect(view()).toBe('');
      model.read.mockReturnValue({ isPending: true });
      expect(view()).toContain('role="status"');
      model.read.mockReturnValue({ isError: true });
      expect(view()).toContain(messages.screen.retry);
    });
  }
});
