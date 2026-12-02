import { Inject, Injectable } from '@nestjs/common';
import { and, count, desc, eq, isNull, sql, type SQL } from 'drizzle-orm';
import {
  notifications,
  pushSubscriptions,
  userPreferences,
  users,
  type Database,
} from '@fokuslah/db';
import type { Locale, NotificationChannel, NotificationType } from '@fokuslah/shared';
import type { NotificationParams, UserPreferences } from '@fokuslah/schemas';
import { DB } from '../../infrastructure/database/database.module';

export type NotificationRow = typeof notifications.$inferSelect;
export type PushSubscriptionRow = typeof pushSubscriptions.$inferSelect;

type NotificationSettings = UserPreferences['notificationSettings'];

export interface Recipient {
  email: string;
  locale: Locale;
  notificationSettings: NotificationSettings | null;
}

export interface CreateNotificationData {
  userId: string;
  type: NotificationType;
  titleKey: string;
  bodyKey: string;
  params: NotificationParams;
  deliveredChannels: NotificationChannel[];
  dedupeKey: string | null;
  /** Injected clock, so tests and audits see the same instant across services. */
  createdAt: Date;
}

@Injectable()
export class NotificationsRepository {
  constructor(@Inject(DB) private readonly db: Database) {}

  /** Email + locale + toggles for delivery; preferences may be missing on legacy rows. */
  async findRecipient(userId: string): Promise<Recipient | undefined> {
    const [row] = await this.db
      .select({
        email: users.email,
        locale: userPreferences.locale,
        notificationSettings: userPreferences.notificationSettings,
      })
      .from(users)
      .leftJoin(userPreferences, eq(userPreferences.userId, users.id))
      .where(eq(users.id, userId))
      .limit(1);
    if (!row) return undefined;
    return {
      email: row.email,
      locale: row.locale ?? 'en',
      notificationSettings: row.notificationSettings ?? null,
    };
  }

  /**
   * NR-02: the partial unique index on (user, dedupeKey) decides duplicates.
   * Returns undefined when the notification already existed.
   */
  async create(data: CreateNotificationData): Promise<NotificationRow | undefined> {
    const [row] = await this.db
      .insert(notifications)
      .values({
        userId: data.userId,
        type: data.type,
        titleKey: data.titleKey,
        bodyKey: data.bodyKey,
        params: data.params,
        deliveredChannels: data.deliveredChannels,
        dedupeKey: data.dedupeKey,
        createdAt: data.createdAt,
      })
      .onConflictDoNothing()
      .returning();
    return row;
  }

  /** FR-NTF-06: newest first, per-user query (ownership never leaves the repository). */
  async list(
    userId: string,
    options: { page: number; limit: number; unreadOnly: boolean },
  ): Promise<{ items: NotificationRow[]; total: number }> {
    const filters: SQL[] = [eq(notifications.userId, userId)];
    if (options.unreadOnly) filters.push(isNull(notifications.readAt));
    const where = and(...filters);
    const items = await this.db
      .select()
      .from(notifications)
      .where(where)
      .orderBy(desc(notifications.createdAt), desc(notifications.id))
      .limit(options.limit)
      .offset((options.page - 1) * options.limit);
    const [totals] = await this.db.select({ total: count() }).from(notifications).where(where);
    return { items, total: totals?.total ?? 0 };
  }

  async unreadCount(userId: string): Promise<number> {
    const [row] = await this.db
      .select({ total: count() })
      .from(notifications)
      .where(and(eq(notifications.userId, userId), isNull(notifications.readAt)));
    return row?.total ?? 0;
  }

  /** Marks one notification read; ownership is part of the query (permissions §3). */
  async markRead(userId: string, id: string, readAt: Date): Promise<boolean> {
    const rows = await this.db
      .update(notifications)
      .set({ readAt })
      .where(and(eq(notifications.userId, userId), eq(notifications.id, id)))
      .returning({ id: notifications.id });
    return rows.length > 0;
  }

  async findById(userId: string, id: string): Promise<NotificationRow | undefined> {
    const [row] = await this.db
      .select()
      .from(notifications)
      .where(and(eq(notifications.userId, userId), eq(notifications.id, id)))
      .limit(1);
    return row;
  }

  /** Records what was actually delivered, keeping the first delivery order. */
  async setDeliveredChannels(
    userId: string,
    id: string,
    channels: NotificationChannel[],
  ): Promise<void> {
    await this.db
      .update(notifications)
      .set({ deliveredChannels: channels })
      .where(and(eq(notifications.userId, userId), eq(notifications.id, id)));
  }

  async markAllRead(userId: string, readAt: Date): Promise<number> {
    const rows = await this.db
      .update(notifications)
      .set({ readAt })
      .where(and(eq(notifications.userId, userId), isNull(notifications.readAt)))
      .returning({ id: notifications.id });
    return rows.length;
  }

  /** FR-NTF-03: one row per endpoint; a re-subscribe refreshes keys and ownership. */
  async upsertPushSubscription(
    userId: string,
    data: { endpoint: string; p256dh: string; auth: string },
    userAgent: string,
    now: Date,
  ): Promise<string> {
    return this.db.transaction(async (tx) => {
      const [existing] = await tx
        .select({ id: pushSubscriptions.id, userId: pushSubscriptions.userId })
        .from(pushSubscriptions)
        .where(eq(pushSubscriptions.endpoint, data.endpoint))
        .limit(1);
      // An endpoint is a capability, not an ownership transfer. Never rewrite
      // another user's row; replace it only when the caller re-subscribes.
      if (existing && existing.userId !== userId)
        await tx.delete(pushSubscriptions).where(eq(pushSubscriptions.id, existing.id));
      const [row] = await tx
        .insert(pushSubscriptions)
        .values({ userId, ...data, userAgent })
        .onConflictDoUpdate({
          target: pushSubscriptions.endpoint,
          set: { p256dh: data.p256dh, auth: data.auth, userAgent, updatedAt: now },
        })
        .returning({ id: pushSubscriptions.id });
      if (!row) throw new Error('Push subscription upsert returned no row');
      return row.id;
    });
  }

  async deletePushSubscription(userId: string, id: string): Promise<boolean> {
    const rows = await this.db
      .delete(pushSubscriptions)
      .where(and(eq(pushSubscriptions.userId, userId), eq(pushSubscriptions.id, id)))
      .returning({ id: pushSubscriptions.id });
    return rows.length > 0;
  }

  /** NR-07: transports delete dead endpoints by id without an owner context. */
  async deletePushSubscriptionById(id: string): Promise<void> {
    await this.db.delete(pushSubscriptions).where(eq(pushSubscriptions.id, id));
  }

  listPushSubscriptions(userId: string): Promise<PushSubscriptionRow[]> {
    return this.db.select().from(pushSubscriptions).where(eq(pushSubscriptions.userId, userId));
  }

  async recordPushSuccess(id: string, now: Date): Promise<void> {
    await this.db
      .update(pushSubscriptions)
      .set({ lastSuccessAt: now, failureCount: 0 })
      .where(eq(pushSubscriptions.id, id));
  }

  async recordPushFailure(id: string): Promise<void> {
    await this.db
      .update(pushSubscriptions)
      .set({ failureCount: sql`${pushSubscriptions.failureCount} + 1` })
      .where(eq(pushSubscriptions.id, id));
  }
}
