import { LOCALES } from '@fokuslah/shared';
import { describe, expect, it } from 'vitest';
import { CRITICAL_EMAIL_TYPES, EMAIL_TEMPLATES } from '../email-templates';

const link = 'https://app.example.test/en/settings/security';

describe('critical email templates', () => {
  it.each(CRITICAL_EMAIL_TYPES.flatMap((type) => LOCALES.map((locale) => ({ type, locale }))))(
    '$type in $locale renders subject, html and text with only approved remote assets',
    ({ type, locale }) => {
      const email = EMAIL_TEMPLATES[type][locale]({ link });
      // Snapshot per type × locale so copy changes are reviewed deliberately (notifications.md §11).
      expect(email).toMatchSnapshot();
      expect(email.subject.length).toBeGreaterThan(3);
      expect(email.html).toContain('href="https://app.example.test/en/settings/security"');
      expect(email.text).toContain(link);
      expect(email.html).not.toContain('<img');
      // Remote assets: Google Fonts CSS only (user-approved typography);
      // fonts.gstatic.com is referenced via preconnect, and no other remote
      // host may appear anywhere in the email.
      expect(email.html).not.toContain('<script');
      expect(email.html).toMatch(
        /^[\s\S]*fonts\.googleapis\.com[\s\S]*$/,
      );
      expect(email.html).not.toMatch(
        /https?:\/\/(?!fonts\.(googleapis|gstatic)\.com|app\.example\.test)/,
      );
    },
  );

  it('localizes the subject for the recipient (AC-NTF-06)', () => {
    expect(EMAIL_TEMPLATES.EMAIL_VERIFICATION.en({}).subject).toBe('Verify your email');
    expect(EMAIL_TEMPLATES.EMAIL_VERIFICATION.ms({}).subject).toBe('Sahkan emel anda');
    expect(EMAIL_TEMPLATES.EMAIL_VERIFICATION['zh-CN']({}).subject).toBe('验证你的邮箱');
  });

  it('omits the button when no link is provided and escapes query markup', () => {
    expect(EMAIL_TEMPLATES.PASSWORD_CHANGED.en({}).html).not.toContain('<a ');
    const escaped = EMAIL_TEMPLATES.PASSWORD_RESET.en({
      link: 'https://app.example.test/x?a=1&b=2',
    });
    expect(escaped.html).toContain('a=1&amp;b=2');
  });
});
