import {
  IdParamSchema,
  NotificationListQuerySchema,
  NotificationListSchema,
  UnreadCountSchema,
} from '@fokuslah/schemas';
import { createZodDto } from 'nestjs-zod';

export class NotificationListQueryDto extends createZodDto(NotificationListQuerySchema) {}
export class NotificationListDto extends createZodDto(NotificationListSchema) {}
export class UnreadCountDto extends createZodDto(UnreadCountSchema) {}
export class NotificationIdParamDto extends createZodDto(IdParamSchema) {}
