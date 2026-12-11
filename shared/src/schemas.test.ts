/** The validation rules shared by the browser and the server. */
import { describe, expect, it } from 'vitest';
import {
  createTaskSchema,
  formatWait,
  isValidTimeZone,
  loginSchema,
  nextDueDate,
  pushSubscriptionSchema,
  REPEAT_NEEDS_DUE_DATE,
  signupSchema,
  TIME_OF_DAY_PATTERN,
  updateTaskSchema,
} from './index';

describe('accounts', () => {
  it('normalises emails', () => {
    const parsed = signupSchema.parse({ name: ' Ann ', email: '  Ann@Example.COM ', password: '12345678' });
    expect(parsed).toEqual({ name: 'Ann', email: 'ann@example.com', password: '12345678' });
  });

  it('passwords: at least 8 characters for new ones, anything for logging in', () => {
    expect(signupSchema.safeParse({ name: 'A', email: 'a@b.co', password: '1234567' }).success).toBe(false);
    expect(signupSchema.safeParse({ name: 'A', email: 'a@b.co', password: 'x'.repeat(129) }).success).toBe(false);
    expect(loginSchema.safeParse({ email: 'a@b.co', password: 'short' }).success).toBe(true);
    expect(loginSchema.safeParse({ email: 'a@b.co', password: '' }).success).toBe(false);
  });
});

describe('tasks', () => {
  it('fills defaults when creating', () => {
    expect(createTaskSchema.parse({ title: 'x', category: 'Home' })).toEqual({
      title: 'x',
      category: 'Home',
      priority: 'Medium',
      dueDate: null,
      completed: false,
      notes: '',
      repeat: 'none',
    });
  });

  it('a repeating task needs a due date', () => {
    const res = createTaskSchema.safeParse({ title: 'x', category: 'Home', repeat: 'yearly' });
    expect(res.success).toBe(false);
    expect(res.error?.issues[0]).toMatchObject({ path: ['dueDate'], message: REPEAT_NEEDS_DUE_DATE });
    expect(createTaskSchema.safeParse({ title: 'x', category: 'Home', repeat: 'yearly', dueDate: '2027-01-01' }).success).toBe(true);
    expect(createTaskSchema.safeParse({ title: 'x', category: 'Home', repeat: 'daily', dueDate: '2027-01-01' }).success).toBe(false);
  });

  it('notes are trimmed and at most 2000 characters', () => {
    expect(createTaskSchema.parse({ title: 'x', category: 'Home', notes: '  ref 123 \n' }).notes).toBe('ref 123');
    expect(createTaskSchema.safeParse({ title: 'x', category: 'Home', notes: 'n'.repeat(2001) }).success).toBe(false);
  });

  it.each([
    ['2027-03-10', 'weekly', '2027-03-17'],
    ['2027-12-29', 'weekly', '2028-01-05'],
    ['2027-01-15', 'monthly', '2027-02-15'],
    ['2027-01-31', 'monthly', '2027-02-28'],
    ['2028-01-31', 'monthly', '2028-02-29'],
    ['2027-11-30', 'quarterly', '2028-02-29'],
    ['2027-08-31', 'half-yearly', '2028-02-29'],
    ['2027-12-15', 'monthly', '2028-01-15'],
    ['2028-02-29', 'yearly', '2029-02-28'],
    ['2027-06-01', 'yearly', '2028-06-01'],
  ] as const)('nextDueDate(%s, %s) → %s', (from, repeat, expected) => {
    expect(nextDueDate(from, repeat)).toBe(expected);
  });

  it('rejects impossible dates and unknown categories', () => {
    expect(createTaskSchema.safeParse({ title: 'x', category: 'Home', dueDate: '2027-13-01' }).success).toBe(false);
    expect(createTaskSchema.safeParse({ title: 'x', category: 'Home', dueDate: '01/02/2027' }).success).toBe(false);
    expect(createTaskSchema.safeParse({ title: 'x', category: 'Bills' }).success).toBe(false);
    expect(createTaskSchema.safeParse({ title: '   ', category: 'Home' }).success).toBe(false);
  });

  it('updates must change something, and never add defaults', () => {
    expect(updateTaskSchema.safeParse({}).success).toBe(false);
    expect(updateTaskSchema.parse({ title: 'y' })).toEqual({ title: 'y' });
  });
});

describe('notifications', () => {
  it('time of day is HH:MM, 24-hour', () => {
    for (const ok of ['00:00', '08:30', '23:59']) expect(TIME_OF_DAY_PATTERN.test(ok), ok).toBe(true);
    for (const bad of ['24:00', '8:30', '08:60', '08:30:00', '']) expect(TIME_OF_DAY_PATTERN.test(bad), bad).toBe(false);
  });

  it('time zones must be real IANA names', () => {
    expect(isValidTimeZone('Europe/London')).toBe(true);
    expect(isValidTimeZone('America/Argentina/Buenos_Aires')).toBe(true);
    expect(isValidTimeZone('Mars/Olympus')).toBe(false);
    expect(isValidTimeZone('')).toBe(false);
  });

  it('push subscriptions need https and well-formed keys', () => {
    const keys = { p256dh: 'B'.repeat(87), auth: 'a'.repeat(22) };
    expect(pushSubscriptionSchema.safeParse({ endpoint: 'https://fcm.googleapis.com/x', keys }).success).toBe(true);
    expect(pushSubscriptionSchema.safeParse({ endpoint: 'http://fcm.googleapis.com/x', keys }).success).toBe(false);
    expect(pushSubscriptionSchema.safeParse({ endpoint: 'https://fcm.googleapis.com/x', keys: { ...keys, auth: 'short' } }).success).toBe(false);
    expect(pushSubscriptionSchema.safeParse({ endpoint: 'https://fcm.googleapis.com/x', keys: { ...keys, p256dh: '<script>'.repeat(11) } }).success).toBe(false);
  });
});

describe('formatWait', () => {
  it('reads naturally', () => {
    expect(formatWait(1)).toMatch(/1 second/);
    expect(formatWait(90)).toMatch(/2 minutes/);
  });
});
