import { NOTIFICATION_CHANNELS, NOTIFICATION_TYPES } from '@fokuslah/shared';
import { z } from 'zod';
import { isoDateTime } from '../common/iso-datetime';
import { PaginationQuerySchema, paginated } from '../common/pagination.schema';
import { NotificationParamsSchema } from './params.schema';

/**
 * `Notification` (domain-model §6.1). Only keys and params are stored — never a
 * rendered title, body or any personal content (NR-01, NR-06).
 */
export const NotificationSchema = z.object({
  id: z.uuid(),
  type: z.enum(NOTIFICATION_TYPES),
  titleKey: z.string().min(1),
  bodyKey: z.string().min(1),
  params: NotificationParamsSchema,
  readAt: isoDateTime().nullable(),
  deliveredChannels: z.array(z.enum(NOTIFICATION_CHANNELS)),
  createdAt: isoDateTime(),
});

export type Notification = z.infer<typeof NotificationSchema>;

/** `GET /notifications` query (FR-NTF-06): newest first, cursor-free pagination. */
export const NotificationListQuerySchema = PaginationQuerySchema.extend({
  unreadOnly: z
    .stringbool({ truthy: ['true'], falsy: ['false'] })
    .optional()
    .describe('true to return only unread notifications'),
});

export type NotificationListQuery = z.infer<typeof NotificationListQuerySchema>;

export const NotificationListSchema = paginated(NotificationSchema);

export type NotificationList = z.infer<typeof NotificationListSchema>;

/** `GET /notifications/unread-count`. */
export const UnreadCountSchema = z.object({ count: z.int().nonnegative() });

export type UnreadCount = z.infer<typeof UnreadCountSchema>;
