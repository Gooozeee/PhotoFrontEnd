import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useAlbumViewportTier } from './useAlbumViewportTier';

type BreakpointKey = 'lg' | 'md' | 'sm';

function installMatchMedia(initial: Record<BreakpointKey, boolean>) {
  const state = { ...initial };
  const listeners: Array<() => void> = [];
  let activeListeners = 0;

  const matchMedia = vi.fn((query: string) => {
    const key: BreakpointKey = query.includes('1024') ? 'lg' : query.includes('768') ? 'md' : 'sm';

    return {
      media: query,
      get matches() {
        return state[key];
      },
      onchange: null,
      addEventListener: (_event: string, listener: () => void) => {
        listeners.push(listener);
        activeListeners += 1;
      },
      removeEventListener: (_event: string, listener: () => void) => {
        const index = listeners.indexOf(listener);
        if (index >= 0) listeners.splice(index, 1);
        activeListeners -= 1;
      },
      addListener: vi.fn(),
      removeListener: vi.fn(),
      dispatchEvent: vi.fn(),
    } as unknown as MediaQueryList;
  });

  window.matchMedia = matchMedia as unknown as typeof window.matchMedia;

  return {
    state,
    matchMedia,
    fireChange: () => act(() => [...listeners].forEach((listener) => listener())),
    listenerCount: () => activeListeners,
  };
}

describe('useAlbumViewportTier', () => {
  let originalMatchMedia: typeof window.matchMedia;

  beforeEach(() => {
    originalMatchMedia = window.matchMedia;
  });

  afterEach(() => {
    window.matchMedia = originalMatchMedia;
  });

  it('reads the initial tier from the viewport', () => {
    installMatchMedia({ lg: true, md: true, sm: true });

    const { result } = renderHook(() => useAlbumViewportTier());

    expect(result.current).toBe('lg');
  });

  it('subscribes to every breakpoint', () => {
    const media = installMatchMedia({ lg: false, md: true, sm: true });

    const { result } = renderHook(() => useAlbumViewportTier());

    expect(result.current).toBe('md');
    expect(media.matchMedia).toHaveBeenCalledWith('(min-width: 1024px)');
    expect(media.matchMedia).toHaveBeenCalledWith('(min-width: 768px)');
    expect(media.matchMedia).toHaveBeenCalledWith('(min-width: 640px)');
    expect(media.listenerCount()).toBe(3);
  });

  it('re-resolves when the viewport crosses a breakpoint', () => {
    const media = installMatchMedia({ lg: false, md: false, sm: false });

    const { result } = renderHook(() => useAlbumViewportTier());
    expect(result.current).toBe('base');

    media.state.lg = true;
    media.state.md = true;
    media.state.sm = true;
    media.fireChange();
    expect(result.current).toBe('lg');

    media.state.lg = false;
    media.state.md = false;
    media.fireChange();
    expect(result.current).toBe('sm');

    media.state.sm = false;
    media.fireChange();
    expect(result.current).toBe('base');
  });

  it('drops its listeners on unmount', () => {
    const media = installMatchMedia({ lg: false, md: false, sm: false });

    const { unmount } = renderHook(() => useAlbumViewportTier());
    expect(media.listenerCount()).toBe(3);

    unmount();
    expect(media.listenerCount()).toBe(0);
  });
});
