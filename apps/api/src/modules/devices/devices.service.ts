import { Inject, Injectable } from '@nestjs/common';
import type { RegisterDeviceInput } from '@fokuslah/schemas';
import { BrowserInstallationsSchema } from '@fokuslah/schemas';
import { DEVICE_ACTIVE_MAX } from '@fokuslah/shared';
import type { CurrentUser } from '../../common/auth/current-user.decorator';
import { Clock } from '../../common/clock/clock';
import { AppException } from '../../common/errors/app.exception';
import { API_ENV, type ApiEnv } from '../../config/env';
import { DevicesRepository } from './devices.repository';

type Principal = Pick<CurrentUser, 'id' | 'authSessionId' | 'clientType'>;
type Session = { revokedAt: Date | null; expiresAt: Date };
const isLive = (session: Session, now: Date) =>
  session.revokedAt === null && session.expiresAt > now;

@Injectable()
export class DevicesService {
  constructor(
    private readonly repo: DevicesRepository,
    private readonly clock: Clock,
    @Inject(API_ENV) private readonly env: Pick<ApiEnv, 'FEATURE_BROWSER_ENFORCEMENT'>,
  ) {}

  async browserInstallations(owner: string) {
    return BrowserInstallationsSchema.parse(await this.repo.browserInstallations(owner));
  }

  register(user: Principal, input: RegisterDeviceInput) {
    if (!this.env.FEATURE_BROWSER_ENFORCEMENT || user.clientType === 'ANDROID')
      throw new AppException('FEATURE_DISABLED');
    if (user.clientType !== 'EXTENSION') throw new AppException('FORBIDDEN');
    const { id: userId, authSessionId, clientType } = user;
    return this.repo.withOwner(userId, async (tx) => {
      const session = await this.repo.authSession(userId, authSessionId, clientType, tx);
      const now = this.clock.now();
      if (!session || !isLive(session, now)) throw new AppException('UNAUTHENTICATED');
      const row = await this.repo.installation(userId, input.installationId, tx);
      if (row) {
        if (row.device.revokedAt !== null) throw new AppException('DEVICE_NOT_FOUND');
        if (row.device.type !== input.type || row.device.platform !== input.platform)
          throw new AppException('CONFLICT');
        if (row.authSessionId === authSessionId) return row.device;
        // A new sign-in may replace a stale binding, not another live one.
        // If the old auth session was deleted, its foreign key is already null.
        if (row.authSessionId !== null) {
          const old = await this.repo.authSession(userId, row.authSessionId, clientType, tx);
          if (!old || isLive(old, now)) throw new AppException('CONFLICT');
        }
        return this.repo.bind(userId, row.device, row.authSessionId, authSessionId, now, tx);
      }
      if ((await this.repo.activeCount(userId, tx)) >= DEVICE_ACTIVE_MAX)
        throw new AppException('DEVICE_LIMIT');
      return this.repo.insert(
        userId,
        authSessionId,
        { ...input, capabilities: ['WEB_BLOCKING'] },
        now,
        tx,
      );
    });
  }
}
