export const ALBUM_COLUMN_BREAKPOINTS = [
  { query: '(min-width: 1024px)', tier: 'lg' },
  { query: '(min-width: 768px)', tier: 'md' },
  { query: '(min-width: 640px)', tier: 'sm' },
] as const;

export type AlbumViewportTier = 'base' | 'sm' | 'md' | 'lg';

/**
 * Resolve the viewport tier from the album grid's breakpoints. Kept separate
 * from the hook so the mapping can be tested without a browser.
 */
export function resolveAlbumViewportTier(matches: (query: string) => boolean): AlbumViewportTier {
  const match = ALBUM_COLUMN_BREAKPOINTS.find((breakpoint) => matches(breakpoint.query));
  return match?.tier ?? 'base';
}

/**
 * Column count for an album, mirroring the tier table the grid used to get from
 * Tailwind: small albums keep wider tiles (1–2 columns), up to three at `lg` for
 * six photos and at `md` for ten, and only albums above ten photos get four.
 */
export function resolveAlbumColumnCount(imageCount: number, tier: AlbumViewportTier): number {
  const atLeastSm = tier !== 'base';
  const atLeastMd = tier === 'md' || tier === 'lg';
  const atLeastLg = tier === 'lg';

  if (imageCount <= 4) {
    return atLeastSm ? 2 : 1;
  }

  if (imageCount <= 6) {
    return atLeastLg ? 3 : atLeastSm ? 2 : 1;
  }

  if (imageCount <= 10) {
    return atLeastMd ? 3 : atLeastSm ? 2 : 1;
  }

  return atLeastLg ? 4 : atLeastMd ? 3 : atLeastSm ? 2 : 1;
}

/**
 * The album grid's maximum band width, kept from the previous tier table so a
 * two-photo album is not stretched across a 1600 px canvas.
 */
export function resolveAlbumMaxWidthClass(imageCount: number): string {
  if (imageCount <= 2) {
    return 'max-w-[900px]';
  }

  if (imageCount <= 4) {
    return 'max-w-[1100px]';
  }

  if (imageCount <= 6) {
    return 'max-w-[1200px]';
  }

  if (imageCount <= 10) {
    return 'max-w-[1400px]';
  }

  return 'max-w-[1600px]';
}

type SizedImage = { width?: number; height?: number };

/**
 * Split photos into append-only columns.
 *
 * The assignment is greedy: each photo goes to the column with the smallest
 * accumulated aspect weight, so the columns stay roughly level. A greedy pass
 * over a prefix decides every row before the following rows are considered, so
 * appending a page never moves a photo that is already on screen — unlike
 * CSS multi-column, which rebalances the whole container whenever it grows.
 */
export function distributeAlbumImages<T extends SizedImage>(
  images: T[],
  columnCount: number,
): Array<Array<{ image: T; index: number }>> {
  const count = Math.max(1, Math.floor(columnCount));
  const columns = Array.from({ length: count }, () => ({
    items: [] as Array<{ image: T; index: number }>,
    weight: 0,
  }));

  images.forEach((image, index) => {
    let target = 0;
    for (let column = 1; column < columns.length; column += 1) {
      if (columns[column].weight < columns[target].weight) {
        target = column;
      }
    }

    const hasAspect = Boolean(image.width && image.height && image.width > 0);
    const aspectWeight = hasAspect ? (image.height as number) / (image.width as number) : 1;
    columns[target].items.push({ image, index });
    columns[target].weight += aspectWeight + 0.15;
  });

  return columns.map((column) => column.items);
}
