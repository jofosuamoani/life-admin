/** Which notification/install options a device gets. */
import { act, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import InstallAppCard from '../components/settings/InstallAppCard';
import { ToastProvider } from './toast';
import { isIos, pushSupport } from './push';

const UA = {
  iphone: 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1',
  ipad: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Safari/605.1.15',
  android: 'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36',
  mac: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
};

function asDevice(ua: string, { touch = 0, standalone = false, push = true } = {}) {
  vi.spyOn(navigator, 'userAgent', 'get').mockReturnValue(ua);
  Object.defineProperty(navigator, 'maxTouchPoints', { value: touch, configurable: true });
  vi.spyOn(window, 'matchMedia').mockImplementation(
    (q) => ({ matches: standalone && q.includes('standalone'), media: q }) as MediaQueryList,
  );
  if (push) {
    vi.stubGlobal('PushManager', function PushManager() {});
    vi.stubGlobal('Notification', { permission: 'default' });
    Object.defineProperty(navigator, 'serviceWorker', { value: {}, configurable: true });
  }
  vi.stubGlobal('isSecureContext', true);
}

describe('pushSupport', () => {
  it('iPhone in Safari: needs the Home Screen app', () => {
    asDevice(UA.iphone);
    expect(isIos()).toBe(true);
    expect(pushSupport()).toBe('needs-install');
  });

  it('iPad (reports itself as a Mac with touch): needs the Home Screen app', () => {
    asDevice(UA.ipad, { touch: 5 });
    expect(pushSupport()).toBe('needs-install');
  });

  it('iPhone Home Screen app: supported', () => {
    asDevice(UA.iphone, { standalone: true });
    expect(pushSupport()).toBe('supported');
  });

  it('Android and desktop browsers: supported in a normal tab', () => {
    asDevice(UA.android);
    expect(pushSupport()).toBe('supported');
    asDevice(UA.mac);
    expect(isIos()).toBe(false);
    expect(pushSupport()).toBe('supported');
  });
});

/** Like Chrome's install offer. */
function offerInstall(outcome: 'accepted' | 'dismissed') {
  const event = new Event('beforeinstallprompt', { cancelable: true }) as Event & {
    prompt: () => Promise<void>;
    userChoice: Promise<{ outcome: string }>;
  };
  event.prompt = vi.fn(async () => {});
  event.userChoice = Promise.resolve({ outcome });
  act(() => {
    window.dispatchEvent(event);
  });
  return event;
}

describe('Install app card', () => {
  const renderCard = () =>
    render(
      <ToastProvider>
        <InstallAppCard />
      </ToastProvider>,
    );

  it('hidden until the browser offers to install', () => {
    renderCard();
    expect(screen.queryByRole('button', { name: 'Install app' })).toBeNull();
  });

  it('Android: offers the home screen and opens the browser’s dialog', async () => {
    asDevice(UA.android);
    renderCard();
    const event = offerInstall('accepted');
    expect(event.defaultPrevented).toBe(true);
    expect(screen.getByText('Add to home screen')).toBeInTheDocument();

    await userEvent.setup().click(screen.getByRole('button', { name: 'Install app' }));
    expect(event.prompt).toHaveBeenCalledOnce();
    expect(await screen.findByText('Life Admin is on your home screen')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Install app' })).toBeNull();
  });

  it('desktop wording; cancelling hides it without a message', async () => {
    asDevice(UA.mac);
    renderCard();
    offerInstall('dismissed');
    expect(screen.getByText('Install on this computer')).toBeInTheDocument();
    await userEvent.setup().click(screen.getByRole('button', { name: 'Install app' }));
    expect(screen.queryByRole('button', { name: 'Install app' })).toBeNull();
    expect(screen.queryByText(/is installed/)).toBeNull();
  });

  it('hides once installed from the browser menu', () => {
    renderCard();
    offerInstall('accepted');
    expect(screen.getByRole('button', { name: 'Install app' })).toBeInTheDocument();
    act(() => {
      window.dispatchEvent(new Event('appinstalled'));
    });
    expect(screen.queryByRole('button', { name: 'Install app' })).toBeNull();
  });
});
