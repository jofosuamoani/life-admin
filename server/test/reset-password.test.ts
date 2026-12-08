/** The owner's `reset-password` command (for forgotten passwords). */
import { execFile } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { afterEach, describe, expect, it } from 'vitest';
import { runMigrations } from '../src/db/migrations';
import { hashPassword, verifyPassword } from '../src/lib/password';
import { SessionRepository } from '../src/modules/auth/session.repository';
import { UserRepository } from '../src/modules/auth/user.repository';

const SCRIPT = path.resolve(import.meta.dirname, '../src/scripts/reset-password.ts');
const dirs: string[] = [];
afterEach(() => dirs.splice(0).forEach((d) => fs.rmSync(d, { recursive: true, force: true })));

async function setup() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'la-reset-'));
  dirs.push(dir);
  const file = path.join(dir, 'test.db');
  const db = new DatabaseSync(file);
  db.exec('PRAGMA foreign_keys = ON;');
  runMigrations(db);
  const users = new UserRepository(db);
  const alice = users.create({ name: 'Alice', email: 'alice@example.com', passwordHash: await hashPassword('old-password') });
  const bob = users.create({ name: 'Bob', email: 'bob@example.com', passwordHash: await hashPassword('bobs-password') });
  const sessions = new SessionRepository(db);
  const later = new Date(Date.now() + 86_400_000);
  sessions.create('a1', alice.id, later, '');
  sessions.create('a2', alice.id, later, '');
  sessions.create('b1', bob.id, later, '');
  db.close();
  return { file };
}

/** Runs the command with typed input (piped, as if pasted). */
function run(file: string, args: string[], input: string) {
  return new Promise<{ code: number; out: string }>((resolve) => {
    const child = execFile(
      process.execPath,
      ['--import', 'tsx', '--disable-warning=ExperimentalWarning', SCRIPT, ...args],
      { env: { ...process.env, DATABASE_PATH: file } },
      (err, stdout, stderr) => resolve({ code: err ? Number(err.code ?? 1) : 0, out: stdout + stderr }),
    );
    child.stdin!.end(input);
  });
}

function read(file: string) {
  const db = new DatabaseSync(file);
  const hash = (email: string) =>
    (db.prepare('SELECT password_hash AS h FROM users WHERE email = ?').get(email) as { h: string }).h;
  const sessions = (db.prepare('SELECT id FROM sessions ORDER BY id').all() as { id: string }[]).map((r) => r.id);
  const result = { alice: hash('alice@example.com'), bob: hash('bob@example.com'), sessions };
  db.close();
  return result;
}

describe('reset-password', () => {
  it('sets the new password and logs that account out everywhere', async () => {
    const { file } = await setup();
    const { code, out } = await run(file, ['ALICE@example.com'], 'brand-new-pass\nbrand-new-pass\n');
    expect(code).toBe(0);
    expect(out).toContain('Signed out of 2 devices');
    expect(out).not.toContain('brand-new-pass');

    const after = read(file);
    expect(await verifyPassword('brand-new-pass', after.alice)).toBe(true);
    expect(await verifyPassword('old-password', after.alice)).toBe(false);
    expect(await verifyPassword('bobs-password', after.bob)).toBe(true);
    expect(after.sessions).toEqual(['b1']);
  });

  it('changes nothing when the two entries differ', async () => {
    const { file } = await setup();
    const { code, out } = await run(file, ['alice@example.com'], 'brand-new-pass\nbrand-new-typo\n');
    expect(code).toBe(1);
    expect(out).toContain("passwords don't match");
    const after = read(file);
    expect(await verifyPassword('old-password', after.alice)).toBe(true);
    expect(after.sessions).toEqual(['a1', 'a2', 'b1']);
  });

  it('refuses short passwords and unknown emails', async () => {
    const { file } = await setup();
    expect((await run(file, ['alice@example.com'], 'short\n')).code).toBe(1);
    const unknown = await run(file, ['nobody@example.com'], '');
    expect(unknown.code).toBe(1);
    expect(unknown.out).toContain('No account');
    expect(await verifyPassword('old-password', read(file).alice)).toBe(true);
  });
});
