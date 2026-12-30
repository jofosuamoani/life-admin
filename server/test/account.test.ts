/** Account page: profile, password, devices, deleting the account. */
import { describe, expect, it } from 'vitest';
import { runMigrations } from '../src/db/migrations';
import { PASSWORD, signedIn, startApp, subscription } from './helpers';

const NEW_PASSWORD = 'battery-staple-2';

describe('profile', () => {
  it('changes the name without a password', async () => {
    const app = await startApp();
    const { client } = await signedIn(app);
    const res = await client.patch('/api/auth/me', { name: 'Alice Smith' });
    expect(res.body.name).toBe('Alice Smith');
  });

  it('changing the email needs the current password', async () => {
    const app = await startApp();
    const { client } = await signedIn(app);
    expect((await client.patch('/api/auth/me', { email: 'new@example.com' })).status).toBe(400);
    expect((await client.patch('/api/auth/me', { email: 'new@example.com', currentPassword: 'wrong' })).status).toBe(400);
    const ok = await client.patch('/api/auth/me', { email: 'New@Example.com', currentPassword: PASSWORD });
    expect(ok.body.email).toBe('new@example.com');
    expect((await app.client().login('new@example.com')).status).toBe(200);
  });

  it('can’t take an email that another account uses', async () => {
    const app = await startApp();
    const alice = await signedIn(app, 'Alice');
    const bob = await signedIn(app, 'Bob');
    const res = await bob.client.patch('/api/auth/me', { email: alice.email, currentPassword: PASSWORD });
    expect(res.status).toBe(409);
  });
});

describe('changing the password', () => {
  it('needs the current password', async () => {
    const app = await startApp();
    const { client } = await signedIn(app);
    const res = await client.put('/api/auth/password', { currentPassword: 'wrong', newPassword: NEW_PASSWORD });
    expect(res.status).toBe(400); // not 401, so the app doesn't log the user out
    expect(res.body.details[0].path).toBe('currentPassword');
  });

  it('logs out other devices and gives this one a new session', async () => {
    const app = await startApp();
    const { client, email } = await signedIn(app);
    const phone = app.client();
    await phone.login(email);
    const oldCookie = client.cookie;

    const res = await client.put('/api/auth/password', { currentPassword: PASSWORD, newPassword: NEW_PASSWORD });
    expect(res.body).toEqual({ otherSessionsEnded: 1 });
    expect(client.cookie).not.toBe(oldCookie);
    expect((await client.get('/api/auth/me')).status).toBe(200);
    expect((await phone.get('/api/auth/me')).status).toBe(401);

    const stolen = app.client();
    stolen.cookie = oldCookie;
    expect((await stolen.get('/api/auth/me')).status).toBe(401);

    expect((await app.client().login(email)).status).toBe(401);
    expect((await app.client().login(email, NEW_PASSWORD)).status).toBe(200);
  });

  it('limits wrong current-password attempts', async () => {
    const app = await startApp();
    const { client } = await signedIn(app);
    for (let i = 0; i < 10; i++) await client.put('/api/auth/password', { currentPassword: `wrong-${i}`, newPassword: NEW_PASSWORD });
    const res = await client.put('/api/auth/password', { currentPassword: PASSWORD, newPassword: NEW_PASSWORD });
    expect(res.status).toBe(429);
  });
});

describe('devices', () => {
  it('lists devices and logs one out', async () => {
    const app = await startApp();
    const { client, email } = await signedIn(app);
    const phone = app.client();
    await phone.request('POST', '/api/auth/login', { email, password: PASSWORD }, {
      'User-Agent': 'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36',
    });

    const devices = (await client.get('/api/auth/sessions')).body;
    expect(devices).toHaveLength(2);
    expect(devices.filter((d: any) => d.current)).toHaveLength(1);
    const other = devices.find((d: any) => !d.current);
    expect(other.device).toMatch(/Chrome on Android/);

    expect((await client.delete(`/api/auth/sessions/${other.id}`)).status).toBe(204);
    expect((await phone.get('/api/auth/me')).status).toBe(401);
    expect((await client.get('/api/auth/me')).status).toBe(200);
  });

  it('logs out all other devices', async () => {
    const app = await startApp();
    const { client, email } = await signedIn(app);
    const others = [app.client(), app.client()];
    for (const c of others) await c.login(email);
    expect((await client.delete('/api/auth/sessions')).body).toEqual({ ended: 2 });
    for (const c of others) expect((await c.get('/api/auth/me')).status).toBe(401);
    expect((await client.get('/api/auth/me')).status).toBe(200);
  });

  it('shows which devices get notifications', async () => {
    const app = await startApp();
    const { client } = await signedIn(app);
    await client.put('/api/notifications/push', subscription());
    const [device] = (await client.get('/api/auth/sessions')).body;
    expect(device.notifications).toBe(true);
  });
});

describe('deleting the account', () => {
  it('needs the password, then removes everything', async () => {
    const app = await startApp();
    const { client, email, user } = await signedIn(app);
    await client.createTask();
    await client.patch('/api/notifications/settings', { timezone: 'Europe/London' });
    await client.put('/api/notifications/push', subscription());

    expect((await client.delete('/api/auth/me', { password: 'wrong' })).status).toBe(400);
    expect((await client.delete('/api/auth/me', { password: PASSWORD })).status).toBe(204);

    for (const table of ['users', 'tasks', 'sessions', 'notification_settings', 'push_subscriptions']) {
      const column = table === 'users' ? 'id' : 'user_id';
      const { n } = app.db.prepare(`SELECT COUNT(*) AS n FROM ${table} WHERE ${column} = ?`).get(user.id) as { n: number };
      expect(n, table).toBe(0);
    }
    expect((await client.get('/api/auth/me')).status).toBe(401);
    expect((await app.client().login(email)).status).toBe(401);
  });
});

describe('welcome tour', () => {
  it('new accounts haven’t seen it; marking it done sticks, across logins', async () => {
    const app = await startApp();
    const { client, user, email } = await signedIn(app);
    expect(user.tourDone).toBe(false);
    expect((await client.get('/api/auth/me')).body.tourDone).toBe(false);

    expect((await client.post('/api/auth/tour')).status).toBe(204);
    expect((await client.get('/api/auth/me')).body.tourDone).toBe(true);
    expect((await app.client().login(email)).body.tourDone).toBe(true);
    // Again is harmless.
    expect((await client.post('/api/auth/tour')).status).toBe(204);
  });

  it('needs a login and only affects your own account', async () => {
    const app = await startApp();
    expect((await app.client().post('/api/auth/tour')).status).toBe(401);
    const alice = await signedIn(app, 'Alice');
    const bob = await signedIn(app, 'Bob');
    await alice.client.post('/api/auth/tour');
    expect((await bob.client.get('/api/auth/me')).body.tourDone).toBe(false);
  });

  it('accounts from before the tour existed are marked as having seen it', async () => {
    const app = await startApp();
    // Undo migration 6, add an account, then migrate again.
    app.db.exec("DELETE FROM schema_migrations WHERE id = 6; ALTER TABLE users DROP COLUMN tour_done_at;");
    app.db.exec(
      "INSERT INTO users (name, email, password_hash, created_at, updated_at) VALUES ('Old', 'old@example.com', 'x', '2026-01-01', '2026-01-01')",
    );
    runMigrations(app.db);
    expect(app.db.prepare("SELECT tour_done_at FROM users WHERE email = 'old@example.com'").get()).toEqual({
      tour_done_at: '2026-01-01',
    });
  });
});
