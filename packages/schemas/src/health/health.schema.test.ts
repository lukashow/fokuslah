import { describe, expect, it } from 'vitest';
import { HealthSchema } from './health.schema';

describe('HealthSchema', () => {
  it('emits only the public, successful probe status', () => {
    expect(HealthSchema.parse({ status: 'ok', probeDetails: 'private' })).toEqual({ status: 'ok' });
    expect(HealthSchema.safeParse({ status: 'down' }).success).toBe(false);
  });
});
