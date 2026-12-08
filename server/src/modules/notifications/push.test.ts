import { describe, expect, it } from 'vitest';
import { isAllowedPushEndpoint } from './push';

describe('isAllowedPushEndpoint', () => {
  it.each([
    'https://fcm.googleapis.com/fcm/send/abc',
    'https://updates.push.services.mozilla.com/wpush/v2/abc',
    'https://web.push.apple.com/abc',
    'https://wns2-par02p.notify.windows.com/w/?token=abc',
  ])('allows %s', (url) => {
    expect(isAllowedPushEndpoint(url)).toBe(true);
  });

  it.each([
    ['another site', 'https://evil.example/x'],
    ['a look-alike host', 'https://fcm.googleapis.com.evil.example/x'],
    ['a host that only ends with the name', 'https://evilfcm.googleapis.com/x'],
    ['plain http', 'http://fcm.googleapis.com/x'],
    ['a non-default port', 'https://fcm.googleapis.com:444/x'],
    ['credentials', 'https://a:b@fcm.googleapis.com/x'],
    ['an IP address', 'https://169.254.169.254/x'],
    ['localhost', 'https://localhost/x'],
    ['not a URL', 'fcm.googleapis.com'],
  ])('refuses %s', (_why, url) => {
    expect(isAllowedPushEndpoint(url)).toBe(false);
  });

  it('testing override allows any https host, but still not http or credentials', () => {
    expect(isAllowedPushEndpoint('https://localhost:4443/push', true)).toBe(true);
    expect(isAllowedPushEndpoint('http://localhost:4443/push', true)).toBe(false);
    expect(isAllowedPushEndpoint('https://a:b@localhost/push', true)).toBe(false);
  });
});
