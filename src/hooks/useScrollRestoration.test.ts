import { renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  readScrollPosition,
  saveScrollPosition,
  useScrollRestoration,
} from './useScrollRestoration';

type Frame = { id: number; callback: FrameRequestCallback };

let frames: Frame[] = [];
let nextFrameId = 1;
let scrollY = 0;
let maxScroll = 0;

function flushFrames() {
  const queued = frames;
  frames = [];
  queued.forEach((frame) => frame.callback(0));
}

function setScrollY(value: number) {
  scrollY = value;
}

beforeEach(() => {
  frames = [];
  nextFrameId = 1;
  scrollY = 0;
  maxScroll = 0;
  sessionStorage.clear();

  vi.stubGlobal('requestAnimationFrame', (callback: FrameRequestCallback) => {
    const id = nextFrameId++;
    frames.push({ id, callback });
    return id;
  });
  vi.stubGlobal('cancelAnimationFrame', (id: number) => {
    frames = frames.filter((frame) => frame.id !== id);
  });

  Object.defineProperty(window, 'scrollY', {
    configurable: true,
    get: () => scrollY,
  });
  vi.spyOn(window, 'scrollTo').mockImplementation((_x: number, y: number) => {
    scrollY = Math.min(y, maxScroll);
  });
});

afterEach(() => {
  delete (window as { scrollY?: number }).scrollY;
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('useScrollRestoration', () => {
  it('round-trips a position through session storage', () => {
    saveScrollPosition('abc', 1234.6);

    expect(readScrollPosition('abc')).toBe(1235);
    expect(readScrollPosition('missing')).toBeNull();
  });

  it('survives storage that refuses to work', () => {
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('quota');
    });
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('denied');
    });

    expect(() => saveScrollPosition('abc', 10)).not.toThrow();
    expect(readScrollPosition('abc')).toBeNull();
  });

  it('saves where an entry was left as the user scrolls', () => {
    renderHook(() => useScrollRestoration({ locationKey: 'home', navigationType: 'PUSH' }));

    setScrollY(720);
    window.dispatchEvent(new Event('scroll'));
    flushFrames();

    expect(readScrollPosition('home')).toBe(720);
  });

  it('re-applies a POP position until the page is tall enough for it', () => {
    saveScrollPosition('home', 800);
    maxScroll = 300; // the archive has not rendered yet
    setScrollY(300);

    renderHook(() => useScrollRestoration({ locationKey: 'home', navigationType: 'POP' }));
    flushFrames();

    expect(window.scrollTo).toHaveBeenCalledWith(0, 800);
    // Clamped: still retrying instead of accepting 300.
    expect(frames).toHaveLength(1);

    maxScroll = 900; // the series render
    flushFrames();

    expect(scrollY).toBe(800);
    expect(frames).toHaveLength(0);
  });

  it('does not touch the position on a PUSH navigation', () => {
    saveScrollPosition('home', 800);

    renderHook(() => useScrollRestoration({ locationKey: 'home', navigationType: 'PUSH' }));
    flushFrames();

    expect(window.scrollTo).not.toHaveBeenCalled();
  });

  it('does not overwrite the target with the clamped position while restoring', () => {
    saveScrollPosition('home', 800);
    maxScroll = 300;
    setScrollY(300);

    renderHook(() => useScrollRestoration({ locationKey: 'home', navigationType: 'POP' }));
    flushFrames();

    window.dispatchEvent(new Event('scroll'));
    flushFrames();

    expect(readScrollPosition('home')).toBe(800);
  });

  it('stops retrying when the user takes over', () => {
    saveScrollPosition('home', 800);
    maxScroll = 300;
    setScrollY(300);

    renderHook(() => useScrollRestoration({ locationKey: 'home', navigationType: 'POP' }));
    flushFrames();
    expect(frames).toHaveLength(1);

    window.dispatchEvent(new Event('wheel'));
    flushFrames();

    expect(frames).toHaveLength(0);
  });
});
