import { describe, expect, it, vi } from 'vitest';
import { FakeClock } from '../../../common/clock/clock';
import {
  FixedCommitmentExtractionService,
  type FixedCommitmentUpload,
} from '../fixed-commitment-extraction.service';

const pdf = (): FixedCommitmentUpload => ({
  buffer: Buffer.from('%PDF-1.7\nfixture'),
  mimetype: 'application/pdf',
  size: 12,
  originalname: 'timetable.pdf',
});
const jpeg = (): FixedCommitmentUpload => ({
  buffer: Buffer.from([0xff, 0xd8, 0xff, 0xd9]),
  mimetype: 'image/jpeg',
  size: 4,
  originalname: 'photo.jpg',
});
const suggestion = {
  title: 'Algorithms lecture',
  category: 'CLASS' as const,
  weekdays: ['MONDAY' as const],
  startTime: '09:00',
  endTime: '10:30',
};

function setup(used = 0) {
  const ai = {
    generateJson: vi.fn(async () => ({
      object: { commitments: [suggestion] },
      inputTokens: 1,
      outputTokens: 1,
    })),
    classifyScreen: vi.fn(),
  };
  const quota = { localDate: vi.fn(async () => '2026-12-06') };
  const redis = {
    incr: vi.fn(async () => used + 1),
    decr: vi.fn(async () => undefined),
    expire: vi.fn(async () => 1),
  };
  const service = new FixedCommitmentExtractionService(
    ai as never,
    quota as never,
    redis as never,
    new FakeClock(new Date('2026-12-06T10:00:00Z')),
  );
  return { service, ai, redis };
}

describe('FixedCommitmentExtractionService', () => {
  it('returns validated suggestions and counts the daily extraction', async () => {
    const { service, ai, redis } = setup();
    const result = await service.extract('user', [pdf(), jpeg()]);
    expect(result).toEqual({
      commitments: [suggestion],
      quota: { used: 1, limit: 3 },
    });
    expect(redis.expire).toHaveBeenCalledOnce();
    expect(ai.generateJson).toHaveBeenCalledWith(
      expect.objectContaining({
        files: [
          expect.objectContaining({ mediaType: 'application/pdf', filename: 'timetable.pdf' }),
          expect.objectContaining({ mediaType: 'image/jpeg', filename: 'photo.jpg' }),
        ],
      }),
    );
  });

  it('rejects more than three files, oversize files, unsupported types and spoofed signatures', async () => {
    const { service } = setup();
    await expect(service.extract('user', [pdf(), pdf(), pdf(), pdf()])).rejects.toMatchObject({
      code: 'VALIDATION_FAILED',
    });
    await expect(service.extract('user', [{ ...pdf(), size: 1_048_577 }])).rejects.toMatchObject({
      code: 'DOCUMENT_TOO_LARGE',
    });
    await expect(
      service.extract('user', [{ ...pdf(), mimetype: 'text/plain' }]),
    ).rejects.toMatchObject({ code: 'DOCUMENT_TYPE_UNSUPPORTED' });
    await expect(
      service.extract('user', [{ ...pdf(), buffer: Buffer.from('not a pdf') }]),
    ).rejects.toMatchObject({ code: 'DOCUMENT_TYPE_UNSUPPORTED' });
  });

  it('stops after three extractions per day', async () => {
    const { service } = setup(3);
    await expect(service.extract('user', [pdf()])).rejects.toMatchObject({
      code: 'FIXED_EXTRACTION_LIMIT',
    });
  });

  it('refunds the counter when the provider fails', async () => {
    const { service, ai, redis } = setup();
    ai.generateJson.mockRejectedValueOnce(new Error('provider down'));
    await expect(service.extract('user', [pdf()])).rejects.toThrow('provider down');
    expect(redis.decr).toHaveBeenCalledOnce();
  });
});
