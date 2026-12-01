import { describe, expect, it } from 'vitest';
import {
  NotificationListQuerySchema,
  NotificationSchema,
  UnreadCountSchema,
} from './notification.schema';

const notification = {
  id: '7f4f2f6e-2b2a-4c58-9f3d-3a1f2c5d6e7f',
  type: 'GOAL_ACHIEVED',
  titleKey: 'notifications.goalAchieved.title',
  bodyKey: 'notifications.goalAchieved.body',
  params: { period: 'DAILY', periodStart: '2026-12-01' },
  readAt: null,
  deliveredChannels: ['IN_APP'],
  createdAt: new Date('2026-12-01T08:00:00.000Z'),
};

describe('NotificationSchema', () => {
  it('serializes database dates and keeps only keys and params', () => {
    const parsed = NotificationSchema.parse(notification);
    expect(parsed.createdAt).toBe('2026-12-01T08:00:00.000Z');
    expect(parsed.readAt).toBeNull();
    expect(NotificationSchema.parse({ ...notification, readAt: new Date() }).readAt).toBeTruthy();
  });

  it('rejects an unknown type or channel', () => {
    expect(() => NotificationSchema.parse({ ...notification, type: 'UNKNOWN' })).toThrow();
    expect(() =>
      NotificationSchema.parse({ ...notification, deliveredChannels: ['TELEPATHY'] }),
    ).toThrow();
  });
});

describe('NotificationListQuerySchema', () => {
  it('defaults pagination and parses the unread filter', () => {
    expect(NotificationListQuerySchema.parse({})).toEqual({ page: 1, limit: 20 });
    expect(NotificationListQuerySchema.parse({ unreadOnly: 'true' }).unreadOnly).toBe(true);
    expect(NotificationListQuerySchema.parse({ unreadOnly: 'false' }).unreadOnly).toBe(false);
    expect(() => NotificationListQuerySchema.parse({ unreadOnly: 'yes' })).toThrow();
  });
});

describe('UnreadCountSchema', () => {
  it('rejects a negative count', () => {
    expect(UnreadCountSchema.parse({ count: 0 }).count).toBe(0);
    expect(() => UnreadCountSchema.parse({ count: -1 })).toThrow();
  });
});
