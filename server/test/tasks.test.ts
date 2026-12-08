/** Creating, reading, updating, completing and deleting tasks. */
import { describe, expect, it } from 'vitest';
import { signedIn, startApp } from './helpers';

describe('tasks', () => {
  it('creates a task with defaults', async () => {
    const app = await startApp();
    const { client } = await signedIn(app);
    const res = await client.post('/api/tasks', { title: '  Renew car insurance  ', category: 'Car' });
    expect(res.status).toBe(201);
    expect(res.body).toMatchObject({
      title: 'Renew car insurance',
      category: 'Car',
      priority: 'Medium',
      dueDate: null,
      completed: false,
    });
  });

  it('rejects invalid tasks with field errors', async () => {
    const app = await startApp();
    const { client } = await signedIn(app);
    const res = await client.post('/api/tasks', { title: '', category: 'Bills', dueDate: '2027-02-30x' });
    expect(res.status).toBe(400);
    const paths = [...new Set(res.body.details.map((d: any) => d.path))].sort();
    expect(paths).toEqual(['category', 'dueDate', 'title']);
    expect((await client.get('/api/tasks')).body).toEqual([]);
  });

  it('updates only the fields sent', async () => {
    const app = await startApp();
    const { client } = await signedIn(app);
    const task = await client.createTask({ title: 'Book dentist', category: 'Health', priority: 'High', dueDate: '2027-01-05' });
    const res = await client.patch(`/api/tasks/${task.id}`, { dueDate: '2027-01-12' });
    expect(res.body).toMatchObject({ title: 'Book dentist', category: 'Health', priority: 'High', dueDate: '2027-01-12' });
    expect((await client.patch(`/api/tasks/${task.id}`, {})).status).toBe(400);
  });

  it('completes, reopens and deletes', async () => {
    const app = await startApp();
    const { client } = await signedIn(app);
    const task = await client.createTask();
    expect((await client.patch(`/api/tasks/${task.id}`, { completed: true })).body.completed).toBe(true);
    expect((await client.patch(`/api/tasks/${task.id}`, { completed: false })).body.completed).toBe(false);
    expect((await client.delete(`/api/tasks/${task.id}`)).status).toBe(204);
    expect((await client.get(`/api/tasks/${task.id}`)).status).toBe(404);
  });

  it('filters by status and category', async () => {
    const app = await startApp();
    const { client } = await signedIn(app);
    const done = await client.createTask({ title: 'Done', category: 'Money' });
    await client.patch(`/api/tasks/${done.id}`, { completed: true });
    await client.createTask({ title: 'Open money', category: 'Money' });
    await client.createTask({ title: 'Open home', category: 'Home' });

    const titles = async (q: string) => (await client.get(`/api/tasks${q}`)).body.map((t: any) => t.title).sort();
    expect(await titles('?status=open')).toEqual(['Open home', 'Open money']);
    expect(await titles('?status=completed')).toEqual(['Done']);
    expect(await titles('?category=Money')).toEqual(['Done', 'Open money']);
    expect((await client.get('/api/tasks?status=bogus')).status).toBe(400);
  });

  it('lists by due date (no date last), then priority', async () => {
    const app = await startApp();
    const { client } = await signedIn(app);
    await client.createTask({ title: 'No date' });
    await client.createTask({ title: 'Later', dueDate: '2027-06-01' });
    await client.createTask({ title: 'Soon low', dueDate: '2027-01-01', priority: 'Low' });
    await client.createTask({ title: 'Soon high', dueDate: '2027-01-01', priority: 'High' });
    const titles = (await client.get('/api/tasks')).body.map((t: any) => t.title);
    expect(titles).toEqual(['Soon high', 'Soon low', 'Later', 'No date']);
  });

  it('rejects bad task ids', async () => {
    const app = await startApp();
    const { client } = await signedIn(app);
    expect((await client.get('/api/tasks/abc')).status).toBe(400);
    expect((await client.get('/api/tasks/0')).status).toBe(400);
  });
});
