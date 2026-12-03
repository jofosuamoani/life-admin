import { z } from 'zod';

/** A time of day as 24-hour HH:MM, e.g. "08:00". */
export const TIME_OF_DAY_PATTERN = /^([01]\d|2[0-3]):[0-5]\d$/;

export const DEFAULT_DAILY_SUMMARY_TIME = '08:00';

/** True for an IANA time zone this runtime knows, e.g. "Europe/London". */
export function isValidTimeZone(tz: string): boolean {
  try {
    new Intl.DateTimeFormat('en-US', { timeZone: tz });
    return true;
  } catch {
    return false;
  }
}

export interface NotificationSettings {
  /** IANA time zone, or null until the browser has reported one. */
  timezone: string | null;
  /** Daily summary of overdue tasks and tasks due today and tomorrow. */
  dailySummary: boolean;
  /** Local time (HH:MM) the daily summary is sent. */
  dailySummaryTime: string;
}

export interface NotificationsState {
  settings: NotificationSettings;
  push: {
    /** False when the server has no push keys (push can't be turned on). */
    configured: boolean;
    /** VAPID public key the browser subscribes with. */
    publicKey: string | null;
    /** Whether this device (session) is subscribed. */
    thisDevice: boolean;
    /** Other logged-in devices that receive push notifications. */
    otherDevices: number;
  };
}

export const updateNotificationSettingsSchema = z
  .object({
    timezone: z.string().max(64).refine(isValidTimeZone, 'Unknown time zone'),
    dailySummary: z.boolean(),
    dailySummaryTime: z.string().regex(TIME_OF_DAY_PATTERN, 'Choose a time'),
  })
  .partial()
  .refine((v) => Object.keys(v).length > 0, 'At least one field must be provided');

export type UpdateNotificationSettingsInput = z.input<typeof updateNotificationSettingsSchema>;

/** The parts of a browser PushSubscription the server needs (from `subscription.toJSON()`). */
export const pushSubscriptionSchema = z.object({
  endpoint: z.url({ protocol: /^https$/ }).max(2048),
  keys: z.object({
    // Base64url-encoded: a P-256 public key (65 bytes) and a 16-byte secret.
    p256dh: z.string().regex(/^[A-Za-z0-9_-]+=*$/).min(80).max(100),
    auth: z.string().regex(/^[A-Za-z0-9_-]+=*$/).min(16).max(32),
  }),
});

export type PushSubscriptionInput = z.input<typeof pushSubscriptionSchema>;
