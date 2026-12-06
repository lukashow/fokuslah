import { describe, expect, it } from 'vitest';
import { MailboxLinkCompleteSchema, MailboxLinkStartSchema } from './mailbox-linking.schema';

const email = 'person@example.test';
const confirmation = 'A'.repeat(43);

describe('CR-0040 mailbox linking boundaries', () => {
  it('starts password setup with just the email and rejects password preselection', () => {
    expect(MailboxLinkStartSchema.safeParse({ method: 'password', email }).success).toBe(true);
    expect(
      MailboxLinkStartSchema.safeParse({ method: 'password', email, password: 'SomePassword123' })
        .success,
    ).toBe(false);
  });

  it.each(['google.com', 'github.com'])('does not accept a claimed %s identity', (method) => {
    expect(MailboxLinkStartSchema.safeParse({ method }).success).toBe(true);
    expect(MailboxLinkStartSchema.safeParse({ method, email }).success).toBe(false);
    expect(MailboxLinkCompleteSchema.safeParse({ method, confirmation }).success).toBe(true);
    expect(
      MailboxLinkCompleteSchema.safeParse({ method, confirmation, providerSubject: 'other' })
        .success,
    ).toBe(false);
  });

  it('requires the confirmation code and a policy-valid password at completion', () => {
    const input = { method: 'password', confirmation, password: 'SomePassword123' };
    expect(MailboxLinkCompleteSchema.safeParse(input).success).toBe(true);
    expect(MailboxLinkCompleteSchema.safeParse({ ...input, confirmation: 'short' }).success).toBe(
      false,
    );
    expect(MailboxLinkCompleteSchema.safeParse({ ...input, password: 'short' }).success).toBe(false);
    expect(MailboxLinkCompleteSchema.safeParse({ ...input, email }).success).toBe(false);
  });
});
