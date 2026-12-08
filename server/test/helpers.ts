/**
 * Test helpers: a real app (real routes, middleware and SQLite) on a random
 * port with a fresh in-memory database, plus a small HTTP client that keeps
 * its session cookie like a browser does.
 */
import { randomBytes } from 'node:crypto';
import type { AddressInfo } from 'node:net';
import type { Server } from 'node:http';
import { DatabaseSync } from 'node:sqlite';
import { afterEach } from 'vitest';
import type { CreateTaskInput, PublicUser, Task } from '@life-admin/shared';
import { createApp } from '../src/app';
import { config } from '../src/config';
import { runMigrations } from '../src/db/migrations';
import type { PushSender, SendOptions, SendResult } from '../src/modules/notifications/push';
import type { PushMessage } from '../src/modules/notifications/summary';
import type { StoredSubscription } from '../src/modules/notifications/notification.repository';

export const ORIGIN = config.clientOrigin;
export const PASSWORD = 'correct-horse-1';

/** Records what would have been pushed. Set `results[endpoint]` to simulate a push service's answer. */
export class FakePush implements PushSender {
  readonly publicKey = 'BTestPublicKey_' + 'A'.repeat(72);
  sent: { endpoint: string; message: PushMessage; options: SendOptions }[] = [];
  results: Record<string, SendResult> = {};
  async send(sub: StoredSubscription, message: PushMessage, options: SendOptions): Promise<SendResult> {
    const result = this.results[sub.endpoint] ?? 'sent';
    if (result === 'sent') this.sent.push({ endpoint: sub.endpoint, message, options });
    return result;
  }
}

export interface Response<T = any> {
  status: number;
  body: T;
  headers: Headers;
}

/** One browser: remembers the session cookie between requests. */
export class Client {
  cookie: string | null = null;
  constructor(private readonly base: string) {}

  async request<T = any>(method: string, path: string, body?: unknown, headers: Record<string, string> = {}): Promise<Response<T>> {
    const res = await fetch(this.base + path, {
      method,
      headers: {
        Origin: ORIGIN,
        ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}),
        ...(this.cookie ? { Cookie: this.cookie } : {}),
        ...headers,
      },
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });
    for (const header of res.headers.getSetCookie()) {
      const [pair] = header.split(';');
      const value = pair.slice(pair.indexOf('=') + 1);
      this.cookie = value && !/Max-Age=0|Expires=Thu, 01 Jan 1970/i.test(header) ? pair : null;
    }
    const text = await res.text();
    return { status: res.status, body: text ? JSON.parse(text) : undefined, headers: res.headers };
  }

  get = <T = any>(path: string) => this.request<T>('GET', path);
  post = <T = any>(path: string, body?: unknown) => this.request<T>('POST', path, body ?? {});
  patch = <T = any>(path: string, body: unknown) => this.request<T>('PATCH', path, body);
  put = <T = any>(path: string, body: unknown) => this.request<T>('PUT', path, body);
  delete = <T = any>(path: string, body?: unknown) => this.request<T>('DELETE', path, body);

  async signup(name: string, email: string, password = PASSWORD): Promise<PublicUser> {
    const res = await this.post<PublicUser>('/api/auth/signup', { name, email, password });
    if (res.status !== 201) throw new Error(`signup failed: ${res.status} ${JSON.stringify(res.body)}`);
    return res.body;
  }

  /** The body is the user on success, or `{ error, details }` on failure. */
  async login(email: string, password = PASSWORD): Promise<Response> {
    return this.post('/api/auth/login', { email, password });
  }

  async createTask(input: Partial<CreateTaskInput> = {}): Promise<Task> {
    const res = await this.post<Task>('/api/tasks', {
      title: 'Renew passport',
      category: 'Documents',
      priority: 'Medium',
      dueDate: null,
      ...input,
    });
    if (res.status !== 201) throw new Error(`create task failed: ${res.status} ${JSON.stringify(res.body)}`);
    return res.body;
  }
}

export type TestApp = Awaited<ReturnType<typeof startApp>>;

const running: Server[] = [];
afterEach(async () => {
  await Promise.all(running.splice(0).map((s) => new Promise((r) => s.close(r))));
});

/** Starts a fresh app; it's stopped automatically after the test. */
export async function startApp() {
  const db = new DatabaseSync(':memory:');
  db.exec('PRAGMA foreign_keys = ON;');
  runMigrations(db);
  const push = new FakePush();
  const { app, modules } = createApp(db, { push });
  const server = await new Promise<Server>((resolve) => {
    const s = app.listen(0, '127.0.0.1', () => resolve(s));
  });
  running.push(server);
  const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  return { base, db, modules, push, client: () => new Client(base) };
}

/** A signed-in client with a fresh account. */
export async function signedIn(app: TestApp, name = 'Alice') {
  const client = app.client();
  const email = `${name.toLowerCase()}-${randomBytes(4).toString('hex')}@example.com`;
  const user = await client.signup(name, email);
  return { client, user, email };
}

/** A push subscription body like a browser sends (on Chrome's push service). */
export function subscription(id = randomBytes(8).toString('hex')) {
  return {
    endpoint: `https://fcm.googleapis.com/fcm/send/${id}`,
    keys: {
      p256dh: Buffer.from(randomBytes(65)).toString('base64url'),
      auth: Buffer.from(randomBytes(16)).toString('base64url'),
    },
  };
}
