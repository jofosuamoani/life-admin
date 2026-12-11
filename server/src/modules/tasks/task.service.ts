import {
  createTaskSchema,
  nextDueDate,
  taskQuerySchema,
  taskRulesSchema,
  updateTaskSchema,
  type Task,
} from '@life-admin/shared';
import { NotFoundError } from '../../lib/errors';
import type { TaskRepository } from './task.repository';

/**
 * Business logic for tasks. Validates untrusted input and delegates
 * persistence to the repository. Future features (e.g. an AI assistant
 * creating tasks from emails) should call this service rather than the
 * repository so validation and rules stay in one place.
 *
 * Every method requires the acting user's id. It comes from the
 * authenticated session, never from the request body or URL.
 */
export class TaskService {
  constructor(private readonly repo: TaskRepository) {}

  list(userId: number, rawQuery: unknown): Task[] {
    return this.repo.list(userId, taskQuerySchema.parse(rawQuery ?? {}));
  }

  get(userId: number, id: number): Task {
    const task = this.repo.findById(userId, id);
    // Same 404 for "doesn't exist" and "belongs to someone else", so ids can't be probed.
    if (!task) throw new NotFoundError(`Task ${id} not found`);
    return task;
  }

  create(userId: number, rawInput: unknown): Task {
    return this.repo.create(userId, createTaskSchema.parse(rawInput));
  }

  /**
   * Repeating tasks: completing one creates the next occurrence (same details,
   * next due date) and hands the repeat over to it, so the completed one stays
   * in the history as a one-off. Reopening it undoes that: the next occurrence
   * is removed (if it's still open) and the repeat comes back.
   */
  update(userId: number, id: number, rawPatch: unknown): Task {
    // The schema only allows task fields, so id / user_id in the body are stripped.
    const patch = updateTaskSchema.parse(rawPatch);
    return this.repo.transaction(() => {
      const existing = this.repo.findById(userId, id);
      if (!existing) throw new NotFoundError(`Task ${id} not found`);
      const next = { ...existing, ...patch };
      taskRulesSchema.parse(next);

      if (!existing.completed && next.completed && next.repeat !== 'none' && next.dueDate) {
        this.repo.create(
          userId,
          {
            title: next.title,
            category: next.category,
            priority: next.priority,
            notes: next.notes,
            repeat: next.repeat,
            dueDate: nextDueDate(next.dueDate, next.repeat),
          },
          { repeatedFrom: id },
        );
        return this.repo.update(userId, id, { ...patch, repeat: 'none' })!;
      }

      if (existing.completed && !next.completed) {
        const repeat = this.repo.findOpenRepeatOf(userId, id);
        if (repeat) {
          this.repo.delete(userId, repeat.id);
          return this.repo.update(userId, id, { repeat: repeat.repeat, ...patch })!;
        }
      }

      return this.repo.update(userId, id, patch)!;
    });
  }

  delete(userId: number, id: number): void {
    if (!this.repo.delete(userId, id)) throw new NotFoundError(`Task ${id} not found`);
  }
}
