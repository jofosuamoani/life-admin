/**
 * Sets a new password for an account, for when someone has forgotten theirs
 * (there's no emailed reset link yet). Also signs the account out everywhere,
 * which turns off its notifications until it logs back in.
 *
 * The password is typed at a hidden prompt, so it never appears in shell
 * history, process lists or logs.
 *
 *   Local:      npm run reset-password -w server -- you@example.com
 *   Production: fly ssh console
 *               node server/dist/scripts/reset-password.js you@example.com
 */
import { DatabaseSync } from 'node:sqlite';
import fs from 'node:fs';
import { PASSWORD_MAX_LENGTH, PASSWORD_MIN_LENGTH } from '@life-admin/shared';
import { hashPassword } from '../lib/password';
import { UserRepository } from '../modules/auth/user.repository';
import { SessionRepository } from '../modules/auth/session.repository';

const databasePath = process.env.DATABASE_PATH ?? new URL('../../data/life-admin.db', import.meta.url).pathname;

// `fly ssh console` logs in as root. Switch to the app's user so any file
// SQLite creates stays writable by the server.
if (process.getuid?.() === 0) {
  try {
    process.setgid!('node');
    process.setuid!('node');
  } catch {
    // No `node` user (not the app's container): carry on as root.
  }
}

/** Input read but not used yet: piped input can deliver several lines at once. */
let pending = '';

/** Reads one line; hides what's typed when attached to a terminal. */
function prompt(question: string, hidden = false): Promise<string> {
  const stdin = process.stdin;
  process.stdout.write(question);
  if (!hidden || !stdin.isTTY) {
    return new Promise((resolve) => {
      const take = (): boolean => {
        const newline = pending.indexOf('\n');
        if (newline === -1) return false;
        const line = pending.slice(0, newline).replace(/\r$/, '');
        pending = pending.slice(newline + 1);
        stdin.off('data', onData);
        stdin.off('end', onEnd);
        stdin.pause();
        resolve(line);
        return true;
      };
      const onData = (chunk: Buffer) => {
        pending += chunk.toString('utf8');
        take();
      };
      const onEnd = () => {
        pending += '\n'; // last line without a newline, or no input at all
        take();
      };
      if (take()) return;
      if (stdin.readableEnded) return onEnd();
      stdin.on('data', onData);
      stdin.on('end', onEnd);
      stdin.resume();
    });
  }
  return new Promise((resolve) => {
    let value = '';
    stdin.setRawMode(true);
    stdin.resume();
    const onData = (chunk: Buffer) => {
      for (const ch of chunk.toString('utf8')) {
        if (ch === '\r' || ch === '\n') {
          stdin.setRawMode(false);
          stdin.off('data', onData);
          stdin.pause();
          process.stdout.write('\n');
          resolve(value);
          return;
        }
        if (ch === '\u0003') {
          stdin.setRawMode(false);
          process.stdout.write('\nCancelled.\n');
          process.exit(130);
        }
        if (ch === '\u007f' || ch === '\b') value = value.slice(0, -1);
        else value += ch;
      }
    };
    stdin.on('data', onData);
  });
}

function fail(message: string): never {
  console.error(message);
  process.exit(1);
}

if (!fs.existsSync(databasePath)) fail(`No database at ${databasePath}`);

const email = (process.argv[2] ?? (await prompt('Email: '))).trim().toLowerCase();
if (!email) fail('No email given.');

const db = new DatabaseSync(databasePath);
db.exec('PRAGMA busy_timeout = 5000;'); // the running server may be writing
db.exec('PRAGMA foreign_keys = ON;'); // so deleting sessions also removes their push subscriptions

const users = new UserRepository(db);
const user = users.findByEmail(email);
if (!user) fail(`No account with the email ${email}`);

console.log(`Setting a new password for ${user.name} <${user.email}>.`);
const password = await prompt(`New password (${PASSWORD_MIN_LENGTH}+ characters): `, true);
if (password.length < PASSWORD_MIN_LENGTH) fail(`Password must be at least ${PASSWORD_MIN_LENGTH} characters.`);
if (password.length > PASSWORD_MAX_LENGTH) fail(`Password must be at most ${PASSWORD_MAX_LENGTH} characters.`);
if ((await prompt('Type it again: ', true)) !== password) fail("The passwords don't match. Nothing was changed.");

users.setPasswordHash(user.id, await hashPassword(password));
const signedOut = new SessionRepository(db).deleteAllForUser(user.id);
db.close();

console.log(
  `Done. ${user.email} can log in with the new password.` +
    (signedOut ? ` Signed out of ${signedOut} device${signedOut === 1 ? '' : 's'}.` : ''),
);
