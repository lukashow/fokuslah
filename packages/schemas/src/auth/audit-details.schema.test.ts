import { expect, it } from 'vitest';
import { AuditDetailsSchema } from './audit-details.schema';

it('records only known, non-sensitive before/after catalog data', () => {
  expect(
    AuditDetailsSchema.safeParse({ before: { isActive: false }, after: { isActive: true } })
      .success,
  ).toBe(true);
  for (const details of [
    { email: 'user@example.test' },
    { before: { title: 'private document' } },
    { after: { itemCount: 'secret' } },
    { after: { source: 'private URL' } },
  ]) {
    expect(AuditDetailsSchema.safeParse(details).success).toBe(false);
  }
});
