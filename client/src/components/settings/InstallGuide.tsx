import { AddSquareIcon, ShareIcon } from '../ui/Icons';

/**
 * Steps for adding Life Admin to the Home Screen on iPhone/iPad. Apple only
 * allows web notifications from Home Screen apps (iOS/iPadOS 16.4+).
 */
export default function InstallGuide({ compact = false }: { compact?: boolean }) {
  return (
    <div className="install-guide">
      {!compact && (
        <p className="install-intro">
          On iPhone and iPad, notifications only work when Life Admin is opened from your Home Screen. It takes
          a few seconds to set up:
        </p>
      )}
      <ol className="install-steps">
        <li>
          <span className="install-step-icon" aria-hidden="true">
            <ShareIcon width={18} height={18} />
          </span>
          <span>
            Tap the <strong>Share</strong> button. In Safari it’s in the toolbar (at the bottom on iPhone, at the
            top on iPad). In Chrome it’s in the address bar.
          </span>
        </li>
        <li>
          <span className="install-step-icon" aria-hidden="true">
            <AddSquareIcon width={18} height={18} />
          </span>
          <span>
            Scroll down and tap <strong>Add to Home Screen</strong>, then tap <strong>Add</strong>.
          </span>
        </li>
        <li>
          <span className="install-step-icon install-step-app" aria-hidden="true">
            <img src="/apple-touch-icon.png" alt="" width={22} height={22} />
          </span>
          <span>
            Open <strong>Life Admin</strong> from your Home Screen and log in. The Home Screen app keeps its own
            login, separate from the browser.
          </span>
        </li>
        <li>
          <span className="install-step-icon" aria-hidden="true">
            4
          </span>
          <span>
            Go to <strong>Settings</strong> and tap <strong>Turn on notifications</strong>.
          </span>
        </li>
      </ol>
      <p className="field-hint">
        Needs iOS 16.4 or later. Don’t see Add to Home Screen? Tap <strong>Edit Actions</strong> at the bottom of
        the share menu to add it.
      </p>
    </div>
  );
}
