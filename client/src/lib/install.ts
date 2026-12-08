import { useSyncExternalStore } from 'react';

/**
 * "Install app" for browsers that offer it (Chrome and Edge on Android and
 * desktop, Samsung Internet). The browser fires `beforeinstallprompt` once,
 * soon after the page loads, if the site can be installed and isn't already;
 * we keep that event so a button can show the browser's install dialog later.
 *
 * Safari (iPhone/iPad) and Firefox never fire it: on iPhone, Settings shows
 * the Add to Home Screen guide instead.
 *
 * Imported from main.tsx so the listener exists before the event fires.
 */

interface BeforeInstallPromptEvent extends Event {
  prompt(): Promise<void>;
  readonly userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

let deferred: BeforeInstallPromptEvent | null = null;
const listeners = new Set<() => void>();
const notify = () => listeners.forEach((listener) => listener());

if (typeof window !== 'undefined') {
  window.addEventListener('beforeinstallprompt', (event) => {
    // Keep the event for our own button instead of the browser's banner.
    event.preventDefault();
    deferred = event as BeforeInstallPromptEvent;
    notify();
  });
  window.addEventListener('appinstalled', () => {
    deferred = null;
    notify();
  });
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** True while the browser is offering to install the app. */
export function useCanInstall(): boolean {
  return useSyncExternalStore(
    subscribe,
    () => deferred !== null,
    () => false,
  );
}

/** Shows the browser's install dialog. Each saved event can be used only once. */
export async function installApp(): Promise<'accepted' | 'dismissed' | 'unavailable'> {
  const event = deferred;
  if (!event) return 'unavailable';
  deferred = null;
  notify();
  await event.prompt();
  const { outcome } = await event.userChoice;
  return outcome;
}

/** Android phones and tablets: the app lands on the home screen rather than the desktop. */
export function isAndroid(): boolean {
  return /Android/i.test(navigator.userAgent);
}
