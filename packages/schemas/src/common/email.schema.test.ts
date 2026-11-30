import { describe, expect, it } from 'vitest';
import { EmailSchema } from './email.schema';

describe('EmailSchema', () => {
  it('trims and lower-cases the address', () => {
    expect(EmailSchema.parse('  Foo@Example.COM ')).toBe('foo@example.com');
  });

  it('rejects malformed addresses', () => {
    expect(() => EmailSchema.parse('not-an-email')).toThrow();
  });

  it('rejects addresses longer than 254 characters', () => {
    expect(() => EmailSchema.parse(`${'a'.repeat(250)}@example.com`)).toThrow();
  });
});
