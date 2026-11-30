import { Test } from '@nestjs/testing';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { HealthRepository } from '../health.repository';
import { HealthService } from '../health.service';

describe('HealthService', () => {
  const probes = {
    checkDatabase: vi.fn<() => Promise<void>>(),
    checkRedis: vi.fn<() => Promise<void>>(),
    checkStorage: vi.fn<() => Promise<void>>(),
  };
  let health: HealthService;

  beforeEach(async () => {
    for (const probe of Object.values(probes)) probe.mockReset().mockResolvedValue(undefined);
    const module = await Test.createTestingModule({
      providers: [HealthService, { provide: HealthRepository, useValue: probes }],
    }).compile();
    health = module.get(HealthService);
  });

  it('answers liveness without touching any dependency', () => {
    expect(health.live()).toEqual({ status: 'ok' });
    for (const probe of Object.values(probes)) expect(probe).not.toHaveBeenCalled();
  });

  it('requires every dependency to pass for readiness', async () => {
    await expect(health.ready()).resolves.toEqual({ status: 'ok' });
    for (const probe of Object.values(probes)) expect(probe).toHaveBeenCalledOnce();
  });

  it.each(['checkDatabase', 'checkRedis', 'checkStorage'] as const)(
    'does not expose %s failure details',
    async (failedProbe) => {
      probes[failedProbe].mockRejectedValue(new Error('private diagnostic'));
      await expect(health.ready()).rejects.toMatchObject({
        code: 'INTERNAL_ERROR',
        details: undefined,
        message: expect.not.stringContaining('private diagnostic'),
      });
    },
  );
});
