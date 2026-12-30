import { useEffect, useId, useMemo, useState } from 'react';
import type { NotificationSettings, UpdateNotificationSettingsInput } from '@life-admin/shared';
import { errorMessage } from '../../api/http';
import { notificationsApi } from '../../api/notifications';
import type { PushStatus } from '../../lib/push';
import { useToast } from '../../lib/toast';
import FormField from '../ui/FormField';

const deviceTimeZone = () => Intl.DateTimeFormat().resolvedOptions().timeZone;

const TIME_STEP_MINUTES = 5;

/** Every 5 minutes, as HH:MM (plus the saved value if it's off the grid). */
export function timeOptions(saved: string): string[] {
  const times: string[] = [];
  for (let m = 0; m < 24 * 60; m += TIME_STEP_MINUTES) {
    times.push(`${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`);
  }
  if (!times.includes(saved)) times.push(saved);
  return times.sort();
}

function formatTime(hhmm: string): string {
  const [h, m] = hhmm.split(':').map(Number);
  return new Date(2000, 0, 1, h, m).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' });
}

function timeZoneOptions(saved: string | null): string[] {
  const zones = typeof Intl.supportedValuesOf === 'function' ? Intl.supportedValuesOf('timeZone') : [];
  const all = new Set([...zones, deviceTimeZone(), ...(saved ? [saved] : [])]);
  return [...all].sort();
}

const zoneLabel = (tz: string) => tz.replace(/_/g, ' ');

/** When and whether the daily summary is sent. Changes save immediately. */
export default function DailySummaryCard({ status }: { status: PushStatus }) {
  const toast = useToast();
  const switchId = useId();
  const [settings, setSettings] = useState<NotificationSettings | null>(status.state?.settings ?? null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (status.state) setSettings(status.state.settings);
  }, [status.state]);

  async function save(patch: UpdateNotificationSettingsInput, quiet = false) {
    if (!settings) return;
    const previous = settings;
    setSettings({ ...settings, ...patch } as NotificationSettings); // optimistic
    setSaving(true);
    try {
      const saved = await notificationsApi.updateSettings(patch);
      setSettings(saved);
      if (status.state) status.setState({ ...status.state, settings: saved });
      if (!quiet) toast('Saved');
    } catch (err) {
      setSettings(previous);
      toast(errorMessage(err, 'Couldn’t save that change. Please try again.'), { tone: 'error' });
    } finally {
      setSaving(false);
    }
  }

  // First visit: record this device's time zone so summaries arrive at the right local time.
  const needsZone = settings !== null && settings.timezone === null;
  useEffect(() => {
    if (needsZone) void save({ timezone: deviceTimeZone() }, true);
  }, [needsZone]);

  const times = useMemo(() => timeOptions(settings?.dailySummaryTime ?? '08:00'), [settings?.dailySummaryTime]);
  const zones = useMemo(() => timeZoneOptions(settings?.timezone ?? null), [settings?.timezone]);

  if (!settings) return null;
  const device = deviceTimeZone();
  const zoneDiffers = settings.timezone !== null && settings.timezone !== device;

  return (
    <section className="card" aria-labelledby="summary-heading">
      <div className="setting-row">
        <div className="setting-text">
          <h2 id="summary-heading">
            <label htmlFor={switchId}>Daily summary</label>
          </h2>
          <p className="card-subtitle">
            Every day at the time below, a notification lists your tasks that are overdue, due today or due
            tomorrow, or tells you nothing is due.
          </p>
        </div>
        <input
          id={switchId}
          type="checkbox"
          role="switch"
          className="switch"
          checked={settings.dailySummary}
          onChange={(e) => void save({ dailySummary: e.target.checked })}
          disabled={saving}
        />
      </div>

      <div className="form-row setting-fields">
        <FormField label="Time">
          <select
            className="input"
            value={settings.dailySummaryTime}
            onChange={(e) => void save({ dailySummaryTime: e.target.value })}
            disabled={!settings.dailySummary}
          >
            {times.map((t) => (
              <option key={t} value={t}>
                {formatTime(t)}
              </option>
            ))}
          </select>
        </FormField>
        <FormField
          label="Time zone"
          hint={
            zoneDiffers ? (
              <>
                This device is set to {zoneLabel(device)}.{' '}
                <button type="button" className="link-button" onClick={() => void save({ timezone: device })}>
                  Use that
                </button>
              </>
            ) : undefined
          }
        >
          <select
            className="input"
            value={settings.timezone ?? device}
            onChange={(e) => void save({ timezone: e.target.value })}
            disabled={!settings.dailySummary}
          >
            {zones.map((z) => (
              <option key={z} value={z}>
                {zoneLabel(z)}
              </option>
            ))}
          </select>
        </FormField>
      </div>
      {status.on === false && settings.dailySummary && (
        <p className="card-note">Turn on notifications above to receive it on this device.</p>
      )}
    </section>
  );
}
