import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useCurrentUser } from '../../lib/auth';
import { isIos, usePushStatus } from '../../lib/push';
import { BellIcon, CloseIcon } from '../ui/Icons';

const dismissKey = (userId: number) => `la:reminderPrompt:${userId}`;

function isDismissed(userId: number): boolean {
  try {
    return localStorage.getItem(dismissKey(userId)) === 'dismissed';
  } catch {
    return false;
  }
}

/**
 * Dashboard nudge to set up reminders on this device, until it's done or
 * dismissed. Hidden where notifications can't work or were blocked.
 */
export default function ReminderPrompt() {
  const user = useCurrentUser();
  const [dismissed, setDismissed] = useState(() => isDismissed(user.id));
  if (dismissed) return null;
  return (
    <PromptBody
      onDismiss={() => {
        try {
          localStorage.setItem(dismissKey(user.id), 'dismissed');
        } catch {
          // Storage blocked: it just comes back next visit.
        }
        setDismissed(true);
      }}
    />
  );
}

function PromptBody({ onDismiss }: { onDismiss: () => void }) {
  const { state, support, permission, on } = usePushStatus();
  if (!state?.push.configured || on !== false || support === 'unsupported' || permission === 'denied') return null;

  const install = support === 'needs-install';
  const device = isIos() ? (/iPad/.test(navigator.userAgent) || !/iPhone/.test(navigator.userAgent) ? 'iPad' : 'iPhone') : null;

  return (
    <section className="card reminder-prompt" aria-label="Set up reminders">
      <span className="notify-status-icon on" aria-hidden="true">
        <BellIcon width={18} height={18} />
      </span>
      <div className="reminder-prompt-text">
        <strong>{install ? `Get reminders on your ${device ?? 'phone'}` : 'Never miss a due date'}</strong>
        <span className="muted">
          {install
            ? 'Add Life Admin to your Home Screen to get a daily summary of what’s due.'
            : 'Get a daily notification with what’s overdue and due today.'}
        </span>
      </div>
      <Link to="/settings" className="button primary small">
        {install ? 'Show me how' : 'Turn on'}
      </Link>
      <button type="button" className="icon-button" onClick={onDismiss} aria-label="Dismiss">
        <CloseIcon width={16} height={16} />
      </button>
    </section>
  );
}
