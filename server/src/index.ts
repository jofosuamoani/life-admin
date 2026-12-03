import { createApp } from './app';
import { config } from './config';
import { scheduleBackups } from './db/backup';
import { closeDb, getDb } from './db/connection';
import { seedDemoData } from './db/seed';
import { scheduleNotifications } from './modules/notifications';

const db = getDb();
const { app, modules, pushConfigured } = createApp(db);

if (config.seedDemoData) await seedDemoData(modules.auth.users, modules.tasks.repository);

// Housekeeping: remove expired sessions at startup and hourly.
modules.auth.service.pruneExpiredSessions();
setInterval(() => modules.auth.service.pruneExpiredSessions(), 60 * 60 * 1000).unref();

if (config.backups.enabled) scheduleBackups(db, config.backups);

if (!pushConfigured) {
  console.warn('[server] Push notifications are off: VAPID_PUBLIC_KEY / VAPID_PRIVATE_KEY are not set (see README).');
} else if (config.notifications.enabled) {
  scheduleNotifications(modules.notifications.service, config.notifications.tickMs);
}
if (config.push.allowAnyEndpoint) console.warn('[server] PUSH_ALLOW_ANY_ENDPOINT is on (testing only).');

if (config.isProduction && config.trustProxy === false) {
  console.warn('[server] TRUST_PROXY is not set. Behind a proxy, all users will share one IP for rate limiting.');
}
if (config.signup.mode !== 'open') {
  const detail = config.signup.mode === 'allowlist' ? ` (${config.signup.allowedEmails.size} invited emails)` : '';
  console.log(`[server] sign-ups: ${config.signup.mode}${detail}`);
}

const server = app.listen(config.port, () => {
  const what = config.serveClient ? 'Life Admin' : 'Life Admin API';
  console.log(`[server] ${what} listening on http://localhost:${config.port}`);
});

function shutdown() {
  server.close(() => {
    closeDb();
    process.exit(0);
  });
}
process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
