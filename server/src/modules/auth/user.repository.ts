import type { DatabaseSync } from 'node:sqlite';
import type { PublicUser } from '@life-admin/shared';

/** Internal user record. passwordHash must never leave the server. */
export interface UserRecord extends PublicUser {
  passwordHash: string;
}

interface UserRow {
  id: number;
  name: string;
  email: string;
  password_hash: string;
  created_at: string;
  tour_done_at: string | null;
}

function toRecord(row: UserRow): UserRecord {
  return {
    id: row.id,
    name: row.name,
    email: row.email,
    passwordHash: row.password_hash,
    createdAt: row.created_at,
    tourDone: row.tour_done_at !== null,
  };
}

export function toPublicUser({ id, name, email, createdAt, tourDone }: UserRecord | PublicUser): PublicUser {
  return { id, name, email, createdAt, tourDone };
}

export class UserRepository {
  constructor(private readonly db: DatabaseSync) {}

  findById(id: number): UserRecord | null {
    const row = this.db.prepare('SELECT * FROM users WHERE id = ?').get(id) as unknown as UserRow | undefined;
    return row ? toRecord(row) : null;
  }

  /** Case-insensitive (the column is COLLATE NOCASE). */
  findByEmail(email: string): UserRecord | null {
    const row = this.db.prepare('SELECT * FROM users WHERE email = ?').get(email) as unknown as
      | UserRow
      | undefined;
    return row ? toRecord(row) : null;
  }

  create(input: { name: string; email: string; passwordHash: string }): UserRecord {
    const now = new Date().toISOString();
    const result = this.db
      .prepare(
        `INSERT INTO users (name, email, password_hash, created_at, updated_at)
         VALUES (:name, :email, :passwordHash, :now, :now)`,
      )
      .run({ ...input, now });
    return this.findById(Number(result.lastInsertRowid))!;
  }

  setPasswordHash(id: number, passwordHash: string): void {
    this.db
      .prepare('UPDATE users SET password_hash = ?, updated_at = ? WHERE id = ?')
      .run(passwordHash, new Date().toISOString(), id);
  }

  /** Updates the given fields. Throws on a duplicate email (UNIQUE constraint). */
  updateProfile(id: number, changes: { name?: string; email?: string }): UserRecord {
    this.db
      .prepare(
        `UPDATE users SET name = COALESCE(:name, name), email = COALESCE(:email, email), updated_at = :now
         WHERE id = :id`,
      )
      .run({ id, name: changes.name ?? null, email: changes.email ?? null, now: new Date().toISOString() });
    return this.findById(id)!;
  }

  /** Records that the user finished or skipped the welcome tour (first time only). */
  markTourDone(id: number): void {
    this.db
      .prepare('UPDATE users SET tour_done_at = COALESCE(tour_done_at, ?) WHERE id = ?')
      .run(new Date().toISOString(), id);
  }

  /** Deletes the user. Their tasks and sessions go with them (ON DELETE CASCADE). */
  delete(id: number): void {
    this.db.prepare('DELETE FROM users WHERE id = ?').run(id);
  }
}
