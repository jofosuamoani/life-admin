/** The validation rules shared by the browser and the server. */
import { describe, expect, it } from 'vitest';
import {
  createTaskSchema,
  formatWait,
  isValidTimeZone,
  loginSchema,
  pushSubscriptionSchema,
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
    });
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
