import {
  pushSubscriptionSchema,
  updateNotificationSettingsSchema,
  type NotificationSettings,
  type NotificationsState,
} from '@life-admin/shared';
import { HttpError } from '../../lib/errors';
import type { TaskRepository } from '../tasks';
import type { NotificationRepository } from './notification.repository';
import { isAllowedPushEndpoint, type PushSender, type SendOptions } from './push';
import { buildDailySummary, localDateTime, timeToMinutes, type PushMessage } from './summary';

/** A user can have this many subscribed browsers; more is almost certainly abuse. */
const MAX_SUBSCRIPTIONS_PER_USER = 20;

/**
 * How late a daily summary may still go out, e.g. after a deploy or restart
 * at 08:00. Later than this, that day's summary is skipped rather than
 * arriving at an odd time.
 */
export const SUMMARY_CATCH_UP_MINUTES = 120;

/** A summary is only useful today; push services drop it if undelivered for this long. */
const SUMMARY_TTL_SECONDS = 12 * 60 * 60;

/**
 * Push topic for the summary: a newer one replaces an undelivered older one.
 * Letters and digits only: Apple rejects anything else ("BadWebPushTopic"),
 * even the "-" and "_" the Web Push standard allows.
 */
export const SUMMARY_PUSH_TOPIC = 'dailysummary';

const notConfigured = () => new HttpError(503, 'Push notifications aren’t set up on this server.');

export class NotificationService {
  constructor(
    private readonly repo: NotificationRepository,
    private readonly tasks: TaskRepository,
    /** Null when the server has no push keys. */
    private readonly push: PushSender | null,
    private readonly allowAnyEndpoint = false,
  ) {}

  getState(userId: number, sessionId: string | undefined): NotificationsState {
    const thisDevice = sessionId ? this.repo.forSession(userId, sessionId).length > 0 : false;
    const total = this.repo.countForUser(userId);
    return {
      settings: this.repo.getSettings(userId),
      push: {
        configured: this.push !== null,
        publicKey: this.push?.publicKey ?? null,
        thisDevice,
        otherDevices: total - (thisDevice ? this.repo.forSession(userId, sessionId!).length : 0),
      },
    };
  }

  updateSettings(userId: number, raw: unknown): NotificationSettings {
    const patch = updateNotificationSettingsSchema.parse(raw);
    const next = { ...this.repo.getSettings(userId), ...patch };
    this.repo.saveSettings(userId, next);
    return next;
  }

  subscribe(userId: number, sessionId: string, raw: unknown): void {
    if (!this.push) throw notConfigured();
    const sub = pushSubscriptionSchema.parse(raw);
    if (!isAllowedPushEndpoint(sub.endpoint, this.allowAnyEndpoint)) {
      throw new HttpError(400, 'This browser’s push service isn’t supported.');
    }
    const existing = this.repo.forUser(userId);
    if (!existing.some((s) => s.endpoint === sub.endpoint) && existing.length >= MAX_SUBSCRIPTIONS_PER_USER) {
      throw new HttpError(400, 'Notifications are on for too many devices. Log out of some first.');
    }
    this.repo.upsertSubscription(userId, sessionId, {
      endpoint: sub.endpoint,
      p256dh: sub.keys.p256dh,
      auth: sub.keys.auth,
    });
    // A browser has one subscription at a time; drop any stale one left for this session.
    this.repo.deleteForSession(userId, sessionId, sub.endpoint);
  }

  unsubscribe(userId: number, sessionId: string): void {
    this.repo.deleteForSession(userId, sessionId);
  }

  /** Sends a test notification to this device. Returns how many browsers accepted it. */
  async sendTest(userId: number, sessionId: string): Promise<number> {
    if (!this.push) throw notConfigured();
    const subs = this.repo.forSession(userId, sessionId);
    if (subs.length === 0) throw new HttpError(400, 'Notifications aren’t turned on for this device.');
    const sent = await this.deliver(subs, {
      title: 'Notifications are working',
      body: 'Life Admin can now remind you about tasks on this device.',
      url: '/settings',
      tag: 'test',
    }, { ttl: 5 * 60 });
    if (sent === 0) {
      throw new HttpError(502, 'The notification couldn’t be delivered. Turn notifications off and on again, then retry.');
    }
    return sent;
  }

  /**
   * Sends today's summary to everyone whose summary time has come (in their
   * time zone) and hasn't had it yet. Called every minute by the scheduler.
   */
  async runDailySummaries(now: Date = new Date()): Promise<{ sent: number }> {
    if (!this.push) return { sent: 0 };
    let sent = 0;
    for (const user of this.repo.summaryCandidates()) {
      let local: { date: string; minutes: number };
      try {
        local = localDateTime(now, user.timezone);
      } catch {
        continue; // a time zone this runtime no longer knows
      }
      const target = timeToMinutes(user.dailySummaryTime);
      if (local.minutes < target || local.minutes >= target + SUMMARY_CATCH_UP_MINUTES) continue;
      // Claim before sending: at most one summary per local day, even across restarts.
      if (!this.repo.claim(user.userId, `daily:${local.date}`)) continue;

      const message = buildDailySummary(this.tasks.list(user.userId, { status: 'open' }), local.date);
      if (!message) continue; // nothing due: send nothing
      const delivered = await this.deliver(this.repo.forUser(user.userId), message, {
        ttl: SUMMARY_TTL_SECONDS,
        topic: SUMMARY_PUSH_TOPIC,
      });
      if (delivered > 0) sent++;
    }
    return { sent };
  }

  pruneLog(now: Date = new Date()): void {
    this.repo.pruneLog(new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000));
  }

  /** Sends to each subscription; removes ones the push service says are gone. */
  private async deliver(subs: ReturnType<NotificationRepository['forUser']>, message: PushMessage, options: SendOptions) {
    let sent = 0;
    for (const sub of subs) {
      const result = await this.push!.send(sub, message, options);
      if (result === 'sent') {
        sent++;
        this.repo.markSent(sub.id);
      } else if (result === 'gone') {
        this.repo.deleteSubscription(sub.id);
      }
    }
    return sent;
  }
}
