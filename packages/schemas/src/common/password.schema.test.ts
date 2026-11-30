import { describe, expect, it } from 'vitest';
import { PasswordSchema } from './password.schema';

describe('PasswordSchema', () => {
  it('accepts a password with a letter and a digit', () => {
    expect(PasswordSchema.parse('focus1234')).toBe('focus1234');
  });

  it('rejects passwords without a digit', () => {
    expect(() => PasswordSchema.parse('onlyletters')).toThrow();
  });

  it('rejects passwords without a letter', () => {
    expect(() => PasswordSchema.parse('12345678')).toThrow();
  });

  it('rejects passwords outside 8–72 characters', () => {
    expect(() => PasswordSchema.parse('a1')).toThrow();
    expect(() => PasswordSchema.parse(`a1${'x'.repeat(71)}`)).toThrow();
  });
});
