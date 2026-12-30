/** Pages the tour visits. Leaving them mid-tour ends it. */
export const TOUR_PAGES = ['/', '/tasks'] as const;
export type TourPage = (typeof TOUR_PAGES)[number];

/** One stop on the welcome tour. */
export interface TourStep {
  /** The page the step is on. The tour goes there when it reaches the step. */
  page: TourPage;
  /** The `data-tour` value of the element to highlight. None: a centred card. */
  target?: string;
  /** The target is in the sidebar, so on phones the menu drawer is opened for it. */
  inSidebar?: boolean;
  /** An example task drawn in the card (a new account has no real ones to point at). */
  example?: 'anatomy' | 'complete';
  title: string;
  body: string;
}

export const TOUR_STEPS: TourStep[] = [
  {
    page: '/',
    title: 'Welcome to Life Admin',
    body: 'A quick tour of how tasks work and where everything is. It takes about two minutes, and you can skip it at any time.',
  },
  {
    page: '/',
    target: 'new-task',
    title: 'Add a task',
    body: 'Add anything you need to take care of: a renewal, a bill, an appointment. Give it a category, a priority and a due date, so it shows up when it matters.',
  },
  {
    page: '/',
    target: 'nav-dashboard',
    inSidebar: true,
    title: 'Dashboard',
    body: 'Your overview, and where you are now: what’s overdue, what’s due today and what’s coming up in the next 7 days.',
  },
  {
    page: '/',
    target: 'nav-tasks',
    inSidebar: true,
    title: 'Tasks',
    body: 'Every task you add, in one list. Let’s take a look.',
  },
  {
    page: '/tasks',
    example: 'anatomy',
    title: 'Reading a task',
    body: 'Each task shows when it’s due (overdue ones are marked in red), whether it repeats, its category and its priority, plus the first line of any notes. Click the title or the pencil to edit it, or the bin to delete it.',
  },
  {
    page: '/tasks',
    example: 'complete',
    title: 'Tick it off',
    body: 'Done something? Tick the circle next to it. It moves to Completed, and you get a few seconds to undo. Ticking off a repeating task adds the next one for you, like next year’s renewal.',
  },
  {
    page: '/tasks',
    target: 'task-tabs',
    title: 'Open and completed',
    body: 'Switch between what’s still to do, what you’ve finished, and everything. Changed your mind about a finished task? Find it under Completed and untick it.',
  },
  {
    page: '/tasks',
    target: 'task-filters',
    title: 'Find tasks fast',
    body: 'Search titles and notes, show one category, and sort by due date, priority, date added or title. The arrow button flips the order.',
  },
  {
    page: '/tasks',
    target: 'nav-settings',
    inSidebar: true,
    title: 'Settings',
    body: 'Turn on notifications here to get a summary of what’s due every day, and install Life Admin as an app on your phone.',
  },
  {
    page: '/tasks',
    target: 'account',
    inSidebar: true,
    title: 'Your account',
    body: 'Change your name, email or password, see which devices you’re logged in on, and log out.',
  },
  {
    page: '/tasks',
    title: 'You’re all set',
    body: 'You can take this tour again any time from Settings.',
  },
];
