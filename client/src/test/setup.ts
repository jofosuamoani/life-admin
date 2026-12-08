import '@testing-library/jest-dom/vitest';
import { cleanup } from '@testing-library/react';
import { afterEach, vi } from 'vitest';

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  localStorage.clear();
});

// jsdom lacks a few browser APIs the app uses.
if (!window.matchMedia) {
  window.matchMedia = (query: string) =>
    ({
      matches: false,
      media: query,
      onchange: null,
      addEventListener: () => {},
      removeEventListener: () => {},
      addListener: () => {},
      removeListener: () => {},
      dispatchEvent: () => false,
    }) as MediaQueryList;
}

// <dialog>: jsdom has the element but not showModal/close.
const dialog = HTMLDialogElement.prototype;
if (!dialog.showModal) {
  dialog.showModal = function (this: HTMLDialogElement) {
    this.setAttribute('open', '');
  };
}
if (!dialog.close) {
  dialog.close = function (this: HTMLDialogElement) {
    this.removeAttribute('open');
  };
}
