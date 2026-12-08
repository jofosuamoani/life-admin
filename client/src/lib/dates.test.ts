import { describe, expect, it } from 'vitest';
import { addDaysISO, daysUntil, formatDue, formatLastActive, greetingFor, todayISO } from './dates';

describe('dates', () => {
  it('todayISO uses the local date', () => {
    expect(todayISO(new Date(2027, 0, 5, 23, 59))).toBe('2027-01-05');
  });

  it('addDaysISO crosses months, years and leap days', () => {
    expect(addDaysISO('2027-01-31', 1)).toBe('2027-02-01');
    expect(addDaysISO('2027-12-31', 1)).toBe('2028-01-01');
    expect(addDaysISO('2028-02-28', 1)).toBe('2028-02-29');
    expect(addDaysISO('2027-03-01', -1)).toBe('2027-02-28');
  });

  it('daysUntil', () => {
    expect(daysUntil('2027-03-10', '2027-03-10')).toBe(0);
    expect(daysUntil('2027-03-12', '2027-03-10')).toBe(2);
    expect(daysUntil('2027-03-01', '2027-03-10')).toBe(-9);
    // Across a daylight-saving change (a 23-hour day) it's still whole days.
    expect(daysUntil('2027-04-01', '2027-03-01')).toBe(31);
  });

  it.each([
    [null, 'No due date'],
    ['2027-03-10', 'Today'],
    ['2027-03-11', 'Tomorrow'],
    ['2027-03-09', '1 day overdue'],
    ['2027-03-05', '5 days overdue'],
    ['2027-03-14', 'In 4 days'],
  ])('formatDue(%s) → %s', (iso, label) => {
    expect(formatDue(iso, '2027-03-10')).toBe(label);
  });

  it('formatDue shows a date for anything a week or more away', () => {
    // Wording depends on the machine's locale ("Mar 25" / "25 Mar").
    const label = formatDue('2027-03-25', '2027-03-10');
    expect(label).toMatch(/Mar/);
    expect(label).toMatch(/25/);
    expect(label).not.toMatch(/2027/);
    expect(formatDue('2028-01-03', '2027-03-10')).toMatch(/2028/);
  });

  it('greetingFor', () => {
    expect(greetingFor(new Date(2027, 0, 1, 9))).toBe('Good morning');
    expect(greetingFor(new Date(2027, 0, 1, 12))).toBe('Good afternoon');
    expect(greetingFor(new Date(2027, 0, 1, 19))).toBe('Good evening');
  });

  it('formatLastActive', () => {
    const now = new Date('2027-03-10T12:00:00Z');
    // Activity is recorded at most every 5 minutes, so under 10 minutes counts as now.
    expect(formatLastActive('2027-03-10T11:51:00Z', now)).toBe('Active now');
    expect(formatLastActive('2027-03-10T11:45:00Z', now)).toBe('15 minutes ago');
    expect(formatLastActive('2027-03-10T11:00:00Z', now)).toBe('1 hour ago');
    expect(formatLastActive('2027-03-09T12:00:00Z', now)).toBe('Yesterday');
    expect(formatLastActive('2027-03-10T09:00:00Z', now)).toBe('3 hours ago');
    expect(formatLastActive('2027-03-08T12:00:00Z', now)).toBe('2 days ago');
  });
});
