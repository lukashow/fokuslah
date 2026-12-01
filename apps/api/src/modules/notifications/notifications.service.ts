import { Inject, Injectable, Logger } from '@nestjs/common';
import type Redis from 'ioredis';
import {
  NOTIFICATION_DEDUPE_TTL_HOURS,
  NOTIFICATION_TYPE_DEFINITIONS,
  type Locale,
  type NotificationChannel,
  type NotificationType,
} from '@fokuslah/shared';
import type { z } from 'zod';
import {
  DEFAULT_PREFERENCES,
  NotificationSchema,
  NotificationListSchema,
  type Notification,
  type NotificationParams,
  type NotificationListQuery,
} from '@fokuslah/schemas';
import { AppException } from '../../common/errors/app.exception';
import { Clock } from '../../common/clock/clock';
import { API_ENV, type ApiEnv } from '../../config/env';
import { REDIS } from '../../infrastructure/redis/redis.module';
import { RealtimeEmitter } from '../../infrastructure/realtime/realtime-emitter';
import { CRITICAL_EMAIL_TYPES, type CriticalEmailType } from './email-templates';
import { NotificationEmailQueue } from './email.queue';
import { NotificationDeliveryStore } from './notification-delivery.store';
import { dedupeKeyFor, deepLinkFor, resolveChannels } from './notification-rules';
import {
  NotificationsRepository,
  type NotificationRow,
  type Recipient,
} from './notifications.repository';
import { NOTIFICATION_FOCUS_STATE, type NotificationFocusState } from './focus-state';
import { PUSH_SENDER, type PushChannel, type PushPayload, type PushSender } from './push-sender';
import { PUSH_TEXTS } from './push-text';

export interface NotifyInput {
  userId: string;
  type: NotificationType;
  params?: NotificationParams;
  /** Explicit override for callers that know better than the catalog template (NR-02). */
  dedupeKey?: string | null;
}

export interface NotifyResult {
  /** True when a new in-app record was created; false for dedupe hits and email-only types. */
  created: boolean;
}

const unreadKey = (userId: string) => `fokuslah:notif:unread:${userId}`;
const dedupeClaimKey = (userId: string, dedupeKey: string) =>
  `fokuslah:notif:dedupe:${userId}:${dedupeKey}`;

/**
 * FR-NTF-01: the only entry point for creating notifications. Callers pass a
 * type and its params — never rendered copy, recipients or channels.
 */
@Injectable()
export class NotificationsService {
  private readonly logger = new Logger(NotificationsService.name);

  constructor(
    private readonly repository: NotificationsRepository,
    private readonly emailQueue: NotificationEmailQueue,
    private readonly delivery: NotificationDeliveryStore,
    @Inject(PUSH_SENDER) private readonly push: PushSender,
    @Inject(NOTIFICATION_FOCUS_STATE) private readonly focus: NotificationFocusState,
    private readonly realtime: RealtimeEmitter,
    private readonly clock: Clock,
    @Inject(API_ENV) private readonly env: ApiEnv,
    @Inject(REDIS) private readonly redis: Redis,
  ) {}

  async notify(input: NotifyInput): Promise<NotifyResult> {
    const definition = NOTIFICATION_TYPE_DEFINITIONS[input.type];
    const params = input.params ?? {};
    const recipient = await this.repository.findRecipient(input.userId);
    if (!recipient) {
      this.logger.warn(`Notification dropped: no recipient for user ${input.userId}`);
      return { created: false };
    }
    const settings = recipient.notificationSettings ?? DEFAULT_PREFERENCES.notificationSettings;
    const channels = resolveChannels(input.type, settings);
    const now = this.clock.now();
    const dedupeKey = input.dedupeKey ?? dedupeKeyFor(input.type, params);
    const claimKey = dedupeKey === null ? null : dedupeClaimKey(input.userId, dedupeKey);

    // NR-02 applies to every channel: push-only types and users who disabled
    // IN_APP still get one delivery per dedupe key. The row stays the durable record.
    if (claimKey && !(await this.claimDedupe(claimKey))) return { created: false };

    let created = false;
    let row: NotificationRow | undefined;
    if (channels.includes('IN_APP')) {
      try {
        row = await this.repository.create({
          userId: input.userId,
          type: input.type,
          titleKey: definition.titleKey,
          bodyKey: definition.bodyKey,
          params,
          deliveredChannels: channels,
          dedupeKey,
          createdAt: now,
        });
      } catch (error) {
        if (claimKey) await this.redis.del(claimKey);
        throw error;
      }
      if (!row) return { created: false }; // An earlier identical row wins (NR-02).
      created = true;
      await this.invalidateUnread(input.userId);
      this.realtime.toUser(input.userId, 'notification:created', this.serialize(row));
    }

    if (channels.includes('EMAIL')) {
      await this.sendEmail(input.type, recipient, params);
    }

    const pushChannels = channels.filter(isPushChannel);
    if (pushChannels.length > 0) {
      await this.dispatchPush(
        input.userId,
        input.type,
        recipient.locale,
        params,
        pushChannels,
        now,
      );
    }

    return { created };
  }

  /** FR-NTF-06: unread badge, cached per user and invalidated on every change. */
  async unreadCount(userId: string): Promise<number> {
    const cached = await this.redis.get(unreadKey(userId));
    if (cached !== null) return Number(cached);
    const count = await this.repository.unreadCount(userId);
    await this.redis.set(unreadKey(userId), count, 'EX', 60);
    return count;
  }

  async list(
    userId: string,
    query: NotificationListQuery,
  ): Promise<z.input<typeof NotificationListSchema>> {
    const { items, total } = await this.repository.list(userId, {
      page: query.page,
      limit: query.limit,
      unreadOnly: query.unreadOnly ?? false,
    });
    // Dates stay Date instances here; ZodSerializerInterceptor encodes them (api.md §5).
    return {
      items,
      page: {
        page: query.page,
        limit: query.limit,
        total,
        totalPages: Math.ceil(total / query.limit),
      },
    };
  }

  async markRead(userId: string, id: string): Promise<void> {
    const read = await this.repository.markRead(userId, id, this.clock.now());
    if (!read) throw new AppException('NOTIFICATION_NOT_FOUND');
    await this.invalidateUnread(userId);
  }

  async markAllRead(userId: string): Promise<void> {
    await this.repository.markAllRead(userId, this.clock.now());
    await this.invalidateUnread(userId);
  }

  /**
   * NR-03/FR-NTF-07: delivered when the focus interval ends (called by the
   * session module in M2-03), in creation order and still throttled.
   */
  async flushDeferred(userId: string): Promise<void> {
    const now = this.clock.now().getTime();
    const items = await this.delivery.takeDeferred(userId, now);
    for (const [index, item] of items.entries()) {
      if (await this.delivery.isPushThrottled(userId, now)) {
        // Keep the remainder deferred so a later flush can still deliver it.
        for (const pending of items.slice(index)) await this.delivery.defer(userId, pending);
        return;
      }
      const recipient = await this.repository.findRecipient(userId);
      if (!recipient) return;
      const payload = this.pushPayload(item.type, recipient.locale, item.params);
      if (!payload) continue;
      const channels = resolveChannels(
        item.type,
        recipient.notificationSettings ?? DEFAULT_PREFERENCES.notificationSettings,
      ).filter(isPushChannel);
      for (const channel of channels) await this.push.send(userId, channel, payload);
      await this.delivery.recordPushDelivery(userId, now);
    }
  }

  private async dispatchPush(
    userId: string,
    type: NotificationType,
    locale: Locale,
    params: NotificationParams,
    channels: PushChannel[],
    now: Date,
  ): Promise<void> {
    const definition = NOTIFICATION_TYPE_DEFINITIONS[type];
    const at = now.getTime();
    if (!definition.critical && (await this.focus.isInFocusInterval(userId))) {
      await this.delivery.defer(userId, { type, params, createdAt: at }); // NR-03
      return;
    }
    if (!definition.critical && (await this.delivery.isPushThrottled(userId, at))) {
      return; // NR-04: the in-app record already exists.
    }
    const payload = this.pushPayload(type, locale, params);
    if (!payload) return;
    for (const channel of channels) await this.push.send(userId, channel, payload);
    if (!definition.critical) await this.delivery.recordPushDelivery(userId, at);
  }

  private pushPayload(
    type: NotificationType,
    locale: Locale,
    params: NotificationParams,
  ): PushPayload | null {
    const text = PUSH_TEXTS[type]?.[locale];
    if (!text) {
      // No push trigger or copy for this type yet (the in-app record is unaffected).
      this.logger.warn(`No push copy for ${type} in ${locale}`);
      return null;
    }
    const deepLink = deepLinkFor(type, params);
    if (!deepLink) return null;
    return { ...text, deepLink, tag: type };
  }

  private async sendEmail(
    type: NotificationType,
    recipient: Recipient,
    params: NotificationParams,
  ): Promise<void> {
    if (!isCriticalEmailType(type)) {
      // DATA_EXPORT_READY (M6-05) and other later-phase email types add a template then.
      this.logger.warn(`No email template for ${type}; skipping email`);
      return;
    }
    const deepLink = deepLinkFor(type, params);
    if (!deepLink) {
      this.logger.warn(`No deep link for ${type}; skipping email`);
      return;
    }
    await this.emailQueue.enqueue({
      to: recipient.email,
      locale: recipient.locale,
      type,
      link: `${this.env.WEB_APP_URL}/${recipient.locale}${deepLink}`,
    });
  }

  private serialize(row: NotificationRow): Notification {
    return NotificationSchema.parse(row);
  }

  private async invalidateUnread(userId: string): Promise<void> {
    await this.redis.del(unreadKey(userId));
  }

  /** SET NX claim with a TTL; false means an identical notification already ran. */
  private async claimDedupe(key: string): Promise<boolean> {
    const result = await this.redis.set(
      key,
      '1',
      'EX',
      NOTIFICATION_DEDUPE_TTL_HOURS * 60 * 60,
      'NX',
    );
    return result !== null;
  }
}

function isPushChannel(channel: NotificationChannel): channel is PushChannel {
  return channel === 'WEB_PUSH' || channel === 'ANDROID_PUSH';
}

function isCriticalEmailType(type: NotificationType): type is CriticalEmailType {
  return (CRITICAL_EMAIL_TYPES as readonly NotificationType[]).includes(type);
}
