import { describe, expect, it } from 'vitest';
import { postLoginPath } from './redirect';

describe('postLoginPath (where to go after logging in)', () => {
  it.each([
    ['/tasks', '/tasks'],
    ['/tasks?sort=title&dir=reverse', '/tasks?sort=title&dir=reverse'],
    ['/account#devices', '/account#devices'],
  ])('returns to %s', (from, expected) => {
    expect(postLoginPath({ from })).toBe(expected);
  });

  it.each([
    ['nothing', undefined],
    ['another site', 'https://evil.example'],
    ['a protocol-relative URL', '//evil.example/x'],
    ['a relative path', 'tasks'],
    ['javascript:', 'javascript:alert(1)'],
    ['not a string', 42],
    ['the login page', '/login'],
    ['the signup page', '/signup?x=1'],
  ])('goes to the dashboard for %s', (_why, from) => {
    expect(postLoginPath({ from })).toBe('/');
  });

  it('handles missing state', () => {
    expect(postLoginPath(null)).toBe('/');
    expect(postLoginPath(undefined)).toBe('/');
  });
});
