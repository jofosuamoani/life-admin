import type { DatabaseSync } from 'node:sqlite';
import type { TaskRepository } from '../tasks';
import { NotificationRepository } from './notification.repository';
import { createNotificationRouter } from './notification.routes';
import { NotificationService } from './notification.service';
import type { PushSender } from './push';

/** Wires up the notifications module (repository → service → router). */
export function createNotificationsModule(
  db: DatabaseSync,
  tasks: TaskRepository,
  push: PushSender | null,
  options: { allowAnyEndpoint?: boolean } = {},
) {
  const repository = new NotificationRepository(db);
  const service = new NotificationService(repository, tasks, push, options.allowAnyEndpoint);
  const router = createNotificationRouter(service);
  return { repository, service, router };
}

/**
 * Checks every `tickMs` whose daily summary is due. The server must stay
 * running for this (fly.toml keeps one machine on).
 */
export function scheduleNotifications(service: NotificationService, tickMs: number): void {
  let running = false;
  const tick = async () => {
    if (running) return; // a slow push service shouldn't stack up runs
    running = true;
    try {
      const { sent } = await service.runDailySummaries();
      if (sent > 0) console.log(`[notifications] sent ${sent} daily summar${sent === 1 ? 'y' : 'ies'}`);
    } catch (err) {
      console.error('[notifications] scheduler run failed', err);
    } finally {
      running = false;
    }
  };
  setInterval(() => void tick(), tickMs).unref();
  void tick();

  service.pruneLog();
  setInterval(() => service.pruneLog(), 24 * 60 * 60 * 1000).unref();
}

export type { NotificationService } from './notification.service';
export { createWebPushSender, resolveVapidKeys, type PushSender } from './push';
