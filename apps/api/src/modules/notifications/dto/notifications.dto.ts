import {
  IdParamSchema,
  NotificationListQuerySchema,
  CreatePushSubscriptionSchema,
  NotificationListSchema,
  PushSubscriptionCreatedSchema,
  UnreadCountSchema,
  VapidPublicKeySchema,
} from '@fokuslah/schemas';
import { createZodDto } from 'nestjs-zod';

export class NotificationListQueryDto extends createZodDto(NotificationListQuerySchema) {}
export class NotificationListDto extends createZodDto(NotificationListSchema) {}
export class UnreadCountDto extends createZodDto(UnreadCountSchema) {}
export class NotificationIdParamDto extends createZodDto(IdParamSchema) {}
export class CreatePushSubscriptionDto extends createZodDto(CreatePushSubscriptionSchema) {}
export class PushSubscriptionCreatedDto extends createZodDto(PushSubscriptionCreatedSchema) {}
export class VapidPublicKeyDto extends createZodDto(VapidPublicKeySchema) {}
