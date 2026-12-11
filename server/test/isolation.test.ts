/**
 * Data isolation: one user can never see, change or delete another user's
 * data. A task that belongs to someone else must look exactly like a task
 * that doesn't exist (404), so ids can't be probed.
 */
import { describe, expect, it } from 'vitest';
import { signedIn, startApp, subscription } from './helpers';

async function twoUsers() {
  const app = await startApp();
  const alice = await signedIn(app, 'Alice');
  const bob = await signedIn(app, 'Bob');
  const task = await alice.client.createTask({ title: 'Alice’s tax return', category: 'Money', dueDate: '2027-04-15' });
  return { app, alice, bob, task };
}

describe('tasks belong to one user', () => {
  it('lists only your own tasks', async () => {
    const { alice, bob } = await twoUsers();
    await bob.client.createTask({ title: 'Bob’s MOT' });

    const aliceList = await alice.client.get('/api/tasks');
    const bobList = await bob.client.get('/api/tasks');
    expect(aliceList.body.map((t: any) => t.title)).toEqual(['Alice’s tax return']);
    expect(bobList.body.map((t: any) => t.title)).toEqual(['Bob’s MOT']);
  });

  it('someone else’s task is "not found", the same as one that doesn’t exist', async () => {
    const { bob, task } = await twoUsers();
    const theirs = await bob.client.get(`/api/tasks/${task.id}`);
    const missing = await bob.client.get('/api/tasks/999999');
    expect(theirs.status).toBe(404);
    expect(missing.status).toBe(404);
    // Same response apart from the id it echoes back.
    expect(theirs.body.error.replace(String(task.id), 'N')).toBe(missing.body.error.replace('999999', 'N'));
  });

  it('can’t edit, complete or delete someone else’s task', async () => {
    const { alice, bob, task } = await twoUsers();

    expect((await bob.client.patch(`/api/tasks/${task.id}`, { title: 'Hacked' })).status).toBe(404);
    expect((await bob.client.patch(`/api/tasks/${task.id}`, { completed: true })).status).toBe(404);
    expect((await bob.client.delete(`/api/tasks/${task.id}`)).status).toBe(404);

    const after = await alice.client.get(`/api/tasks/${task.id}`);
    expect(after.status).toBe(200);
    expect(after.body).toMatchObject({ title: 'Alice’s tax return', completed: false });
  });

  it('ignores a user id sent in the request body', async () => {
    const { alice, bob } = await twoUsers();
    const res = await bob.client.post('/api/tasks', {
      title: 'Planted',
      category: 'Personal',
      priority: 'Low',
      dueDate: null,
      userId: alice.user.id,
      user_id: alice.user.id,
    });
    // Either rejected as an unknown field or created for Bob, never for Alice.
    const aliceTitles = (await alice.client.get('/api/tasks')).body.map((t: any) => t.title);
    expect(aliceTitles).not.toContain('Planted');
    if (res.status === 201) {
      expect((await bob.client.get('/api/tasks')).body.map((t: any) => t.title)).toContain('Planted');
    }
  });
});

describe('signed-out requests are refused', () => {
  it.each([
    ['GET', '/api/tasks'],
    ['GET', '/api/tasks/1'],
    ['POST', '/api/tasks'],
    ['PATCH', '/api/tasks/1'],
    ['DELETE', '/api/tasks/1'],
    ['GET', '/api/auth/me'],
    ['PATCH', '/api/auth/me'],
    ['DELETE', '/api/auth/me'],
    ['PUT', '/api/auth/password'],
    ['GET', '/api/auth/sessions'],
    ['DELETE', '/api/auth/sessions'],
    ['GET', '/api/notifications'],
    ['PATCH', '/api/notifications/settings'],
    ['PUT', '/api/notifications/push'],
    ['DELETE', '/api/notifications/push'],
    ['POST', '/api/notifications/test'],
  ])('%s %s → 401', async (method, path) => {
    const app = await startApp();
    const res = await app.client().request(method, path, method === 'GET' ? undefined : {});
    expect(res.status).toBe(401);
  });

  it('a made-up session cookie is refused', async () => {
    const app = await startApp();
    const client = app.client();
    client.cookie = 'la_session=' + 'a'.repeat(64);
    expect((await client.get('/api/tasks')).status).toBe(401);
  });
});

describe('devices and notifications belong to one user', () => {
  it('can’t log out someone else’s device', async () => {
    const { alice, bob } = await twoUsers();
    const [aliceDevice] = (await alice.client.get('/api/auth/sessions')).body;
    const res = await bob.client.delete(`/api/auth/sessions/${aliceDevice.id}`);
    expect(res.status).toBe(404);
    expect((await alice.client.get('/api/auth/me')).status).toBe(200);
  });

  it('notification settings are per user', async () => {
    const { alice, bob } = await twoUsers();
    await alice.client.patch('/api/notifications/settings', { timezone: 'Europe/London', dailySummaryTime: '07:30' });
    const bobState = (await bob.client.get('/api/notifications')).body;
    expect(bobState.settings).toMatchObject({ timezone: null, dailySummaryTime: '08:00' });
  });

  it('a daily summary only mentions your own tasks', async () => {
    const { app, alice, bob } = await twoUsers();
    await alice.client.createTask({ title: 'Alice due today', dueDate: '2027-03-10' });
    await bob.client.createTask({ title: 'Bob due today', dueDate: '2027-03-10' });
    for (const who of [alice, bob]) {
      await who.client.patch('/api/notifications/settings', { timezone: 'Europe/London' });
      await who.client.put('/api/notifications/push', subscription());
    }
    await app.modules.notifications.service.runDailySummaries(new Date('2027-03-10T08:05:00Z'));

    const bodies = app.push.sent.map((s) => s.message.body);
    expect(bodies).toHaveLength(2);
    expect(bodies.filter((b) => b.includes('Alice due today'))).toHaveLength(1);
    expect(bodies.find((b) => b.includes('Alice due today'))).not.toContain('Bob');
  });
});

describe('repeating tasks stay private', () => {
  it('the next occurrence belongs to the same user, and reopening only touches their tasks', async () => {
    const app = await startApp();
    const alice = await signedIn(app, 'Alice');
    const bob = await signedIn(app, 'Bob');
    const task = await alice.client.createTask({ repeat: 'weekly', dueDate: '2027-01-01' });
    await bob.client.createTask({ title: 'Bob’s task' });

    expect((await bob.client.patch(`/api/tasks/${task.id}`, { completed: true })).status).toBe(404);
    await alice.client.patch(`/api/tasks/${task.id}`, { completed: true });
    expect((await alice.client.get('/api/tasks')).body).toHaveLength(2);
    expect((await bob.client.get('/api/tasks')).body.map((t: any) => t.title)).toEqual(['Bob’s task']);

    await alice.client.patch(`/api/tasks/${task.id}`, { completed: false });
    expect((await alice.client.get('/api/tasks')).body).toHaveLength(1);
    expect((await bob.client.get('/api/tasks')).body).toHaveLength(1);
  });
});
