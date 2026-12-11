/**
 * The whole app in the browser code, against a fake server: who sees which
 * page, where logging in and out sends you, and the login form.
 */
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, useLocation } from 'react-router-dom';
import { describe, expect, it } from 'vitest';
import App from './App';
import { AuthProvider } from './lib/auth';
import { ClockProvider } from './lib/clock';
import { ToastProvider } from './lib/toast';
import { installFakeApi, makeTask, PASSWORD, USER } from './test/fakeApi';

let location = '';
function LocationSpy() {
  const l = useLocation();
  location = l.pathname + l.search;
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

async function logIn(email = USER.email, password = PASSWORD) {
  const user = userEvent.setup();
  await user.type(await screen.findByLabelText('Email'), email);
  await user.type(screen.getByLabelText('Password'), password);
  await user.click(screen.getByRole('button', { name: 'Log in' }));
  return user;
}

describe('signed out', () => {
  it('sends you to log in, then back to the page you asked for', async () => {
    installFakeApi({ tasks: [makeTask({ title: 'Renew passport' })] });
    renderApp('/tasks?sort=title');
    expect(await screen.findByRole('heading', { name: 'Welcome back' })).toBeInTheDocument();
    expect(location).toBe('/login');

    await logIn();
    expect(await screen.findByText('Renew passport')).toBeInTheDocument();
    expect(location).toBe('/tasks?sort=title');
  });

  it('checks the form before sending anything', async () => {
    const api = installFakeApi();
    renderApp('/login');
    const user = userEvent.setup();
    await user.click(await screen.findByRole('button', { name: 'Log in' }));
    expect(await screen.findByText('Enter a valid email address')).toBeInTheDocument();
    expect(screen.getByText('Password is required')).toBeInTheDocument();
    expect(api.calls.filter((c) => c.path === '/auth/login')).toHaveLength(0);
  });

  it('wrong password: a generic message, and the password is cleared', async () => {
    installFakeApi();
    renderApp('/login');
    await logIn(USER.email, 'wrong-password');
    expect(await screen.findByText('Incorrect email or password.')).toBeInTheDocument();
    expect(screen.getByLabelText('Password')).toHaveValue('');
    expect(location).toBe('/login');
  });

  it('ignores a "return to" address on another site', async () => {
    installFakeApi();
    render(
      <ToastProvider>
        <AuthProvider>
          <ClockProvider>
            <MemoryRouter initialEntries={[{ pathname: '/login', state: { from: '//evil.example/steal' } }]}>
              <App />
              <LocationSpy />
            </MemoryRouter>
          </ClockProvider>
        </AuthProvider>
      </ToastProvider>,
    );
    await logIn();
    await waitFor(() => expect(location).toBe('/'));
  });
});

describe('signed in', () => {
  it('the login page sends you to the dashboard', async () => {
    installFakeApi({ signedIn: true });
    renderApp('/login');
    await waitFor(() => expect(location).toBe('/'));
  });

  it('logging out shows a notice, and logging back in starts on the dashboard', async () => {
    installFakeApi({ signedIn: true, tasks: [makeTask()] });
    renderApp('/tasks');
    const user = userEvent.setup();
    await user.click(await screen.findByRole('button', { name: 'Log out' }));

    expect(await screen.findByText('You’ve been logged out.')).toBeInTheDocument();
    expect(location).toBe('/login');
    await logIn();
    await waitFor(() => expect(location).toBe('/'));
  });

  it('a session that ends mid-use returns you to where you were after logging in', async () => {
    const api = installFakeApi({ signedIn: true, tasks: [makeTask({ title: 'Book MOT' })] });
    renderApp('/tasks');
    expect(await screen.findByText('Book MOT')).toBeInTheDocument();

    api.signedIn = false; // e.g. revoked from another device
    const user = userEvent.setup();
    await user.click(screen.getAllByRole('button', { name: /new task/i })[0]);
    await user.type(await screen.findByLabelText('Title'), 'Something');
    await user.click(screen.getByRole('button', { name: 'Create task' }));

    expect(await screen.findByText(/session has ended/i)).toBeInTheDocument();
    await logIn();
    await waitFor(() => expect(location).toBe('/tasks'));
  });
});

describe('repeating tasks', () => {
  it('completing one shows the next one, and says when it’s due', async () => {
    const rent = makeTask({ title: 'Pay rent', repeat: 'monthly', dueDate: '2027-03-31', notes: 'Standing order failed' });
    const api = installFakeApi({ signedIn: true, tasks: [rent] });
    // What the server does: the next one is added and takes over the repeat.
    api.onPatch = (task, body) => {
      if (body.completed && task.repeat !== 'none') {
        api.tasks.push(makeTask({ title: 'Pay rent', repeat: 'monthly', dueDate: '2027-04-30', repeatedFrom: task.id }));
        task.repeat = 'none';
      }
    };
    renderApp('/tasks?status=all');
    expect(await screen.findByText('Standing order failed')).toBeInTheDocument();
    expect(screen.getByText('Every month')).toBeInTheDocument();

    await userEvent.setup().click(screen.getByRole('checkbox', { name: 'Mark “Pay rent” as done' }));
    expect(await screen.findByText(/Task completed\. Next one due/)).toBeInTheDocument();
    const after = api.calls.map((c) => `${c.method} ${c.path}`);
    expect(after.slice(after.indexOf(`PATCH /tasks/${rent.id}`))).toContain('GET /tasks');
    // The done one (with Undo available) and the next one, still to do.
    await waitFor(() => expect(screen.getAllByRole('checkbox', { name: /Pay rent/ })).toHaveLength(2));
    expect(screen.getByRole('checkbox', { name: 'Mark “Pay rent” as not done' })).toBeInTheDocument();
    expect(screen.getByRole('checkbox', { name: 'Mark “Pay rent” as done' })).toBeInTheDocument();
  });
});

describe('notes', () => {
  it('search finds words in a task’s notes', async () => {
    installFakeApi({
      signedIn: true,
      tasks: [makeTask({ title: 'Renew passport', notes: 'Form HM-123' }), makeTask({ title: 'Book dentist' })],
    });
    renderApp('/tasks?q=hm-123');
    expect(await screen.findByText('Renew passport')).toBeInTheDocument();
    expect(screen.queryByText('Book dentist')).toBeNull();
  });
});
