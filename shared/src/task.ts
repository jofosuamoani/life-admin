import { z } from 'zod';

/**
 * Task domain model shared by the client and server.
 * Keeping the source of truth here means the API contract and the UI
 * can never drift apart.
 */

export const TASK_CATEGORIES = [
  'Career',
  'Money',
  'Health',
  'Home',
  'Car',
  'Documents',
  'Personal',
] as const;

export const TASK_PRIORITIES = ['Low', 'Medium', 'High'] as const;

/** How often a task comes back. A repeating task needs a due date. */
export const TASK_REPEATS = ['none', 'weekly', 'monthly', 'quarterly', 'half-yearly', 'yearly'] as const;

export type TaskCategory = (typeof TASK_CATEGORIES)[number];
export type TaskPriority = (typeof TASK_PRIORITIES)[number];
export type TaskRepeat = (typeof TASK_REPEATS)[number];

export const REPEAT_LABELS: Record<TaskRepeat, string> = {
  none: 'Doesn’t repeat',
  weekly: 'Every week',
  monthly: 'Every month',
  quarterly: 'Every 3 months',
  'half-yearly': 'Every 6 months',
  yearly: 'Every year',
};

const REPEAT_MONTHS: Record<Exclude<TaskRepeat, 'none' | 'weekly'>, number> = {
  monthly: 1,
  quarterly: 3,
  'half-yearly': 6,
  yearly: 12,
};

/**
 * The due date of the next occurrence, counted from this one's due date (not
 * from when it was done), so a yearly renewal stays on its date even if it was
 * done late. Month steps keep the day where possible and otherwise use the
 * month's last day (Jan 31 → Feb 28).
 */
export function nextDueDate(dueDate: string, repeat: Exclude<TaskRepeat, 'none'>): string {
  const [y, m, d] = dueDate.split('-').map(Number);
  let date: Date;
  if (repeat === 'weekly') {
    date = new Date(Date.UTC(y, m - 1, d + 7));
  } else {
    const target = m - 1 + REPEAT_MONTHS[repeat];
    const lastDay = new Date(Date.UTC(y, target + 1, 0)).getUTCDate();
    date = new Date(Date.UTC(y, target, Math.min(d, lastDay)));
  }
  return date.toISOString().slice(0, 10);
}

export interface Task {
  id: number;
  title: string;
  category: TaskCategory;
  /** Calendar date in YYYY-MM-DD format, or null if no due date. */
  dueDate: string | null;
  priority: TaskPriority;
  completed: boolean;
  /** Free text; empty string when there are none. */
  notes: string;
  repeat: TaskRepeat;
  /**
   * For a repeat created when an earlier one was completed: that task's id.
   * Reopening the earlier task removes this one again (if it's still open).
   */
  repeatedFrom: number | null;
  /** ISO-8601 timestamps. */
  createdAt: string;
  updatedAt: string;
}

const isoDate = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, 'Due date must be in YYYY-MM-DD format')
  .refine((v) => !Number.isNaN(Date.parse(v)), 'Due date is not a valid date');

/** Field rules without defaults, so partial updates never fill in missing fields. */
const taskFields = {
  title: z.string().trim().min(1, 'Title is required').max(200),
  category: z.enum(TASK_CATEGORIES),
  dueDate: isoDate.nullable(),
  priority: z.enum(TASK_PRIORITIES),
  completed: z.boolean(),
  notes: z.string().trim().max(2000, 'Notes can be at most 2000 characters'),
  repeat: z.enum(TASK_REPEATS),
};

export const REPEAT_NEEDS_DUE_DATE = 'A repeating task needs a due date';

/** Checks rules that span fields, on a complete task (after a partial update is applied). */
export const taskRulesSchema = z
  .object({ repeat: z.enum(TASK_REPEATS), dueDate: z.string().nullable() })
  .refine((t) => t.repeat === 'none' || t.dueDate !== null, { path: ['dueDate'], message: REPEAT_NEEDS_DUE_DATE });

export const createTaskSchema = z
  .object({
    ...taskFields,
    dueDate: taskFields.dueDate.default(null),
    priority: taskFields.priority.default('Medium'),
    completed: taskFields.completed.default(false),
    notes: taskFields.notes.default(''),
    repeat: taskFields.repeat.default('none'),
  })
  .refine((t) => t.repeat === 'none' || t.dueDate !== null, { path: ['dueDate'], message: REPEAT_NEEDS_DUE_DATE });

export const updateTaskSchema = z
  .object(taskFields)
  .partial()
  .refine((v) => Object.keys(v).length > 0, 'At least one field must be provided');

export type CreateTaskInput = z.input<typeof createTaskSchema>;
export type UpdateTaskInput = z.input<typeof updateTaskSchema>;

export const taskQuerySchema = z.object({
  status: z.enum(['all', 'open', 'completed']).default('all'),
  category: z.enum(TASK_CATEGORIES).optional(),
});

export type TaskQuery = z.infer<typeof taskQuerySchema>;
