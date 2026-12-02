import { describe, expect, it } from 'vitest';
import { ExtensionActiveTabSchema as schema } from './active-tab.schema';

describe('extension:active-tab wire boundary (FR-SCR-08 / PRV-04)', () => {
  const event = { domain: 'example.co.uk', at: '2026-11-01T12:00:00.000Z' };
  it('accepts only a canonical registrable domain and the documented envelope', () => {
    expect(schema.parse(event)).toEqual(event);
    expect(
      schema.safeParse({ ...event, sessionId: '5df7f79a-c4c7-4967-a443-4255aac2e6ed' }).success,
    ).toBe(true);
    expect(schema.safeParse({ ...event, domain: 'sample.github.io' }).success).toBe(true);
  });
  it.each([
    'example.co.uk/private',
    'sub.example.co.uk',
    'https://example.co.uk',
    'EXAMPLE.CO.UK',
    'example.co.uk?secret',
    '192.0.2.1',
    'localhost',
    '',
  ])('rejects noncanonical or private field values', (domain) => {
    expect(schema.safeParse({ ...event, domain }).success).toBe(false);
  });
  it.each(['tabContext', 'title', 'path', 'userId', 'deviceId', 'shareToken'])(
    'rejects extra %s',
    (field) => {
      expect(schema.safeParse({ ...event, [field]: 'private' }).success).toBe(false);
    },
  );
});
