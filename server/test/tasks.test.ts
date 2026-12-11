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

describe('notes', () => {
  it('saves, trims and edits notes', async () => {
    const app = await startApp();
    const { client } = await signedIn(app);
    const task = await client.createTask({ notes: '  Bring the V5C form\nand photo ID  ' });
    expect(task.notes).toBe('Bring the V5C form\nand photo ID');
    const res = await client.patch(`/api/tasks/${task.id}`, { notes: '' });
    expect(res.body.notes).toBe('');
    expect((await client.patch(`/api/tasks/${task.id}`, { notes: 'x'.repeat(2001) })).status).toBe(400);
  });
});

describe('repeating tasks', () => {
  const yearly = { title: 'Renew TV licence', category: 'Home', priority: 'High', notes: 'Ref 42', repeat: 'yearly', dueDate: '2027-03-31' } as const;

  it('needs a due date, also when changed later', async () => {
    const app = await startApp();
    const { client } = await signedIn(app);
    const noDate = await client.post('/api/tasks', { ...yearly, dueDate: null });
    expect(noDate.status).toBe(400);
    expect(noDate.body.details).toEqual([{ path: 'dueDate', message: 'A repeating task needs a due date' }]);

    const task = await client.createTask(yearly);
    expect((await client.patch(`/api/tasks/${task.id}`, { dueDate: null })).status).toBe(400);
    const plain = await client.createTask({ dueDate: null });
    expect((await client.patch(`/api/tasks/${plain.id}`, { repeat: 'weekly' })).status).toBe(400);
    // Both changes at once is fine.
    expect((await client.patch(`/api/tasks/${task.id}`, { dueDate: null, repeat: 'none' })).status).toBe(200);
  });

  it('completing one adds the next, with the same details', async () => {
    const app = await startApp();
    const { client } = await signedIn(app);
    const task = await client.createTask(yearly);
    expect(task).toMatchObject({ repeat: 'yearly', repeatedFrom: null });

    const done = await client.patch(`/api/tasks/${task.id}`, { completed: true });
    // The completed one stays in the history as a one-off.
    expect(done.body).toMatchObject({ completed: true, repeat: 'none', dueDate: '2027-03-31' });

    const open = (await client.get('/api/tasks?status=open')).body;
    expect(open).toHaveLength(1);
    expect(open[0]).toMatchObject({
      ...yearly,
      dueDate: '2028-03-31',
      completed: false,
      repeatedFrom: task.id,
    });
  });

  it('reopening it (Undo) removes the next one and brings the repeat back', async () => {
    const app = await startApp();
    const { client } = await signedIn(app);
    const task = await client.createTask(yearly);
    await client.patch(`/api/tasks/${task.id}`, { completed: true });
    const reopened = await client.patch(`/api/tasks/${task.id}`, { completed: false });
    expect(reopened.body).toMatchObject({ completed: false, repeat: 'yearly', dueDate: '2027-03-31' });
    expect((await client.get('/api/tasks')).body).toHaveLength(1);

    // And completing it again adds exactly one next occurrence.
    await client.patch(`/api/tasks/${task.id}`, { completed: true });
    expect((await client.get('/api/tasks?status=open')).body).toHaveLength(1);
  });

  it('reopening an old one leaves a next occurrence that was already done alone', async () => {
    const app = await startApp();
    const { client } = await signedIn(app);
    const first = await client.createTask(yearly);
    await client.patch(`/api/tasks/${first.id}`, { completed: true });
    const second = (await client.get('/api/tasks?status=open')).body[0];
    await client.patch(`/api/tasks/${second.id}`, { completed: true });

    await client.patch(`/api/tasks/${first.id}`, { completed: false });
    const all = (await client.get('/api/tasks')).body;
    expect(all.map((t: any) => [t.dueDate, t.completed])).toEqual([
      ['2027-03-31', false],
      ['2029-03-31', false],
      ['2028-03-31', true],
    ]);
  });

  it('counts from the due date, not the day it was done', async () => {
    const app = await startApp();
    const { client } = await signedIn(app);
    const task = await client.createTask({ repeat: 'monthly', dueDate: '2020-01-31' });
    await client.patch(`/api/tasks/${task.id}`, { completed: true });
    expect((await client.get('/api/tasks?status=open')).body[0].dueDate).toBe('2020-02-29');
  });

  it('only one next occurrence even if "complete" is sent twice', async () => {
    const app = await startApp();
    const { client } = await signedIn(app);
    const task = await client.createTask(yearly);
    await Promise.all([
      client.patch(`/api/tasks/${task.id}`, { completed: true }),
      client.patch(`/api/tasks/${task.id}`, { completed: true }),
    ]);
    expect((await client.get('/api/tasks')).body).toHaveLength(2);
  });

  it('a task that doesn’t repeat just completes', async () => {
    const app = await startApp();
    const { client } = await signedIn(app);
    const task = await client.createTask({ dueDate: '2027-01-01' });
    await client.patch(`/api/tasks/${task.id}`, { completed: true });
    expect((await client.get('/api/tasks')).body).toHaveLength(1);
  });
});
