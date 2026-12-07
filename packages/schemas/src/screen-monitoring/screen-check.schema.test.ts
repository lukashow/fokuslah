import { describe, expect, it } from 'vitest';
import { SCREEN_MAX_BYTES } from '@fokuslah/shared';
import {
  ScreenCheckHistoryItemSchema,
  ScreenCheckMultipartSchema,
  ScreenCheckResultSchema,
  ScreenCheckUploadSchema,
  ScreenMonitoringStatusSchema,
} from './screen-check.schema';

const id = '00000000-0000-4000-8000-000000000001';
const at = new Date('2026-12-02T08:00:00.000Z');
const fields = { sessionId: id, capturedAt: at.toISOString() };
const verdict = { id, checkedAt: at, relevance: 'RELEVANT', category: null, confidence: 0.92 };
describe('screen check transport boundary', () => {
  it('accepts only a timestamp and session ID as text parts, never client assertions or tab data', () => {
    expect(ScreenCheckUploadSchema.parse(fields)).toEqual(fields);
    for (const extra of [{ tabContext: 'private' }, { pageEligible: true }, { userId: id }])
      expect(ScreenCheckUploadSchema.safeParse({ ...fields, ...extra }).success).toBe(false);
    expect(ScreenCheckUploadSchema.safeParse({ ...fields, capturedAt: 'yesterday' }).success).toBe(
      false,
    );
    expect(
      ScreenCheckUploadSchema.safeParse({
        ...fields,
        capturedAt: '2026-12-02T16:00:00+08:00',
      }).success,
    ).toBe(true);
  });
  it('describes only a bounded JPEG part; it cannot be passed as text or PNG', () => {
    const image = new File([new Uint8Array([255, 216, 255, 217])], 'frame', { type: 'image/jpeg' });
    expect(ScreenCheckMultipartSchema.safeParse({ ...fields, image }).success).toBe(true);
    for (const invalid of [
      'encoded',
      new File([], 'frame', { type: 'image/png' }),
      new File([new Uint8Array(SCREEN_MAX_BYTES + 1)], 'frame', { type: 'image/jpeg' }),
    ])
      expect(ScreenCheckMultipartSchema.safeParse({ ...fields, image: invalid }).success).toBe(
        false,
      );
  });
  it('encodes dates and excludes image, context and raw provider output from every response', () => {
    const result = { ...verdict, quota: { used: 1, limit: 600 } };
    const row = {
      ...verdict,
      sessionId: id,
      reasonCode: 'MATCHES_ACTIVITY',
      latencyMs: 21,
      provider: 'mock',
      model: 'mock-v1',
    };
    expect(ScreenCheckResultSchema.parse(result).checkedAt).toBe(at.toISOString());
    expect(ScreenCheckHistoryItemSchema.parse(row).checkedAt).toBe(at.toISOString());
    for (const extra of [
      { image: 'bytes' },
      { tabContext: 'secret' },
      { reason: 'private content' },
    ]) {
      expect(ScreenCheckResultSchema.safeParse({ ...result, ...extra }).success).toBe(false);
      expect(ScreenCheckHistoryItemSchema.safeParse({ ...row, ...extra }).success).toBe(false);
    }
    expect(
      ScreenMonitoringStatusSchema.parse({ usedToday: 1, limit: 600, resetsAt: at }).resetsAt,
    ).toBe(at.toISOString());
  });
});
