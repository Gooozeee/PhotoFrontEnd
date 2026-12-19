import { useEffect, useRef } from 'react';

const STORAGE_PREFIX = 'photo:scroll:';
// A back navigation restores before the archive has rendered, so the page is
// still short and the browser clamps the position. Retry for a few seconds
// while the content grows instead of accepting the clamp.
const MAX_RESTORE_MS = 4000;

function storageKey(locationKey: string) {
  return `${STORAGE_PREFIX}${locationKey}`;
}

export function saveScrollPosition(locationKey: string, y: number) {
  try {
    sessionStorage.setItem(storageKey(locationKey), String(Math.round(y)));
  } catch {
    // Private mode or a full quota: restoration is a nicety, not a feature.
  }
}

export function readScrollPosition(locationKey: string): number | null {
  try {
    const raw = sessionStorage.getItem(storageKey(locationKey));
    if (raw === null) return null;
    const value = Number(raw);
    return Number.isFinite(value) ? value : null;
  } catch {
    return null;
  }
}

type Options = {
  locationKey: string;
  navigationType: 'POP' | 'PUSH' | 'REPLACE';
};

/**
 * Keeps the scroll position of every history entry and re-applies it after a
 * POP navigation (the back/forward button), once the page is tall enough for
 * it. The browser's own restoration runs first and clamps on the loading page;
 * this only corrects that clamp.
 */
export function useScrollRestoration({ locationKey, navigationType }: Options) {
  const restoringRef = useRef(false);

  // Remember where this entry was left, so a later POP can return to it.
  useEffect(() => {
    let frame = 0;
    const remember = () => {
      if (restoringRef.current || frame) return;
      frame = requestAnimationFrame(() => {
        frame = 0;
        saveScrollPosition(locationKey, window.scrollY);
      });
    };

    window.addEventListener('scroll', remember, { passive: true });
    return () => {
      window.removeEventListener('scroll', remember);
      if (frame) cancelAnimationFrame(frame);
    };
  }, [locationKey]);

  useEffect(() => {
    if (navigationType !== 'POP') return;

    const target = readScrollPosition(locationKey);
    if (target === null || target <= 0) return;

    restoringRef.current = true;
    const deadline = performance.now() + MAX_RESTORE_MS;
    let frame = 0;
    let stopped = false;

    const stop = () => {
      stopped = true;
      restoringRef.current = false;
      if (frame) cancelAnimationFrame(frame);
      frame = 0;
    };

    const restore = () => {
      if (stopped) return;
      window.scrollTo(0, target);
      if (Math.abs(window.scrollY - target) <= 1 || performance.now() >= deadline) {
        stop();
        return;
      }
      frame = requestAnimationFrame(restore);
    };

    frame = requestAnimationFrame(restore);

    // Any real user gesture wins over the restore.
    window.addEventListener('pointerdown', stop, { passive: true, once: true });
    window.addEventListener('wheel', stop, { passive: true, once: true });
    window.addEventListener('touchstart', stop, { passive: true, once: true });
    window.addEventListener('keydown', stop, { once: true });

    return () => {
      stop();
      window.removeEventListener('pointerdown', stop);
      window.removeEventListener('wheel', stop);
      window.removeEventListener('touchstart', stop);
      window.removeEventListener('keydown', stop);
    };
  }, [locationKey, navigationType]);
}
