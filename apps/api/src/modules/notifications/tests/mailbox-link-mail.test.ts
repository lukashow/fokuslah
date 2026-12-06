import { describe, expect, it } from 'vitest';
import { mailboxLinkMessage } from '../mailbox-link-mail';

describe.each(['en', 'ms', 'zh-CN'] as const)('mailbox linking mail (%s)', (locale) => {
  it.each(['google.com', 'github.com', 'password'] as const)(
    'confirms %s only on a first-party action page',
    (method) => {
      const owner = { locale, method, verifiedMailbox: 'owner@example.test' };
      const secret = 'a'.repeat(43);
      const msg = mailboxLinkMessage('http://localhost:3000', {
        ...owner,
        kind: 'confirmation',
        confirmation: secret,
      });
      const link = new URL(msg.text.split('\n\n').at(-1) ?? '');
      expect(link.origin + link.pathname + link.search).toBe(
        `http://localhost:3000/${locale}/auth/action?mode=mailboxLink`,
      );
      expect(new URLSearchParams(link.hash.slice(1)).get('confirmation')).toBe(secret);
      expect(new URLSearchParams(link.hash.slice(1)).get('method')).toBe(method);
      const notice = mailboxLinkMessage(link.origin, { ...owner, kind: 'connected' });
      expect(notice.text).not.toContain(secret);
      expect(notice.text).not.toContain('http');
    },
  );
});
