import { useState } from 'react';
import { Link } from 'react-router-dom';
import { errorMessage } from '../../api/http';
import { notificationsApi } from '../../api/notifications';
import { useCurrentUser } from '../../lib/auth';
import { disablePush, enablePush, isIos, PermissionDeniedError, PushSetupError, type PushStatus } from '../../lib/push';
import { useToast } from '../../lib/toast';
import Alert from '../ui/Alert';
import { BellIcon, BellOffIcon } from '../ui/Icons';
import Spinner from '../ui/Spinner';
import InstallGuide from './InstallGuide';

/** Turn push notifications on or off for this browser, with the setup guide where needed. */
export default function DeviceNotificationsCard({ status }: { status: PushStatus }) {
  const user = useCurrentUser();
  const toast = useToast();
  const [busy, setBusy] = useState<'on' | 'off' | 'test' | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const { state, support, permission, on } = status;

  async function turnOn() {
    if (!state?.push.publicKey) return;
    setBusy('on');
    setProblem(null);
    try {
      // The summary needs a time zone; make sure the server has one before the first one is due.
      if (!state.settings.timezone) {
        await notificationsApi.updateSettings({ timezone: Intl.DateTimeFormat().resolvedOptions().timeZone });
      }
      await enablePush(state.push.publicKey, user.id);
      toast('Notifications are on for this device');
    } catch (err) {
      setProblem(
        err instanceof PermissionDeniedError || err instanceof PushSetupError
          ? err.message
          : errorMessage(err, 'Couldn’t turn on notifications. Please try again.'),
      );
    } finally {
      setBusy(null);
      await status.reload();
    }
  }

  async function turnOff() {
    setBusy('off');
    setProblem(null);
    try {
      await disablePush(user.id);
      toast('Notifications are off for this device');
    } catch (err) {
      setProblem(errorMessage(err, 'Couldn’t turn off notifications. Please try again.'));
    } finally {
      setBusy(null);
      await status.reload();
    }
  }

  async function sendTest() {
    setBusy('test');
    setProblem(null);
    try {
      await notificationsApi.sendTest();
      toast('Test sent. It should appear in a few seconds.');
    } catch (err) {
      setProblem(errorMessage(err, 'Couldn’t send a test notification.'));
    } finally {
      setBusy(null);
    }
  }

  function body() {
    if (!state || on === null) {
      return (
        <div className="card-loader small" aria-label="Loading">
          <Spinner />
        </div>
      );
    }
    if (!state.push.configured) {
      return <Alert>Notifications aren’t set up on this server yet.</Alert>;
    }
    if (support === 'needs-install') return <InstallGuide />;
    if (support === 'unsupported') {
      return (
        <Alert>
          {isIos()
            ? 'Notifications need iOS 16.4 or later. Update your iPhone or iPad in Settings → General → Software Update.'
            : 'This browser doesn’t support notifications. Try a recent version of Chrome, Edge, Firefox or Safari.'}
        </Alert>
      );
    }
    if (permission === 'denied' && !on) {
      return (
        <Alert tone="error">
          Notifications are blocked for Life Admin in this browser.{' '}
          {isIos()
            ? 'To allow them, open the Settings app → Notifications → Life Admin.'
            : 'To allow them, click the icon at the left of the address bar, allow Notifications, then reload this page.'}
        </Alert>
      );
    }
    if (on) {
      return (
        <div className="notify-status">
          <span className="notify-status-icon on" aria-hidden="true">
            <BellIcon width={18} height={18} />
          </span>
          <div className="notify-status-text">
            <strong>On for this device</strong>
            <span className="muted">Reminders will appear here, even when Life Admin is closed.</span>
          </div>
          <div className="notify-actions">
            <button type="button" className="button secondary small" onClick={sendTest} disabled={busy !== null}>
              {busy === 'test' && <Spinner />}
              Send test
            </button>
            <button type="button" className="button secondary small" onClick={turnOff} disabled={busy !== null}>
              {busy === 'off' && <Spinner />}
              Turn off
            </button>
          </div>
        </div>
      );
    }
    return (
      <div className="notify-status">
        <span className="notify-status-icon" aria-hidden="true">
          <BellOffIcon width={18} height={18} />
        </span>
        <div className="notify-status-text">
          <strong>Off for this device</strong>
          <span className="muted">Your browser will ask for permission.</span>
        </div>
        <div className="notify-actions">
          <button type="button" className="button primary" onClick={turnOn} disabled={busy !== null}>
            {busy === 'on' ? <Spinner /> : <BellIcon width={16} height={16} />}
            Turn on notifications
          </button>
        </div>
      </div>
    );
  }

  const others = state?.push.otherDevices ?? 0;
  return (
    <section className="card" aria-labelledby="device-notify-heading">
      <div className="card-header">
        <div>
          <h2 id="device-notify-heading">Notifications on this device</h2>
          <p className="card-subtitle">Turn them on for each phone or computer you want reminders on.</p>
        </div>
      </div>
      {body()}
      {problem && (
        <div className="notify-problem">
          <Alert tone="error">{problem}</Alert>
        </div>
      )}
      {others > 0 && (
        <p className="card-note">
          Also on for {others === 1 ? '1 other device' : `${others} other devices`}. Logging a device out stops its
          notifications (see{' '}
          <Link to="/account" className="link">
            Devices
          </Link>
          ).
        </p>
      )}
    </section>
  );
}
