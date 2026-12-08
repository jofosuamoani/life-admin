/** Sign-up, log-in, sessions and the protections around them. */
import { afterEach, describe, expect, it } from 'vitest';
import { config } from '../src/config';
import { hashToken } from '../src/modules/auth/auth.service';
import { PASSWORD, signedIn, startApp } from './helpers';

// Sign-up mode normally comes from the environment at startup; tests switch it directly.
const setSignup = (signup: typeof config.signup) => Object.assign(config, { signup });
const originalSignup = config.signup;
afterEach(() => {
  setSignup(originalSignup);
});

describe('sign up', () => {
  it('creates an account and logs it in', async () => {
    const app = await startApp();
    const client = app.client();
    const user = await client.signup('Alice', 'Alice@Example.com');
    expect(user).toMatchObject({ name: 'Alice', email: 'alice@example.com' });
    expect(user).not.toHaveProperty('passwordHash');
    expect((await client.get('/api/auth/me')).body).toMatchObject({ id: user.id });
  });

  it('stores only a scrypt hash of the password', async () => {
    const app = await startApp();
    await app.client().signup('Alice', 'alice@example.com');
    const row = app.db.prepare('SELECT password_hash FROM users').get() as { password_hash: string };
    expect(row.password_hash).toMatch(/^scrypt\$/);
    expect(row.password_hash).not.toContain(PASSWORD);
  });

  it('rejects a duplicate email (in any letter case)', async () => {
    const app = await startApp();
    await app.client().signup('Alice', 'alice@example.com');
    const res = await app.client().post('/api/auth/signup', { name: 'A2', email: 'ALICE@example.com', password: PASSWORD });
    expect(res.status).toBe(409);
  });

  it('explains which fields are wrong', async () => {
    const app = await startApp();
    const res = await app.client().post('/api/auth/signup', { name: '', email: 'not-an-email', password: 'short' });
    expect(res.status).toBe(400);
    const paths = res.body.details.map((d: any) => d.path).sort();
    expect(paths).toEqual(['email', 'name', 'password']);
  });

  it('invite-only: only listed emails can sign up', async () => {
    setSignup({ mode: 'allowlist', allowedEmails: new Set(['invited@example.com']) });
    const app = await startApp();
    const stranger = await app.client().post('/api/auth/signup', { name: 'S', email: 'stranger@example.com', password: PASSWORD });
    expect(stranger.status).toBe(403);
    const invited = await app.client().post('/api/auth/signup', { name: 'I', email: 'Invited@example.com', password: PASSWORD });
    expect(invited.status).toBe(201);
  });

  it('closed: nobody can sign up', async () => {
    setSignup({ mode: 'closed', allowedEmails: new Set() });
    const app = await startApp();
    const res = await app.client().post('/api/auth/signup', { name: 'S', email: 's@example.com', password: PASSWORD });
    expect(res.status).toBe(403);
  });

  it('is rate-limited per IP (10 an hour)', async () => {
    const app = await startApp();
    const client = app.client();
    for (let i = 0; i < 10; i++) {
      // Invalid bodies still count, and are fast (no password hashing).
      await client.post('/api/auth/signup', { name: '', email: 'x', password: '' });
    }
    const res = await client.post('/api/auth/signup', { name: 'A', email: 'a@example.com', password: PASSWORD });
    expect(res.status).toBe(429);
    expect(Number(res.headers.get('retry-after'))).toBeGreaterThan(0);
  });
});

describe('log in and out', () => {
  it('logs in with the right password', async () => {
    const app = await startApp();
    const { email } = await signedIn(app);
    const client = app.client();
    const res = await client.login(email.toUpperCase());
    expect(res.status).toBe(200);
    expect((await client.get('/api/auth/me')).status).toBe(200);
  });

  it('gives the same answer for a wrong password and an unknown email', async () => {
    const app = await startApp();
    const { email } = await signedIn(app);
    const wrongPassword = await app.client().login(email, 'wrong-password');
    const unknownEmail = await app.client().login('nobody@example.com', 'wrong-password');
    expect(wrongPassword.status).toBe(401);
    expect(unknownEmail.status).toBe(401);
    expect(wrongPassword.body).toEqual(unknownEmail.body);
  });

  it('sets an HttpOnly, SameSite=Lax session cookie and keeps only its hash', async () => {
    const app = await startApp();
    const client = app.client();
    const res = await client.post('/api/auth/signup', { name: 'A', email: 'a@example.com', password: PASSWORD });
    const header = res.headers.getSetCookie()[0];
    expect(header).toMatch(/^la_session=/);
    expect(header).toMatch(/HttpOnly/i);
    expect(header).toMatch(/SameSite=Lax/i);

    const token = client.cookie!.split('=')[1];
    const ids = (app.db.prepare('SELECT id FROM sessions').all() as { id: string }[]).map((r) => r.id);
    expect(ids).toEqual([hashToken(token)]);
  });

  it('logging out ends the session on the server', async () => {
    const app = await startApp();
    const { client } = await signedIn(app);
    const stolenCookie = client.cookie;
    expect((await client.post('/api/auth/logout')).status).toBe(204);
    expect(client.cookie).toBeNull();

    const copy = app.client();
    copy.cookie = stolenCookie;
    expect((await copy.get('/api/auth/me')).status).toBe(401);
  });

  it('blocks password guessing: 5 wrong passwords per email and IP', async () => {
    const app = await startApp();
    const { email } = await signedIn(app);
    const attacker = app.client();
    for (let i = 0; i < 5; i++) expect((await attacker.login(email, `guess-${i}`)).status).toBe(401);
    const blocked = await attacker.login(email, PASSWORD); // even the right one
    expect(blocked.status).toBe(429);
    expect(blocked.body.details).toMatchObject({ retryAfterSeconds: expect.any(Number) });
  });

  it('successful logins don’t count towards the limit', async () => {
    const app = await startApp();
    const { email } = await signedIn(app);
    for (let i = 0; i < 6; i++) expect((await app.client().login(email)).status).toBe(200);
  });
});

describe('request checks', () => {
  it('refuses changes from another site (CSRF)', async () => {
    const app = await startApp();
    const { client } = await signedIn(app);
    const res = await client.request('POST', '/api/tasks', { title: 'x', category: 'Personal', priority: 'Low', dueDate: null }, {
      Origin: 'https://evil.example',
    });
    expect(res.status).toBe(403);
  });

  it('sends security headers', async () => {
    const app = await startApp();
    const res = await app.client().get('/api/health');
    expect(res.headers.get('x-content-type-options')).toBe('nosniff');
    expect(res.headers.get('content-security-policy')).toContain("default-src 'self'");
    expect(res.headers.get('x-powered-by')).toBeNull();
  });
});
