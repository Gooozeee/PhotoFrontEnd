import { describe, expect, it } from 'vitest';
import {
  distributeAlbumImages,
  resolveAlbumColumnCount,
  resolveAlbumMaxWidthClass,
  resolveAlbumViewportTier,
  type AlbumViewportTier,
} from './albumColumns';

function photo(width: number, height: number, id: string) {
  return { id, width, height };
}

describe('resolveAlbumViewportTier', () => {
  it('walks the 640 / 768 / 1024 px breakpoints', () => {
    expect(resolveAlbumViewportTier(() => false)).toBe('base');
    expect(resolveAlbumViewportTier((query) => query === '(min-width: 640px)')).toBe('sm');
    expect(
      resolveAlbumViewportTier(
        (query) => query === '(min-width: 640px)' || query === '(min-width: 768px)',
      ),
    ).toBe('md');
    expect(resolveAlbumViewportTier(() => true)).toBe('lg');
  });
});

describe('resolveAlbumColumnCount', () => {
  const tiers: AlbumViewportTier[] = ['base', 'sm', 'md', 'lg'];

  // The tier table the grid has shipped with: tablet gets 2, medium albums get a
  // third column at lg (six) or md (ten), and only albums above ten get four.
  const columnTiers: Array<{
    maxPhotos: number;
    columns: Record<AlbumViewportTier, number>;
    maxWidthClassName: string;
  }> = [
    {
      maxPhotos: 2,
      columns: { base: 1, sm: 2, md: 2, lg: 2 },
      maxWidthClassName: 'max-w-[900px]',
    },
    {
      maxPhotos: 4,
      columns: { base: 1, sm: 2, md: 2, lg: 2 },
      maxWidthClassName: 'max-w-[1100px]',
    },
    {
      maxPhotos: 6,
      columns: { base: 1, sm: 2, md: 2, lg: 3 },
      maxWidthClassName: 'max-w-[1200px]',
    },
    {
      maxPhotos: 10,
      columns: { base: 1, sm: 2, md: 3, lg: 3 },
      maxWidthClassName: 'max-w-[1400px]',
    },
    {
      maxPhotos: Number.POSITIVE_INFINITY,
      columns: { base: 1, sm: 2, md: 3, lg: 4 },
      maxWidthClassName: 'max-w-[1600px]',
    },
  ];

  it('matches the album-size tier table at every breakpoint', () => {
    for (const imageCount of [0, 1, 2, 3, 4, 5, 6, 7, 10, 11, 24]) {
      const expected = columnTiers.find((tier) => imageCount <= tier.maxPhotos);
      expect(expected, `no tier for ${imageCount} photos`).toBeDefined();

      for (const tier of tiers) {
        expect(resolveAlbumColumnCount(imageCount, tier), `${imageCount} photos at ${tier}`).toBe(
          expected?.columns[tier],
        );
      }
      expect(resolveAlbumMaxWidthClass(imageCount)).toBe(expected?.maxWidthClassName);
    }
  });

  it('never gives a small album four columns', () => {
    expect(resolveAlbumColumnCount(1, 'lg')).toBe(2);
    expect(resolveAlbumColumnCount(4, 'lg')).toBe(2);
    expect(resolveAlbumColumnCount(6, 'lg')).toBe(3);
  });
});

describe('distributeAlbumImages', () => {
  it('keeps source order in a single column', () => {
    const images = [photo(900, 600, 'a'), photo(600, 900, 'b'), photo(900, 600, 'c')];

    const columns = distributeAlbumImages(images, 1);

    expect(columns).toHaveLength(1);
    expect(columns[0].map((entry) => entry.image.id)).toEqual(['a', 'b', 'c']);
    expect(columns[0].map((entry) => entry.index)).toEqual([0, 1, 2]);
  });

  it('levels tall and wide photos across columns', () => {
    const images = [
      photo(600, 1200, 'tall-1'),
      photo(600, 1200, 'tall-2'),
      photo(1200, 600, 'wide-1'),
      photo(1200, 600, 'wide-2'),
      photo(1200, 600, 'wide-3'),
      photo(1200, 600, 'wide-4'),
    ];

    const columns = distributeAlbumImages(images, 2);
    const counts = columns.map((column) => column.length);

    expect(counts[0] + counts[1]).toBe(6);
    expect(Math.abs(counts[0] - counts[1])).toBeLessThanOrEqual(1);
    expect(columns[0][0].image.id).toBe('tall-1');
    expect(columns[1][0].image.id).toBe('tall-2');
  });

  it('never moves a photo when a later page is appended', () => {
    const images = Array.from({ length: 30 }, (_, index) =>
      photo(index % 3 === 0 ? 600 : 1200, index % 3 === 0 ? 1200 : 800, `photo-${index}`),
    );

    const before = distributeAlbumImages(images.slice(0, 24), 4);
    const after = distributeAlbumImages(images, 4);

    before.forEach((column, columnIndex) => {
      expect(after[columnIndex].slice(0, column.length)).toEqual(column);
    });
  });

  it('treats photos without dimensions as square', () => {
    const columns = distributeAlbumImages<{ id: string; width?: number; height?: number }>(
      [{ id: 'unknown-1' }, { id: 'unknown-2' }, { id: 'unknown-3' }],
      2,
    );

    expect(columns.flat()).toHaveLength(3);
    expect(columns[0].map((entry) => entry.image.id)).toEqual(['unknown-1', 'unknown-3']);
  });
});
