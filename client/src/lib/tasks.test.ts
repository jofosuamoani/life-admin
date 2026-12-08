import { describe, expect, it } from 'vitest';
import { makeTask } from '../test/fakeApi';
import { dueStatus, sortTasks } from './tasks';

const t = makeTask;
const titles = (tasks: { title: string }[]) => tasks.map((x) => x.title);

describe('sortTasks', () => {
  const tasks = [
    t({ title: 'no date low', priority: 'Low', createdAt: '2026-01-03T00:00:00Z' }),
    t({ title: 'June high', dueDate: '2027-06-01', priority: 'High', createdAt: '2026-01-01T00:00:00Z' }),
    t({ title: 'Jan low', dueDate: '2027-01-01', priority: 'Low', createdAt: '2026-01-04T00:00:00Z' }),
    t({ title: 'Jan high', dueDate: '2027-01-01', priority: 'High', createdAt: '2026-01-02T00:00:00Z' }),
    t({ title: 'done first', dueDate: '2026-12-01', completed: true, createdAt: '2026-01-05T00:00:00Z' }),
  ];

  it('due date: soonest first, ties by priority, no date last, done at the end', () => {
    expect(titles(sortTasks(tasks))).toEqual(['Jan high', 'Jan low', 'June high', 'no date low', 'done first']);
  });

  it('due date reversed: latest first, but no date still last', () => {
    expect(titles(sortTasks(tasks, 'due', true))).toEqual(['June high', 'Jan high', 'Jan low', 'no date low', 'done first']);
  });

  it('priority: high first, ties by due date', () => {
    expect(titles(sortTasks(tasks, 'priority'))).toEqual(['Jan high', 'June high', 'Jan low', 'no date low', 'done first']);
    expect(titles(sortTasks(tasks, 'priority', true))).toEqual(['Jan low', 'no date low', 'Jan high', 'June high', 'done first']);
  });

  it('date added: newest first', () => {
    expect(titles(sortTasks(tasks, 'added'))).toEqual(['Jan low', 'no date low', 'Jan high', 'June high', 'done first']);
  });

  it('title: A–Z ignoring case, numbers in order', () => {
    const named = [t({ title: 'item 10' }), t({ title: 'Item 2' }), t({ title: 'apple' })];
    expect(titles(sortTasks(named, 'title'))).toEqual(['apple', 'Item 2', 'item 10']);
    expect(titles(sortTasks(named, 'title', true))).toEqual(['item 10', 'Item 2', 'apple']);
  });

  it('doesn’t change the list it was given', () => {
    const copy = [...tasks];
    sortTasks(tasks, 'title');
    expect(tasks).toEqual(copy);
  });
});

describe('dueStatus', () => {
  const today = '2027-03-10';
  it.each([
    ['2027-03-09', 'overdue'],
    ['2027-03-10', 'today'],
    ['2027-03-11', 'soon'],
    ['2027-03-17', 'soon'],
    ['2027-03-18', 'later'],
    [null, 'none'],
  ])('%s → %s', (dueDate, status) => {
    expect(dueStatus(t({ dueDate }), today)).toBe(status);
  });

  it('completed tasks are done, even if overdue', () => {
    expect(dueStatus(t({ dueDate: '2020-01-01', completed: true }), today)).toBe('done');
  });
});
