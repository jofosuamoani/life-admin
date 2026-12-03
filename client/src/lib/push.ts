import { useCallback, useEffect, useState } from 'react';
import type { NotificationsState } from '@life-admin/shared';
import { notificationsApi } from '../api/notifications';
import { errorMessage } from '../api/http';

/**
 * Browser push notifications.
 *
 * The server stores one subscription per logged-in device (session). The
 * browser keeps its own subscription in the service worker. We also remember,
 * per user, that they turned notifications on in this browser, so after the
 * session is replaced (password change, logging back in) the same browser
 * reconnects quietly, but never for a different account using the browser.
 */

export type PushSupport =
  /** Notifications can be turned on here. */
  | 'supported'
  /** iPhone/iPad in a Safari tab: works only from the Home Screen app. */
  | 'needs-install'
  /** No Web Push here (old browser or iOS before 16.4, some in-app browsers). */
  | 'unsupported';

export function isIos(): boolean {
  return (
    /iPhone|iPad|iPod/.test(navigator.userAgent) ||
    // iPadOS reports itself as a Mac.
    (navigator.userAgent.includes('Macintosh') && navigator.maxTouchPoints > 1)
  );
}

export function isStandalone(): boolean {
  return (
    window.matchMedia?.('(display-mode: standalone)').matches ||
    (navigator as Navigator & { standalone?: boolean }).standalone === true
  );
}

export function pushSupport(): PushSupport {
  const hasApis = 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
  if (isIos() && !isStandalone()) return 'needs-install';
  return hasApis && window.isSecureContext ? 'supported' : 'unsupported';
}

export function permission(): NotificationPermission {
  return 'Notification' in window ? Notification.permission : 'default';
}

const rememberKey = (userId: number) => `la:push:${userId}`;
function remember(userId: number, on: boolean): void {
  try {
    if (on) localStorage.setItem(rememberKey(userId), '1');
    else localStorage.removeItem(rememberKey(userId));
  } catch {
    // Storage blocked: reconnecting after a new session just won't happen automatically.
  }
}
function remembered(userId: number): boolean {
  try {
    return localStorage.getItem(rememberKey(userId)) === '1';
  } catch {
    return false;
  }
}

/** Removes the per-user marker (e.g. when the account is deleted). */
export function forgetPush(userId: number): void {
  remember(userId, false);
}

function base64UrlToBytes(value: string): Uint8Array<ArrayBuffer> {
  const base64 = (value + '='.repeat((4 - (value.length % 4)) % 4)).replace(/-/g, '+').replace(/_/g, '/');
  const raw = atob(base64);
  const bytes = new Uint8Array(raw.length);
  for (let i = 0; i < raw.length; i++) bytes[i] = raw.charCodeAt(i);
  return bytes;
}

function sameKey(a: ArrayBuffer | null | undefined, b: Uint8Array): boolean {
  if (!a) return false;
  const x = new Uint8Array(a);
  return x.length === b.length && x.every((v, i) => v === b[i]);
}

async function registration(): Promise<ServiceWorkerRegistration> {
  await navigator.serviceWorker.register('/sw.js', { scope: '/' });
  return navigator.serviceWorker.ready;
}

async function existingSubscription(): Promise<PushSubscription | null> {
  if (!('serviceWorker' in navigator)) return null;
  const reg = await navigator.serviceWorker.getRegistration('/');
  return (await reg?.pushManager.getSubscription()) ?? null;
}

export class PermissionDeniedError extends Error {
  constructor(public readonly result: NotificationPermission) {
    super(
      result === 'denied'
        ? 'Notifications are blocked for Life Admin in this browser.'
        : 'Notifications weren’t allowed. Try again and choose Allow.',
    );
  }
}

/** The browser refused to create a push subscription (e.g. a private/Incognito window). */
export class PushSetupError extends Error {
  constructor() {
    super(
      'This browser couldn’t set up notifications. Private or Incognito windows don’t support them; try a normal window.',
    );
  }
}

/** Asks for permission (must run from a click), subscribes, and tells the server. */
export async function enablePush(publicKey: string, userId: number): Promise<void> {
  // Ask first, directly from the click: Safari only shows the prompt in response to one.
  const result = await Notification.requestPermission();
  if (result !== 'granted') throw new PermissionDeniedError(result);

  const reg = await registration();
  const key = base64UrlToBytes(publicKey);
  let sub = await reg.pushManager.getSubscription();
  // A subscription made with different server keys can't be used; replace it.
  if (sub && !sameKey(sub.options.applicationServerKey, key)) {
    await sub.unsubscribe();
    sub = null;
  }
  if (!sub) {
    try {
      sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: key });
    } catch {
      throw new PushSetupError();
    }
  }
  await notificationsApi.subscribe(sub.toJSON() as Parameters<typeof notificationsApi.subscribe>[0]);
  remember(userId, true);
}

/** Turns notifications off for this device: on the server first, then in the browser. */
export async function disablePush(userId: number): Promise<void> {
  await notificationsApi.unsubscribe();
  remember(userId, false);
  try {
    await (await existingSubscription())?.unsubscribe();
  } catch {
    // The server no longer sends here, which is what matters.
  }
}

/**
 * Runs once when the signed-in app loads. If this user turned notifications
 * on in this browser, re-attach the subscription to the current session (it
 * may be new). If the browser permission was revoked meanwhile, turn it off.
 */
export async function syncPushOnLoad(userId: number): Promise<void> {
  if (!remembered(userId) || pushSupport() !== 'supported') return;
  try {
    const sub = await existingSubscription();
    if (permission() !== 'granted' || !sub) {
      remember(userId, false);
      await notificationsApi.unsubscribe();
      return;
    }
    await notificationsApi.subscribe(sub.toJSON() as Parameters<typeof notificationsApi.subscribe>[0]);
  } catch {
    // Offline or push not set up on the server: try again next load.
  }
}

/** True when this device is really set up: the server has it and the browser still has its subscription. */
async function deviceIsOn(state: NotificationsState): Promise<boolean> {
  if (!state.push.thisDevice || permission() !== 'granted') return false;
  try {
    return (await existingSubscription()) !== null;
  } catch {
    return false;
  }
}

export interface PushStatus {
  state: NotificationsState | null;
  error: string | null;
  support: PushSupport;
  permission: NotificationPermission;
  /** Notifications are on for this device; null while still checking. */
  on: boolean | null;
  reload: () => Promise<void>;
  setState: (s: NotificationsState) => void;
}

/** Server notification state plus what this browser can do. */
export function usePushStatus(): PushStatus {
  const [state, setStateRaw] = useState<NotificationsState | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [on, setOn] = useState<boolean | null>(null);
  const [perm, setPerm] = useState<NotificationPermission>(permission);

  const setState = useCallback((s: NotificationsState) => {
    setStateRaw(s);
    setPerm(permission());
    void deviceIsOn(s).then(setOn);
  }, []);

  const reload = useCallback(async () => {
    try {
      setError(null);
      setState(await notificationsApi.state());
    } catch (err) {
      setError(errorMessage(err, 'Couldn’t load your notification settings.'));
    }
  }, [setState]);

  useEffect(() => {
    void reload();
  }, [reload]);

  return { state, error, support: pushSupport(), permission: perm, on, reload, setState };
}
