import type {
  NotificationSettings,
  NotificationsState,
  PushSubscriptionInput,
  UpdateNotificationSettingsInput,
} from '@life-admin/shared';
import { request } from './http';

export const notificationsApi = {
  state(): Promise<NotificationsState> {
    return request<NotificationsState>('/notifications');
  },

  updateSettings(input: UpdateNotificationSettingsInput): Promise<NotificationSettings> {
    return request<NotificationSettings>('/notifications/settings', { method: 'PATCH', body: JSON.stringify(input) });
  },

  /** Turns notifications on for this device (session). */
  subscribe(sub: PushSubscriptionInput): Promise<void> {
    return request<void>('/notifications/push', { method: 'PUT', body: JSON.stringify(sub) });
  },

  /** Turns notifications off for this device. */
  unsubscribe(): Promise<void> {
    return request<void>('/notifications/push', { method: 'DELETE' });
  },

  sendTest(): Promise<{ sent: number }> {
    return request<{ sent: number }>('/notifications/test', { method: 'POST' });
  },
};
