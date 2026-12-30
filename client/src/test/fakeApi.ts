/**
 * A small in-memory stand-in for the server, installed as `fetch`, so pages
 * can be tested end to end in the browser code (routing, auth state, forms)
 * without a real server.
 */
import { vi } from 'vitest';
import type { PublicUser, Task } from '@life-admin/shared';

export const USER: PublicUser = { id: 1, name: 'Alice Smith', email: 'alice@example.com', createdAt: '2026-01-01T00:00:00.000Z', tourDone: true };
export const PASSWORD = 'correct-horse-1';

export interface FakeApi {
  signedIn: boolean;
  /** The signed-in account (defaults to USER, who has already seen the tour). */
  user: PublicUser;
  tasks: Task[];
  calls: { method: string; path: string; body: any }[];
  /** Runs after a task is updated, to imitate what else the server does. */
  onPatch?: (task: Task, body: any) => void;
}

export function installFakeApi(initial: Partial<FakeApi> = {}): FakeApi {
  const api: FakeApi = { signedIn: false, user: USER, tasks: [], calls: [], ...initial };
  const json = (status: number, body?: unknown) =>
    new Response(body === undefined ? null : JSON.stringify(body), {
      status,
      headers: { 'Content-Type': 'application/json' },
    });

  vi.stubGlobal(
    'fetch',
    vi.fn(async (input: RequestInfo | URL, init: RequestInit = {}) => {
      const url = new URL(String(input), 'http://localhost');
      const path = url.pathname.replace(/^\/api/, '');
      const method = init.method ?? 'GET';
      const body = init.body ? JSON.parse(String(init.body)) : undefined;
      api.calls.push({ method, path, body });
      const route = `${method} ${path}`;

      if (route === 'POST /auth/login') {
        if (body.email === USER.email && body.password === PASSWORD) {
          api.signedIn = true;
          return json(200, api.user);
        }
        return json(401, { error: 'Invalid email or password' });
      }
      if (route === 'POST /auth/logout') {
        api.signedIn = false;
        return json(204);
      }
      if (!api.signedIn) return json(401, { error: 'Not logged in' });

      if (route === 'GET /auth/me') return json(200, api.user);
      if (route === 'POST /auth/tour') {
        api.user = { ...api.user, tourDone: true };
        return json(204);
      }
      if (route === 'GET /tasks') return json(200, api.tasks);
      if (route === 'POST /tasks') {
        const task: Task = {
          id: api.tasks.length + 1,
          completed: false,
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString(),
          priority: 'Medium',
          dueDate: null,
          notes: '',
          repeat: 'none',
          repeatedFrom: null,
          ...body,
        };
        api.tasks.push(task);
        return json(201, task);
      }
      const patch = route.match(/^PATCH \/tasks\/(\d+)$/);
      if (patch) {
        const task = api.tasks.find((t) => t.id === Number(patch[1]));
        if (!task) return json(404, { error: 'Task not found' });
        Object.assign(task, body);
        api.onPatch?.(task, body);
        return json(200, { ...task });
      }
      if (route === 'GET /notifications') {
        return json(200, {
          settings: { timezone: 'Europe/London', dailySummary: true, dailySummaryTime: '08:00' },
          push: { configured: true, publicKey: 'BKey', thisDevice: false, otherDevices: 0 },
        });
      }
      if (route === 'GET /auth/sessions') return json(200, []);
      return json(404, { error: `No fake for ${route}` });
    }),
  );
  return api;
}

let nextId = 100;
export function makeTask(overrides: Partial<Task> = {}): Task {
  return {
    id: nextId++,
    title: 'A task',
    category: 'Personal',
    priority: 'Medium',
    dueDate: null,
    completed: false,
    notes: '',
    repeat: 'none',
    repeatedFrom: null,
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
    ...overrides,
  };
}
