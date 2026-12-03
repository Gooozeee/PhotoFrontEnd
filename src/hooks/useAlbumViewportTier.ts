import { useEffect, useState } from 'react';
import {
  ALBUM_COLUMN_BREAKPOINTS,
  resolveAlbumViewportTier,
  type AlbumViewportTier,
} from '../utils/albumColumns';

function readViewportTier() {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
    return 'base' as AlbumViewportTier;
  }

  return resolveAlbumViewportTier((query) => window.matchMedia(query).matches);
}

/**
 * The album grid's viewport tier at the current width. It follows the same
 * 640 / 768 / 1024 px steps the grid used to get from Tailwind's `columns-*`
 * utilities, but the tier is needed in JS so photos can be dealt into stable
 * columns instead of letting CSS rebalance every column on each new page.
 */
export function useAlbumViewportTier() {
  const [tier, setTier] = useState<AlbumViewportTier>(() => readViewportTier());

  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
      return;
    }

    const lists = ALBUM_COLUMN_BREAKPOINTS.map((breakpoint) => ({
      query: breakpoint.query,
      list: window.matchMedia(breakpoint.query),
    }));
    const update = () =>
      setTier(
        resolveAlbumViewportTier(
          (query) => lists.find((entry) => entry.query === query)?.list.matches ?? false,
        ),
      );

    lists.forEach((entry) => entry.list.addEventListener('change', update));
    return () => lists.forEach((entry) => entry.list.removeEventListener('change', update));
  }, []);

  return tier;
}
