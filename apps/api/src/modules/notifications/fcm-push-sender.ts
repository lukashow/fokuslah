import { Inject, Injectable, Logger, type OnModuleInit } from '@nestjs/common';
import { initializeApp, getApp, getApps, cert, type ServiceAccount } from 'firebase-admin/app';
import { getMessaging, type Messaging, type MulticastMessage } from 'firebase-admin/messaging';
import { API_ENV, type ApiEnv } from '../../config/env';
import { DevicesRepository } from '../devices/devices.repository';
import type { PushChannel, PushPayload, PushSender } from './push-sender';

@Injectable()
export class FcmPushSender implements PushSender, OnModuleInit {
  private readonly logger = new Logger(FcmPushSender.name);
  private messaging: Messaging | undefined;

  constructor(
    @Inject(API_ENV) private readonly env: Pick<ApiEnv, 'FCM_SERVICE_ACCOUNT_JSON_BASE64'>,
    private readonly devices: DevicesRepository,
  ) {}

  onModuleInit(): void {
    const json = this.env.FCM_SERVICE_ACCOUNT_JSON_BASE64;
    if (!json) return;
    const credential = cert(
      JSON.parse(Buffer.from(json, 'base64').toString('utf8')) as ServiceAccount,
    );
    const app = getApps().length ? getApp() : initializeApp({ credential });
    this.messaging = getMessaging(app);
  }

  async send(userId: string, channel: PushChannel, payload: PushPayload): Promise<boolean> {
    if (channel !== 'ANDROID_PUSH') return false;
    await this.sendData(userId, {
      type: payload.tag,
      title: payload.title,
      body: payload.body,
      deepLink: payload.deepLink,
    });
    return Boolean(this.messaging);
  }

  async sendData(userId: string, data: Record<string, string>): Promise<void> {
    if (!this.messaging) return;
    const rows = await this.devices.fcmTokensForUser(userId);
    const tokens = rows.map((r) => r.fcmToken).filter((t): t is string => t !== null);
    if (tokens.length === 0) return;
    const message: MulticastMessage = {
      tokens,
      android: { priority: 'high' },
      data,
    };
    try {
      const response = await this.messaging.sendEachForMulticast(message);
      if (response.failureCount > 0) {
        this.logger.warn(
          `FCM delivery: ${response.successCount} ok, ${response.failureCount} failed`,
        );
      }
    } catch (error) {
      this.logger.error('FCM send failed', error instanceof Error ? error.message : error);
    }
  }
}
