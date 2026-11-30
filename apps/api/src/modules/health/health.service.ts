import type { Health } from '@fokuslah/schemas';
import { Injectable } from '@nestjs/common';
import { AppException } from '../../common/errors/app.exception';
import { HealthRepository } from './health.repository';

@Injectable()
export class HealthService {
  constructor(private readonly probes: HealthRepository) {}

  live(): Health {
    return { status: 'ok' };
  }

  async ready(): Promise<Health> {
    try {
      await Promise.all([
        this.probes.checkDatabase(),
        this.probes.checkRedis(),
        this.probes.checkStorage(),
      ]);
    } catch {
      // Do not include paths, connection strings or raw driver exceptions in public errors.
      throw new AppException('INTERNAL_ERROR');
    }
    return this.live();
  }
}
