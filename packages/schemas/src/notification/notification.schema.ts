import { z } from 'zod';

export const NotificationSchema = z.object({
  id: z.string().uuid(),
  userId: z.string().uuid(),
  title: z.string(),
  message: z.string(),
  read: z.boolean().default(false),
  type: z.enum(['INFO', 'ALERT', 'SESSION_BREAK', 'TEAM_INVITE']),
  createdAt: z.date(),
});

export type NotificationDto = z.infer<typeof NotificationSchema>;
