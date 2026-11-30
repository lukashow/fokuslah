import { NotificationDto } from '@fokuslah/schemas';

export interface INotificationsApi {
  listNotifications(): Promise<NotificationDto[]>;
  markAsRead(id: string): Promise<void>;
}
