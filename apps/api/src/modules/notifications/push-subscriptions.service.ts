import { Inject, Injectable } from '@nestjs/common';
import type { CreatePushSubscriptionInput } from '@fokuslah/schemas';
import { AppException } from '../../common/errors/app.exception';
import { Clock } from '../../common/clock/clock';
import { API_ENV, type ApiEnv } from '../../config/env';
import { NotificationsRepository } from './notifications.repository';

@Injectable()
export class PushSubscriptionsService {
  constructor(
    private readonly repository: NotificationsRepository,
    private readonly clock: Clock,
    @Inject(API_ENV) private readonly env: Pick<ApiEnv, 'VAPID_PUBLIC_KEY'>,
  ) {}

  async create(
    userId: string,
    input: CreatePushSubscriptionInput,
    userAgent: string,
  ): Promise<{ id: string }> {
    return {
      id: await this.repository.upsertPushSubscription(
        userId,
        { endpoint: input.endpoint, p256dh: input.keys.p256dh, auth: input.keys.auth },
        userAgent,
        this.clock.now(),
      ),
    };
  }

  async remove(userId: string, id: string): Promise<void> {
    if (!(await this.repository.deletePushSubscription(userId, id)))
      throw new AppException('PUSH_SUBSCRIPTION_NOT_FOUND');
  }

  /** The public key is safe to expose; the private key never leaves the API. */
  vapidPublicKey(): { key: string } {
    if (!this.env.VAPID_PUBLIC_KEY) throw new AppException('FEATURE_DISABLED');
    return { key: this.env.VAPID_PUBLIC_KEY };
  }
}
