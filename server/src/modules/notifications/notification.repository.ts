import type { DatabaseSync } from 'node:sqlite';
import { DEFAULT_DAILY_SUMMARY_TIME, type NotificationSettings } from '@life-admin/shared';

export interface StoredSubscription {
  id: number;
  endpoint: string;
  p256dh: string;
  auth: string;
}

export interface SummaryCandidate {
  userId: number;
  timezone: string;
  dailySummaryTime: string;
}

const DEFAULTS: NotificationSettings = {
  timezone: null,
  dailySummary: true,
  dailySummaryTime: DEFAULT_DAILY_SUMMARY_TIME,
};

/** Notification settings, push subscriptions and the sent log. Every query is scoped by user. */
export class NotificationRepository {
  constructor(private readonly db: DatabaseSync) {}

  getSettings(userId: number): NotificationSettings {
    const row = this.db
      .prepare('SELECT timezone, daily_summary, daily_summary_time FROM notification_settings WHERE user_id = ?')
      .get(userId) as { timezone: string | null; daily_summary: number; daily_summary_time: string } | undefined;
    if (!row) return { ...DEFAULTS };
    return { timezone: row.timezone, dailySummary: row.daily_summary === 1, dailySummaryTime: row.daily_summary_time };
  }

  saveSettings(userId: number, settings: NotificationSettings): void {
    this.db
      .prepare(
        `INSERT INTO notification_settings (user_id, timezone, daily_summary, daily_summary_time, updated_at)
         VALUES (?, ?, ?, ?, ?)
         ON CONFLICT (user_id) DO UPDATE SET
           timezone = excluded.timezone,
           daily_summary = excluded.daily_summary,
           daily_summary_time = excluded.daily_summary_time,
           updated_at = excluded.updated_at`,
      )
      .run(userId, settings.timezone, settings.dailySummary ? 1 : 0, settings.dailySummaryTime, new Date().toISOString());
  }

  /**
   * Saves a browser's subscription for this session. The endpoint is unique to
   * the browser, so re-subscribing (or another account logging in on the same
   * browser and turning notifications on) moves it rather than duplicating it.
   */
  upsertSubscription(userId: number, sessionId: string, sub: Omit<StoredSubscription, 'id'>): void {
    this.db
      .prepare(
        `INSERT INTO push_subscriptions (user_id, session_id, endpoint, p256dh, auth, created_at)
         VALUES (?, ?, ?, ?, ?, ?)
         ON CONFLICT (endpoint) DO UPDATE SET
           user_id = excluded.user_id,
           session_id = excluded.session_id,
           p256dh = excluded.p256dh,
           auth = excluded.auth`,
      )
      .run(userId, sessionId, sub.endpoint, sub.p256dh, sub.auth, new Date().toISOString());
  }

  /** Removes this session's subscriptions, other than `keepEndpoint` if given. */
  deleteForSession(userId: number, sessionId: string, keepEndpoint = ''): number {
    return Number(
      this.db
        .prepare('DELETE FROM push_subscriptions WHERE user_id = ? AND session_id = ? AND endpoint != ?')
        .run(userId, sessionId, keepEndpoint).changes,
    );
  }

  deleteSubscription(id: number): void {
    this.db.prepare('DELETE FROM push_subscriptions WHERE id = ?').run(id);
  }

  forUser(userId: number): StoredSubscription[] {
    return this.db
      .prepare('SELECT id, endpoint, p256dh, auth FROM push_subscriptions WHERE user_id = ? ORDER BY id')
      .all(userId) as unknown as StoredSubscription[];
  }

  forSession(userId: number, sessionId: string): StoredSubscription[] {
    return this.db
      .prepare('SELECT id, endpoint, p256dh, auth FROM push_subscriptions WHERE user_id = ? AND session_id = ? ORDER BY id')
      .all(userId, sessionId) as unknown as StoredSubscription[];
  }

  countForUser(userId: number): number {
    return (this.db.prepare('SELECT COUNT(*) AS n FROM push_subscriptions WHERE user_id = ?').get(userId) as { n: number }).n;
  }

  markSent(id: number): void {
    this.db.prepare('UPDATE push_subscriptions SET last_sent_at = ? WHERE id = ?').run(new Date().toISOString(), id);
  }

  /**
   * Users who should get a daily summary: it's on (the default), a time zone is
   * known, and at least one device is subscribed.
   */
  summaryCandidates(): SummaryCandidate[] {
    const rows = this.db
      .prepare(
        `SELECT u.id AS user_id, s.timezone, COALESCE(s.daily_summary_time, ?) AS daily_summary_time
         FROM users u
         JOIN notification_settings s ON s.user_id = u.id
         WHERE COALESCE(s.daily_summary, 1) = 1
           AND s.timezone IS NOT NULL
           AND EXISTS (SELECT 1 FROM push_subscriptions p WHERE p.user_id = u.id)`,
      )
      .all(DEFAULT_DAILY_SUMMARY_TIME) as { user_id: number; timezone: string; daily_summary_time: string }[];
    return rows.map((r) => ({ userId: r.user_id, timezone: r.timezone, dailySummaryTime: r.daily_summary_time }));
  }

  /**
   * Records that `key` was sent to the user. Returns false if it already was,
   * so callers claim a notification before sending it and never send twice.
   */
  claim(userId: number, key: string): boolean {
    const result = this.db
      .prepare('INSERT OR IGNORE INTO notification_log (user_id, key, sent_at) VALUES (?, ?, ?)')
      .run(userId, key, new Date().toISOString());
    return Number(result.changes) > 0;
  }

  pruneLog(before: Date): number {
    return Number(this.db.prepare('DELETE FROM notification_log WHERE sent_at < ?').run(before.toISOString()).changes);
  }
}
