/** One stop on the welcome tour. */
export interface TourStep {
  /** The `data-tour` value of the element to highlight. None: a centred card. */
  target?: string;
  /** The target is in the sidebar, so on phones the menu drawer is opened for it. */
  inSidebar?: boolean;
  title: string;
  body: string;
}

export const TOUR_STEPS: TourStep[] = [
  {
    title: 'Welcome to Life Admin',
    body: 'A quick tour of where things are. It takes about a minute, and you can skip it at any time.',
  },
  {
    target: 'new-task',
    title: 'Add a task',
    body: 'Add anything you need to remember: renewals, bills, appointments. Give it a due date to get reminders, add notes, and set it to repeat for things like yearly renewals.',
  },
  {
    target: 'nav-dashboard',
    inSidebar: true,
    title: 'Dashboard',
    body: 'Your overview, and where you are now: what’s overdue, what’s due today and what’s coming up in the next 7 days.',
  },
  {
    target: 'nav-tasks',
    inSidebar: true,
    title: 'Tasks',
    body: 'All your tasks in one list. Search them, filter by category, sort them, and tick them off when they’re done.',
  },
  {
    target: 'nav-settings',
    inSidebar: true,
    title: 'Settings',
    body: 'Turn on notifications here to get a summary of what’s due every day, and install Life Admin as an app on your phone.',
  },
  {
    target: 'account',
    inSidebar: true,
    title: 'Your account',
    body: 'Change your name, email or password, see which devices you’re logged in on, and log out.',
  },
  {
    title: 'You’re all set',
    body: 'You can take this tour again any time from Settings.',
  },
];
