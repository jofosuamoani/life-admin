import type { Task } from '@life-admin/shared';

/** What a push notification shows. Kept small: push payloads are limited to ~4 KB. */
export interface PushMessage {
  title: string;
  body: string;
  /** Page to open when the notification is tapped. */
  url: string;
  /** Notifications with the same tag replace each other instead of piling up. */
  tag: string;
}

/** The calendar date (YYYY-MM-DD) and minutes since midnight at `now` in `timeZone`. */
export function localDateTime(now: Date, timeZone: string): { date: string; minutes: number } {
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat('en-US', {
      timeZone,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      hourCycle: 'h23',
    })
      .formatToParts(now)
      .map((p) => [p.type, p.value]),
  );
  return {
    date: `${parts.year}-${parts.month}-${parts.day}`,
    minutes: Number(parts.hour) * 60 + Number(parts.minute),
  };
}

/** "08:30" → 510. */
export function timeToMinutes(time: string): number {
  const [h, m] = time.split(':').map(Number);
  return h * 60 + m;
}

/** Adds days to a YYYY-MM-DD date. */
export function addDays(date: string, days: number): string {
  const d = new Date(`${date}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

const MAX_TITLES = 3;
const MAX_TITLE_LENGTH = 60;

const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`;
const shorten = (s: string) => (s.length > MAX_TITLE_LENGTH ? `${s.slice(0, MAX_TITLE_LENGTH - 1)}…` : s);

function listTitles(tasks: Task[]): string {
  const names = tasks.slice(0, MAX_TITLES).map((t) => shorten(t.title));
  const more = tasks.length - names.length;
  return names.join(', ') + (more > 0 ? ` +${more} more` : '');
}

/**
 * The daily summary: tasks due today (the headline), plus counts of overdue
 * tasks and tasks due tomorrow. On a quiet day it says so, so the user knows
 * the summary is still working.
 */
export function buildDailySummary(tasks: Task[], today: string): PushMessage {
  const tomorrow = addDays(today, 1);
  const open = tasks.filter((t) => !t.completed && t.dueDate);
  const overdue = open.filter((t) => t.dueDate! < today);
  const dueToday = open.filter((t) => t.dueDate === today);
  const dueTomorrow = open.filter((t) => t.dueDate === tomorrow);

  let title: string;
  let listed: Task[];
  const extras: string[] = [];
  if (dueToday.length > 0) {
    title = `${plural(dueToday.length, 'task')} due today`;
    listed = dueToday;
    if (overdue.length) extras.push(`${overdue.length} overdue`);
    if (dueTomorrow.length) extras.push(`${dueTomorrow.length} due tomorrow`);
  } else if (overdue.length > 0) {
    title = plural(overdue.length, 'overdue task');
    listed = overdue;
    if (dueTomorrow.length) extras.push(`${dueTomorrow.length} due tomorrow`);
  } else if (dueTomorrow.length > 0) {
    title = `${plural(dueTomorrow.length, 'task')} due tomorrow`;
    listed = dueTomorrow;
  } else {
    return { title: 'Nothing due today', body: 'No overdue tasks, and nothing due tomorrow.', url: '/', tag: 'daily-summary' };
  }

  const body = [listTitles(listed), extras.join(' · ')].filter(Boolean).join('\n');
  return { title, body, url: '/', tag: 'daily-summary' };
}
