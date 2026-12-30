/** Notification settings, push subscriptions and the daily summary. */
import { describe, expect, it } from 'vitest';
import { signedIn, startApp, subscription, type TestApp } from './helpers';

// 2027-03-10 is a Wednesday. London is on GMT (UTC+0) until 28 March.
const DAY = '2027-03-10';
const at = (utc: string) => new Date(`${DAY}T${utc}:00Z`);

async function subscribed(app: TestApp, name = 'Alice') {
  const who = await signedIn(app, name);
  await who.client.patch('/api/notifications/settings', { timezone: 'Europe/London' });
  const sub = subscription();
  expect((await who.client.put('/api/notifications/push', sub)).status).toBe(204);
  return { ...who, sub };
}

describe('settings', () => {
  it('starts with defaults', async () => {
    const app = await startApp();
    const { client } = await signedIn(app);
    const { body } = await client.get('/api/notifications');
    expect(body).toEqual({
      settings: { timezone: null, dailySummary: true, dailySummaryTime: '08:00' },
      push: { configured: true, publicKey: app.push.publicKey, thisDevice: false, otherDevices: 0 },
    });
  });

  it('saves changes and rejects bad values', async () => {
    const app = await startApp();
    const { client } = await signedIn(app);
    const ok = await client.patch('/api/notifications/settings', { timezone: 'America/New_York', dailySummaryTime: '18:30' });
    expect(ok.body).toEqual({ timezone: 'America/New_York', dailySummary: true, dailySummaryTime: '18:30' });
    expect((await client.patch('/api/notifications/settings', { timezone: 'Mars/Olympus' })).status).toBe(400);
    expect((await client.patch('/api/notifications/settings', { dailySummaryTime: '25:00' })).status).toBe(400);
    expect((await client.patch('/api/notifications/settings', {})).status).toBe(400);
  });
});

describe('turning push on and off', () => {
  it('only accepts the browsers’ push services (no SSRF)', async () => {
    const app = await startApp();
    const { client } = await signedIn(app);
    for (const endpoint of [
      'https://evil.example/push',
      'https://fcm.googleapis.com.evil.example/x',
      'https://fcm.googleapis.com:8443/x',
      'https://user:pass@fcm.googleapis.com/x',
      'http://fcm.googleapis.com/x',
      'https://169.254.169.254/latest/meta-data',
    ]) {
      const res = await client.put('/api/notifications/push', { ...subscription(), endpoint });
      expect(res.status, endpoint).toBe(400);
    }
    expect((await client.get('/api/notifications')).body.push.thisDevice).toBe(false);
  });

  it('is per device', async () => {
    const app = await startApp();
    const { client, email } = await subscribed(app);
    const laptop = app.client();
    await laptop.login(email);

    expect((await client.get('/api/notifications')).body.push).toMatchObject({ thisDevice: true, otherDevices: 0 });
    expect((await laptop.get('/api/notifications')).body.push).toMatchObject({ thisDevice: false, otherDevices: 1 });

    expect((await client.delete('/api/notifications/push')).status).toBe(204);
    expect((await client.get('/api/notifications')).body.push.thisDevice).toBe(false);
  });

  it('logging out a device stops its notifications', async () => {
    const app = await startApp();
    const { client } = await subscribed(app);
    await client.post('/api/auth/logout');
    expect(app.db.prepare('SELECT COUNT(*) AS n FROM push_subscriptions').get()).toEqual({ n: 1 - 1 });
  });

  it('a browser used by a new account moves its subscription to that account', async () => {
    const app = await startApp();
    const alice = await subscribed(app, 'Alice');
    const bob = await signedIn(app, 'Bob');
    await bob.client.put('/api/notifications/push', alice.sub);
    expect((await alice.client.get('/api/notifications')).body.push.thisDevice).toBe(false);
    expect((await bob.client.get('/api/notifications')).body.push.thisDevice).toBe(true);
  });

  it('test notification: only to this device, and only when it’s on', async () => {
    const app = await startApp();
    const { client, sub } = await subscribed(app);
    const other = await signedIn(app, 'Other');
    expect((await other.client.post('/api/notifications/test')).status).toBe(400);

    expect((await client.post('/api/notifications/test')).body).toEqual({ sent: 1 });
    expect(app.push.sent.map((s) => s.endpoint)).toEqual([sub.endpoint]);
  });

  it('test notification is rate-limited (5 per 10 minutes)', async () => {
    const app = await startApp();
    const { client } = await subscribed(app);
    for (let i = 0; i < 5; i++) expect((await client.post('/api/notifications/test')).status).toBe(200);
    expect((await client.post('/api/notifications/test')).status).toBe(429);
  });
});

describe('daily summary', () => {
  const run = (app: TestApp, time: string) => app.modules.notifications.service.runDailySummaries(at(time));

  it('sends at the chosen local time, once a day', async () => {
    const app = await startApp();
    const { client } = await subscribed(app);
    await client.createTask({ title: 'Pay council tax', dueDate: DAY });
    await client.createTask({ title: 'Old bill', dueDate: '2027-03-01' });
    await client.createTask({ title: 'Tomorrow thing', dueDate: '2027-03-11' });

    expect(await run(app, '07:59')).toEqual({ sent: 0 });
    expect(await run(app, '08:00')).toEqual({ sent: 1 });
    expect(await run(app, '08:01')).toEqual({ sent: 0 });

    const [{ message, options }] = app.push.sent;
    expect(message.title).toBe('1 task due today');
    expect(message.body).toContain('Pay council tax');
    expect(message.body).toContain('1 overdue');
    expect(message.body).toContain('1 due tomorrow');
    expect(options).toMatchObject({ topic: 'dailysummary' });
    // Apple rejects topics with anything but letters and digits (BadWebPushTopic), up to 32.
    expect(options.topic).toMatch(/^[A-Za-z0-9]{1,32}$/);
  });

  it('uses each user’s time zone', async () => {
    const app = await startApp();
    const { client } = await subscribed(app);
    await client.patch('/api/notifications/settings', { timezone: 'America/New_York' }); // UTC−5 in March (until the 14th)
    await client.createTask({ dueDate: DAY });
    expect(await run(app, '08:00')).toEqual({ sent: 0 });
    expect(await run(app, '13:00')).toEqual({ sent: 1 });
  });

  it('catches up for up to 2 hours (e.g. after a restart), then skips the day', async () => {
    const app = await startApp();
    const { client } = await subscribed(app);
    await client.createTask({ dueDate: DAY });
    expect(await run(app, '10:00')).toEqual({ sent: 0 });
    expect(await run(app, '09:59')).toEqual({ sent: 1 });
  });

  it('still sends on days with nothing due, saying so', async () => {
    const app = await startApp();
    const { client } = await subscribed(app);
    await client.createTask({ dueDate: '2027-03-20' });
    const done = await client.createTask({ dueDate: DAY });
    await client.patch(`/api/tasks/${done.id}`, { completed: true });
    expect(await run(app, '08:00')).toEqual({ sent: 1 });
    expect(app.push.sent[0].message.title).toBe('Nothing due today');
    expect(await run(app, '08:01')).toEqual({ sent: 0 });
  });

  it('sends to an account with no tasks at all', async () => {
    const app = await startApp();
    await subscribed(app);
    expect(await run(app, '08:00')).toEqual({ sent: 1 });
  });

  it('respects turning the summary off', async () => {
    const app = await startApp();
    const { client } = await subscribed(app);
    await client.createTask({ dueDate: DAY });
    await client.patch('/api/notifications/settings', { dailySummary: false });
    expect(await run(app, '08:00')).toEqual({ sent: 0 });
  });

  it('removes subscriptions the push service says are gone', async () => {
    const app = await startApp();
    const { client, sub } = await subscribed(app);
    await client.createTask({ dueDate: DAY });
    app.push.results[sub.endpoint] = 'gone';
    expect(await run(app, '08:00')).toEqual({ sent: 0 });
    expect((await client.get('/api/notifications')).body.push.thisDevice).toBe(false);
  });

  it('goes to every device that has it on', async () => {
    const app = await startApp();
    const { client, email } = await subscribed(app);
    const laptop = app.client();
    await laptop.login(email);
    await laptop.put('/api/notifications/push', subscription());
    await client.createTask({ dueDate: DAY });
    await run(app, '08:00');
    expect(app.push.sent).toHaveLength(2);
  });
});
