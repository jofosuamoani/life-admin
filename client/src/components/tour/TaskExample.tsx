import { nextDueDate } from '@life-admin/shared';
import { useToday } from '../../lib/clock';
import { formatShortDate } from '../../lib/dates';
import { CategoryBadge, PriorityBadge, RepeatBadge } from '../tasks/TaskBadges';
import { CalendarIcon, CheckIcon, ClockIcon, PencilIcon, TrashIcon } from '../ui/Icons';

/**
 * A made-up task drawn like a real row, for the tour (a new account has no
 * real ones to point at). Only a picture: nothing in it can be clicked, and
 * screen readers skip it, since the step's text says the same.
 *
 * "complete" shows it ticked off, with the next year's copy that ticking a
 * repeating task adds.
 */
export default function TaskExample({ variant }: { variant: 'anatomy' | 'complete' }) {
  const today = useToday();
  const done = variant === 'complete';
  const meta = (
    <>
      <RepeatBadge repeat="yearly" />
      <CategoryBadge category="Car" />
      <PriorityBadge priority="High" />
    </>
  );

  return (
    <ul className="task-list tour-example" aria-hidden="true">
      <li className={`task-item ${done ? 'due-done completed' : 'due-today'}`}>
        <span className={`checkbox${done ? ' tour-highlight' : ''}`} aria-checked={done}>
          <CheckIcon width={13} height={13} strokeWidth={3} />
        </span>
        <div className="task-body">
          <span className="task-title">Renew car insurance</span>
          <p className="task-notes">Policy 4821-77. Compare quotes first.</p>
          <div className="task-meta">
            <span className={`due ${done ? 'due-done' : 'due-today'}`}>
              {done ? <CalendarIcon width={13} height={13} /> : <ClockIcon width={13} height={13} />}
              {done ? `Due ${formatShortDate(today, today)}` : 'Due today'}
            </span>
            {meta}
          </div>
        </div>
        {!done && (
          <div className="task-actions">
            <span className="icon-button">
              <PencilIcon width={16} height={16} />
            </span>
            <span className="icon-button danger">
              <TrashIcon width={16} height={16} />
            </span>
          </div>
        )}
      </li>
      {done && (
        <li className="task-item due-later tour-new">
          <span className="checkbox" aria-checked={false}>
            <CheckIcon width={13} height={13} strokeWidth={3} />
          </span>
          <div className="task-body">
            <span className="task-title">Renew car insurance</span>
            <p className="task-notes">Policy 4821-77. Compare quotes first.</p>
            <div className="task-meta">
              <span className="due due-later">
                <CalendarIcon width={13} height={13} />
                Due {formatShortDate(nextDueDate(today, 'yearly'), today)}
              </span>
              {meta}
              <span className="tour-new-label">Added for next year</span>
            </div>
          </div>
        </li>
      )}
    </ul>
  );
}
