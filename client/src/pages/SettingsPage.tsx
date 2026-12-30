import { Link } from 'react-router-dom';
import DailySummaryCard from '../components/settings/DailySummaryCard';
import DeviceNotificationsCard from '../components/settings/DeviceNotificationsCard';
import InstallAppCard from '../components/settings/InstallAppCard';
import TourCard from '../components/settings/TourCard';
import Alert from '../components/ui/Alert';
import PageHeader from '../components/ui/PageHeader';
import { usePushStatus } from '../lib/push';
import { useDocumentTitle } from '../lib/useDocumentTitle';

export default function SettingsPage() {
  useDocumentTitle('Settings');
  const status = usePushStatus();

  return (
    <div className="page page-narrow">
      <PageHeader
        title="Settings"
        subtitle={
          <>
            Reminders, notifications and the welcome tour. Looking for your profile? Go to{' '}
            <Link to="/account" className="link">
              Account
            </Link>
            .
          </>
        }
      />

      {status.error && !status.state && (
        <Alert
          tone="error"
          action={
            <button type="button" className="button secondary small" onClick={() => void status.reload()}>
              Try again
            </button>
          }
        >
          {status.error}
        </Alert>
      )}

      {!(status.error && !status.state) && (
        <>
          <DeviceNotificationsCard status={status} />
          <DailySummaryCard status={status} />
          <InstallAppCard />
        </>
      )}
      <TourCard />
      <p className="settings-later muted">
        Coming later: email reminders, reminders a few days before a due date, and calendar sync.
      </p>
    </div>
  );
}
