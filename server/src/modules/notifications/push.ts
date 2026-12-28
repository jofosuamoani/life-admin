import fs from 'node:fs';
import webpush, { WebPushError } from 'web-push';
import type { PushMessage } from './summary';
import type { StoredSubscription } from './notification.repository';

export interface VapidKeys {
  publicKey: string;
  privateKey: string;
  subject: string;
}

export type SendResult = 'sent' | 'gone' | 'failed';

export interface SendOptions {
  /** Seconds the push service keeps the message for an offline device. */
  ttl: number;
  /** A newer message with the same topic replaces an undelivered older one. */
  topic?: string;
}

/** Sends one encrypted Web Push message. An interface so tests can substitute it. */
export interface PushSender {
  readonly publicKey: string;
  send(sub: StoredSubscription, message: PushMessage, options: SendOptions): Promise<SendResult>;
}

/**
 * The browsers' push services. Subscriptions must point at one of these, so the
 * server can't be made to send requests to arbitrary hosts (SSRF).
 */
const PUSH_SERVICE_HOSTS = [
  'fcm.googleapis.com', // Chrome, Edge (Chromium), Samsung Internet, Opera
  'android.googleapis.com',
  'updates.push.services.mozilla.com', // Firefox
  'push.apple.com', // Safari, iPhone/iPad home screen apps (web.push.apple.com)
  'notify.windows.com', // legacy Edge
];

export function isAllowedPushEndpoint(endpoint: string, allowAny = false): boolean {
  let url: URL;
  try {
    url = new URL(endpoint);
  } catch {
    return false;
  }
  if (url.protocol !== 'https:' || url.username || url.password) return false;
  if (allowAny) return true; // testing: e.g. a fake push service on https://localhost:4443
  if (url.port !== '') return false;
  const host = url.hostname.toLowerCase();
  return PUSH_SERVICE_HOSTS.some((h) => host === h || host.endsWith(`.${h}`));
}

export function createWebPushSender(keys: VapidKeys): PushSender {
  const vapidDetails = { subject: keys.subject, publicKey: keys.publicKey, privateKey: keys.privateKey };
  return {
    publicKey: keys.publicKey,
    async send(sub, message, { ttl, topic }) {
      try {
        await webpush.sendNotification(
          { endpoint: sub.endpoint, keys: { p256dh: sub.p256dh, auth: sub.auth } },
          JSON.stringify(message),
          { vapidDetails, TTL: ttl, topic, urgency: 'normal', timeout: 10_000 },
        );
        return 'sent';
      } catch (err) {
        // 404/410: the browser unsubscribed or the subscription expired.
        if (err instanceof WebPushError && (err.statusCode === 404 || err.statusCode === 410)) return 'gone';
        const status = err instanceof WebPushError ? err.statusCode : undefined;
        // The body carries the push service's reason, e.g. Apple's {"reason":"BadWebPushTopic"}.
        const reason = err instanceof WebPushError && err.body ? ` ${String(err.body).slice(0, 200)}` : '';
        console.error(`[push] send failed${status ? ` (${status})` : ''}:`, (err as Error).message + reason);
        return 'failed';
      }
    },
  };
}

/**
 * The server's VAPID keys: from the environment, or (development only)
 * generated once and saved to a gitignored file, so browser subscriptions
 * survive restarts. Returns null when push isn't set up.
 */
export function resolveVapidKeys(options: {
  publicKey: string | null;
  privateKey: string | null;
  subject: string | null;
  devKeysFile: string;
  isProduction: boolean;
  siteOrigin: string;
}): VapidKeys | null {
  // Push services want a way to contact the sender: an https URL (the site) or mailto:.
  const subject =
    options.subject ?? (options.siteOrigin.startsWith('https://') ? options.siteOrigin : 'mailto:dev@localhost.invalid');
  if (options.publicKey && options.privateKey) {
    return { publicKey: options.publicKey, privateKey: options.privateKey, subject };
  }
  if (options.isProduction) return null;

  try {
    const saved = JSON.parse(fs.readFileSync(options.devKeysFile, 'utf8')) as Partial<VapidKeys>;
    if (saved.publicKey && saved.privateKey) return { publicKey: saved.publicKey, privateKey: saved.privateKey, subject };
  } catch {
    // Not created yet.
  }
  const generated = webpush.generateVAPIDKeys();
  fs.writeFileSync(options.devKeysFile, JSON.stringify(generated, null, 2), { mode: 0o600 });
  console.log(`[push] generated development push keys in ${options.devKeysFile}`);
  return { ...generated, subject };
}
