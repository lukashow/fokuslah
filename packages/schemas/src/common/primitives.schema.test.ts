import { describe, expect, it } from 'vitest';
import { TimezoneSchema } from './primitives.schema';

describe('TimezoneSchema', () => {
  it('accepts an IANA zone', () => {
    expect(TimezoneSchema.parse('Asia/Kuala_Lumpur')).toBe('Asia/Kuala_Lumpur');
  });

  it('rejects an unknown zone', () => {
    expect(() => TimezoneSchema.parse('Mars/Base')).toThrow();
  });
});
