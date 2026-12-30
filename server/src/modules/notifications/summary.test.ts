import { describe, expect, it } from 'vitest';
import type { Task } from '@life-admin/shared';
import { addDays, buildDailySummary, localDateTime, timeToMinutes } from './summary';

let nextId = 1;
const task = (title: string, dueDate: string | null, completed = false): Task => ({
  id: nextId++,
  title,
  dueDate,
  completed,
  category: 'Personal',
  priority: 'Medium',
  notes: '',
  repeat: 'none',
  repeatedFrom: null,
  createdAt: '2027-01-01T00:00:00.000Z',
  updatedAt: '2027-01-01T00:00:00.000Z',
});

const TODAY = '2027-03-10';

describe('localDateTime', () => {
  it('gives the date and minutes in the time zone', () => {
    const now = new Date('2027-03-10T23:30:00Z');
    expect(localDateTime(now, 'Europe/London')).toEqual({ date: '2027-03-10', minutes: 23 * 60 + 30 });
    expect(localDateTime(now, 'Asia/Tokyo')).toEqual({ date: '2027-03-11', minutes: 8 * 60 + 30 });
    expect(localDateTime(now, 'America/Los_Angeles')).toEqual({ date: '2027-03-10', minutes: 15 * 60 + 30 });
  });

  it('follows daylight saving changes', () => {
    // New York: UTC−5 before 14 March 2027, UTC−4 after.
    expect(localDateTime(new Date('2027-03-13T13:00:00Z'), 'America/New_York').minutes).toBe(8 * 60);
    expect(localDateTime(new Date('2027-03-15T12:00:00Z'), 'America/New_York').minutes).toBe(8 * 60);
  });

  it('uses 0:00, not 24:00, at midnight', () => {
    expect(localDateTime(new Date('2027-03-10T00:00:00Z'), 'UTC')).toEqual({ date: '2027-03-10', minutes: 0 });
  });
});

describe('helpers', () => {
  it('timeToMinutes', () => {
    expect(timeToMinutes('00:00')).toBe(0);
    expect(timeToMinutes('08:30')).toBe(510);
    expect(timeToMinutes('23:59')).toBe(1439);
  });

  it('addDays crosses month and year ends', () => {
    expect(addDays('2027-02-28', 1)).toBe('2027-03-01');
    expect(addDays('2028-02-28', 1)).toBe('2028-02-29');
    expect(addDays('2027-12-31', 1)).toBe('2028-01-01');
  });
});

describe('buildDailySummary', () => {
  it('says so on a quiet day', () => {
    const quiet = { title: 'Nothing due today', body: 'No overdue tasks, and nothing due tomorrow.', url: '/' };
    expect(buildDailySummary([], TODAY)).toMatchObject(quiet);
    expect(buildDailySummary([task('Later', '2027-03-20'), task('No date', null)], TODAY)).toMatchObject(quiet);
    expect(buildDailySummary([task('Done', TODAY, true)], TODAY)).toMatchObject(quiet);
  });

  it('leads with what’s due today', () => {
    const msg = buildDailySummary(
      [task('Pay rent', TODAY), task('Call bank', TODAY), task('Late', '2027-03-01'), task('Tmrw', '2027-03-11')],
      TODAY,
    )!;
    expect(msg.title).toBe('2 tasks due today');
    expect(msg.body).toContain('Pay rent, Call bank');
    expect(msg.body).toContain('1 overdue · 1 due tomorrow');
    expect(msg).toMatchObject({ url: '/', tag: 'daily-summary' });
  });

  it('falls back to overdue, then tomorrow', () => {
    expect(buildDailySummary([task('Late', '2027-03-01')], TODAY)!.title).toBe('1 overdue task');
    expect(buildDailySummary([task('Tmrw', '2027-03-11')], TODAY)!.title).toBe('1 task due tomorrow');
  });

  it('lists at most 3 titles and shortens long ones', () => {
    const long = 'x'.repeat(100);
    const msg = buildDailySummary(['A', 'B', long, 'D', 'E'].map((t) => task(t, TODAY)), TODAY)!;
    expect(msg.body).toContain('+2 more');
    expect(msg.body).not.toContain('D');
    expect(msg.body).toContain('x'.repeat(59) + '…');
    expect(msg.body).not.toContain('x'.repeat(61));
  });
});
