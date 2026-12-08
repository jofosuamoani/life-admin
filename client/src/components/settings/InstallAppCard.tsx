import { useState } from 'react';
import { installApp, isAndroid, useCanInstall } from '../../lib/install';
import { useToast } from '../../lib/toast';
import { InstallIcon } from '../ui/Icons';

/**
 * Offers the browser's own install dialog where there is one (Chrome/Edge on
 * Android and desktop). Hidden everywhere else, including once installed.
 */
export default function InstallAppCard() {
  const canInstall = useCanInstall();
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  if (!canInstall) return null;

  const android = isAndroid();

  async function install() {
    setBusy(true);
    try {
      const outcome = await installApp();
      if (outcome === 'accepted') {
        toast(android ? 'Life Admin is on your home screen' : 'Life Admin is installed');
      }
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="card" aria-labelledby="install-app-heading">
      <div className="card-header">
        <div>
          <h2 id="install-app-heading">Install the app</h2>
          <p className="card-subtitle">
            {android
              ? 'Add Life Admin to your home screen. It opens like an app, without the browser bars.'
              : 'Open Life Admin in its own window, from your dock, taskbar or Start menu.'}
          </p>
        </div>
      </div>
      <div className="notify-status">
        <span className="notify-status-icon" aria-hidden="true">
          <InstallIcon width={18} height={18} />
        </span>
        <div className="notify-status-text">
          <strong>{android ? 'Add to home screen' : 'Install on this computer'}</strong>
          <span className="muted">You stay logged in, and notifications keep working.</span>
        </div>
        <div className="notify-actions">
          <button type="button" className="button secondary" onClick={install} disabled={busy}>
            <InstallIcon width={16} height={16} />
            Install app
          </button>
        </div>
      </div>
    </section>
  );
}
