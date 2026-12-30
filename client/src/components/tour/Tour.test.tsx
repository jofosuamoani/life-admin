import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, useLocation } from 'react-router-dom';
import { describe, expect, it } from 'vitest';
import App from '../../App';
import { AuthProvider } from '../../lib/auth';
import { ClockProvider } from '../../lib/clock';
import { ToastProvider } from '../../lib/toast';
import { installFakeApi, makeTask, USER } from '../../test/fakeApi';
import { placeCard } from './Tour';
import { TOUR_STEPS } from './steps';

let location = '';
function LocationSpy() {
  const l = useLocation();
  location = l.pathname;
  return null;
}

function renderApp(path: string) {
  return render(
    <ToastProvider>
      <AuthProvider>
        <ClockProvider>
          <MemoryRouter initialEntries={[path]}>
            <App />
            <LocationSpy />
          </MemoryRouter>
        </ClockProvider>
      </AuthProvider>
    </ToastProvider>,
  );
}

const NEW_USER = { ...USER, tourDone: false };
const tourCalls = (api: ReturnType<typeof installFakeApi>) => api.calls.filter((c) => c.path === '/auth/tour');

describe('welcome tour', () => {
  it('starts on the dashboard for a new account, steps through, and is recorded as done', async () => {
    const api = installFakeApi({ signedIn: true, user: NEW_USER });
    renderApp('/');
    const user = userEvent.setup();

    const tour = await screen.findByRole('dialog', { name: 'Welcome to Life Admin' });
    await user.click(within(tour).getByRole('button', { name: 'Show me around' }));
    expect(within(tour).getByRole('heading', { name: 'Add a task' })).toBeInTheDocument();
    expect(within(tour).getByText(`2 of ${TOUR_STEPS.length}`)).toBeInTheDocument();

    await user.click(within(tour).getByRole('button', { name: 'Back' }));
    expect(within(tour).getByRole('heading', { name: 'Welcome to Life Admin' })).toBeInTheDocument();
    await user.click(within(tour).getByRole('button', { name: 'Show me around' }));

    for (let i = 1; i < TOUR_STEPS.length - 1; i++) {
      await user.click(within(tour).getByRole('button', { name: 'Next' }));
    }
    expect(within(tour).getByRole('heading', { name: 'You’re all set' })).toBeInTheDocument();
    expect(tourCalls(api)).toHaveLength(0);

    await user.click(within(tour).getByRole('button', { name: 'Done' }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    await waitFor(() => expect(tourCalls(api)).toHaveLength(1));
    expect(api.user.tourDone).toBe(true);
  });

  it('visits the Tasks page for the task steps, and Back returns to the dashboard', async () => {
    installFakeApi({ signedIn: true, user: NEW_USER });
    renderApp('/');
    const user = userEvent.setup();
    const tour = await screen.findByRole('dialog', { name: 'Welcome to Life Admin' });
    await user.click(within(tour).getByRole('button', { name: 'Show me around' }));
    while (!within(tour).queryByRole('heading', { name: 'Reading a task' })) {
      expect(location).toBe('/');
      await user.click(within(tour).getByRole('button', { name: 'Next' }));
    }
    expect(location).toBe('/tasks');
    expect(await screen.findByRole('heading', { name: 'Tasks', level: 1 })).toBeInTheDocument();
    await user.click(within(tour).getByRole('button', { name: 'Next' }));
    expect(within(tour).getByRole('heading', { name: 'Tick it off' })).toBeInTheDocument();

    await user.click(within(tour).getByRole('button', { name: 'Back' }));
    await user.click(within(tour).getByRole('button', { name: 'Back' }));
    expect(within(tour).getByRole('heading', { name: 'Tasks' })).toBeInTheDocument();
    expect(location).toBe('/');
  });

  it('the example task is only a picture: hidden from screen readers, nothing to click', async () => {
    const api = installFakeApi({ signedIn: true, user: NEW_USER });
    renderApp('/');
    const user = userEvent.setup();
    const tour = await screen.findByRole('dialog', { name: 'Welcome to Life Admin' });
    await user.click(within(tour).getByRole('button', { name: 'Show me around' }));
    while (!within(tour).queryByRole('heading', { name: 'Tick it off' })) {
      await user.click(within(tour).getByRole('button', { name: 'Next' }));
    }
    const example = tour.querySelector('.tour-example')!;
    expect(example).toHaveAttribute('aria-hidden', 'true');
    expect(example.querySelectorAll('button, a, input')).toHaveLength(0);
    expect(example).toHaveTextContent('Added for next year');
    expect(api.calls.filter((c) => c.method !== 'GET' && c.path.startsWith('/tasks'))).toHaveLength(0);
  });

  it('leaving the tour’s pages ends it', async () => {
    const api = installFakeApi({ signedIn: true, user: NEW_USER });
    renderApp('/');
    const user = userEvent.setup();
    const tour = await screen.findByRole('dialog', { name: 'Welcome to Life Admin' });
    await user.click(within(tour).getByRole('button', { name: 'Show me around' }));
    // The page behind is inert in a real browser; here, follow a link as the Back button would.
    await user.click(screen.getAllByRole('link', { name: /Settings/ })[0]);
    expect(location).toBe('/settings');
    expect(screen.queryByRole('dialog', { name: /Add a task/ })).not.toBeInTheDocument();
    await waitFor(() => expect(tourCalls(api)).toHaveLength(1));
  });

  it('the last step offers to add a first task to an empty account', async () => {
    installFakeApi({ signedIn: true, user: NEW_USER });
    renderApp('/');
    const user = userEvent.setup();
    const tour = await screen.findByRole('dialog', { name: 'Welcome to Life Admin' });
    await user.click(within(tour).getByRole('button', { name: 'Show me around' }));
    for (let i = 1; i < TOUR_STEPS.length - 1; i++) {
      await user.click(within(tour).getByRole('button', { name: 'Next' }));
    }
    await user.click(within(tour).getByRole('button', { name: 'Add my first task' }));
    expect(await screen.findByRole('dialog', { name: 'New task' })).toBeInTheDocument();
  });

  it('skipping counts as done, so it doesn’t come back', async () => {
    const api = installFakeApi({ signedIn: true, user: NEW_USER, tasks: [makeTask()] });
    renderApp('/');
    const user = userEvent.setup();
    const tour = await screen.findByRole('dialog', { name: 'Welcome to Life Admin' });
    await user.click(within(tour).getByRole('button', { name: 'Skip tour' }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    await waitFor(() => expect(tourCalls(api)).toHaveLength(1));

    await user.click(screen.getAllByRole('link', { name: /Tasks/ })[0]);
    await user.click(screen.getAllByRole('link', { name: /Dashboard/ })[0]);
    expect(location).toBe('/');
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('waits for the dashboard when a new account opens another page first', async () => {
    installFakeApi({ signedIn: true, user: NEW_USER });
    renderApp('/settings');
    expect(await screen.findByRole('heading', { name: 'Settings', level: 1 })).toBeInTheDocument();
    expect(screen.queryByRole('dialog', { name: 'Welcome to Life Admin' })).not.toBeInTheDocument();
  });

  it('doesn’t start for an account that has seen it, but can be replayed from Settings', async () => {
    const api = installFakeApi({ signedIn: true });
    renderApp('/settings');
    const user = userEvent.setup();
    await user.click(await screen.findByRole('button', { name: 'Start tour' }));

    expect(location).toBe('/');
    const tour = await screen.findByRole('dialog', { name: 'Welcome to Life Admin' });
    await user.click(within(tour).getByRole('button', { name: 'Skip tour' }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(tourCalls(api)).toHaveLength(0); // already recorded
  });
});

describe('placeCard', () => {
  const card = { width: 300, height: 150 };
  const viewport = { width: 1200, height: 800 };

  it('centres the card when there’s nothing to point at', () => {
    expect(placeCard(null, card, viewport)).toEqual({ top: 325, left: 450 });
  });

  it('goes beside things on the left (the sidebar), below others', () => {
    const navLink = { top: 100, left: 12, width: 220, height: 36 };
    expect(placeCard(navLink, card, viewport).left).toBeGreaterThan(232);
    const button = { top: 30, left: 1050, width: 110, height: 36 };
    const pos = placeCard(button, card, viewport);
    expect(pos.top).toBeGreaterThan(66);
    expect(pos.left + card.width).toBeLessThanOrEqual(1200 - 12); // kept on screen
  });

  it('goes above when there’s no room below, and stays on screen on a phone', () => {
    const phone = { width: 375, height: 700 };
    const account = { top: 630, left: 10, width: 280, height: 50 };
    const pos = placeCard(account, card, phone);
    expect(pos.top + card.height).toBeLessThanOrEqual(630);
    expect(pos.left).toBeGreaterThanOrEqual(12);
    expect(pos.left + card.width).toBeLessThanOrEqual(375 - 12);
  });
});
