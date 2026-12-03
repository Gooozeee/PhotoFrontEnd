import { describe, expect, it } from 'vitest';
import type { GalleryAlbum, GalleryPhoto } from '../hooks/useImageGallery';
import {
  buildPhotoVector,
  buildSmartCollections,
  cosineSimilarity,
  normalizeTag,
} from './smartCollections';

function photo(id: string, overrides: Partial<GalleryPhoto> = {}): GalleryPhoto {
  return {
    id,
    fileName: `${id}.jpg`,
    albumId: 'album-1',
    albumName: 'Coast',
    url: `https://cdn.example.com/photos/${id}/full.webp`,
    thumbnailUrl: `https://cdn.example.com/photos/${id}/thumb.webp`,
    contentType: 'image/jpeg',
    width: 1200,
    height: 800,
    fileSizeBytes: 1000,
    description: null,
    caption: null,
    rating: 7,
    takenAt: '2023-06-01T10:00:00.000Z',
    importedAt: '2023-06-02T10:00:00.000Z',
    location: 'Donegal',
    cameraModel: null,
    tags: [],
    ...overrides,
  };
}

function album(id: string, name: string, photosCount = 4): GalleryAlbum {
  return {
    id,
    name,
    description: null,
    coverPhotoId: null,
    coverUrl: null,
    coverThumbnailUrl: null,
    isPublished: true,
    photosCount,
  };
}

describe('smartCollections vectors', () => {
  it('weights saved tags above free text and compares with cosine', () => {
    const lighthouse = buildPhotoVector(
      photo('a', { tags: ['lighthouse'], caption: 'A lighthouse at dusk' }),
    );
    const coast = buildPhotoVector(
      photo('b', { tags: ['coast'], caption: 'Waves', location: 'Kerry' }),
    );

    expect(lighthouse.get('lighthouse')).toBeGreaterThan(coast.get('lighthouse') ?? 0);
    expect(cosineSimilarity(lighthouse, coast)).toBe(0);
    expect(cosineSimilarity(lighthouse, lighthouse)).toBeCloseTo(1);
  });

  it('normalizes tag whitespace and case', () => {
    expect(normalizeTag('  Golden   Hour ')).toBe('golden hour');
  });

  it('drops stop words from captions', () => {
    const vector = buildPhotoVector(photo('a', { caption: 'The lighthouse and the sea' }));

    expect(vector.has('the')).toBe(false);
    expect(vector.has('and')).toBe(false);
    expect(vector.has('lighthouse')).toBe(true);
    expect(vector.has('sea')).toBe(true);
  });
});

describe('buildSmartCollections', () => {
  it('groups photos taken close together and labels the place and month', () => {
    const photos = [
      photo('a', { takenAt: '2023-06-01T10:00:00.000Z' }),
      photo('b', { takenAt: '2023-06-01T20:00:00.000Z' }),
      photo('c', { takenAt: '2023-06-02T08:00:00.000Z' }),
      photo('d', { takenAt: '2023-06-02T18:00:00.000Z' }),
      photo('e', { takenAt: '2023-06-10T10:00:00.000Z' }),
    ];

    const collections = buildSmartCollections({
      albums: [album('album-1', 'Coast')],
      photos,
    });
    const time = collections.find((collection) => collection.kind === 'time');

    expect(time).toBeDefined();
    expect(time?.photos.map((item) => item.id)).toEqual(['a', 'b', 'c', 'd']);
    expect(time?.title).toBe('Donegal, June 2023');
    expect(time?.reason).toContain('within 2 days');
  });

  it('adds the album name to a bare date title', () => {
    const photos = Array.from({ length: 4 }, (_, index) =>
      photo(`p${index}`, {
        albumName: '24H LE MANS',
        location: null,
        takenAt: `2023-06-0${index + 1}T10:00:00.000Z`,
      }),
    );

    const collections = buildSmartCollections({
      albums: [album('album-1', '24H LE MANS')],
      photos,
    });
    const time = collections.find((collection) => collection.kind === 'time');

    expect(time?.title).toBe('June 2023 · 24H LE MANS');
  });

  it('uses a saved acronym as written', () => {
    const photos = Array.from({ length: 10 }, (_, index) =>
      photo(`p${index}`, {
        takenAt: `2023-${String(index + 1).padStart(2, '0')}-01T10:00:00.000Z`,
        tags: index < 5 ? ['JDM'] : [],
      }),
    );

    const collections = buildSmartCollections({
      albums: [album('album-1', 'Coast')],
      photos,
    });
    const theme = collections.find((collection) => collection.kind === 'theme');

    expect(theme?.title).toBe('JDM');
  });

  it('does not build a time group from a handful of distant photos', () => {
    const photos = [
      photo('a', { takenAt: '2023-06-01T10:00:00.000Z' }),
      photo('b', { takenAt: '2023-07-01T10:00:00.000Z' }),
      photo('c', { takenAt: '2023-08-01T10:00:00.000Z' }),
    ];

    const collections = buildSmartCollections({
      albums: [album('album-1', 'Coast')],
      photos,
    });

    expect(collections).toEqual([]);
  });

  it('uses a saved tag when it covers part of the archive but not all of it', () => {
    const photos = Array.from({ length: 10 }, (_, index) =>
      photo(`p${index}`, {
        takenAt: `2023-${String(index + 1).padStart(2, '0')}-01T10:00:00.000Z`,
        tags: index < 5 ? ['lighthouse'] : [],
      }),
    );

    const collections = buildSmartCollections({
      albums: [album('album-1', 'Coast')],
      photos,
    });
    const theme = collections.find((collection) => collection.kind === 'theme');

    expect(theme?.title).toBe('Lighthouse');
    expect(theme?.photos).toHaveLength(5);
    expect(theme?.reason).toContain('Saved tag on 5 photographs');
  });

  it('skips a tag that covers most of the archive', () => {
    const photos = Array.from({ length: 10 }, (_, index) =>
      photo(`p${index}`, {
        takenAt: `2023-${String(index + 1).padStart(2, '0')}-01T10:00:00.000Z`,
        tags: index < 9 ? ['coast'] : [],
      }),
    );

    const collections = buildSmartCollections({
      albums: [album('album-1', 'Coast')],
      photos,
    });

    expect(collections.some((collection) => collection.kind === 'theme')).toBe(false);
  });

  it('turns an embedding neighbour list into a similarity collection', () => {
    const photos = Array.from({ length: 5 }, (_, index) =>
      photo(`s${index}`, {
        tags: index > 0 && index < 3 ? ['harbour'] : [],
        takenAt: `2023-07-0${index + 1}T10:00:00.000Z`,
      }),
    );

    const collections = buildSmartCollections({
      albums: [album('album-1', 'Coast')],
      photos,
      similarityGroups: [{ seedId: 's0', photoIds: ['s1', 's2', 's3', 's4'] }],
    });
    const similar = collections.find((collection) => collection.kind === 'similar');

    expect(similar).toBeDefined();
    expect(similar?.id).toBe('similar:s0');
    expect(similar?.photos).toHaveLength(5);
    expect(similar?.title).toBe('Harbour');
    expect(similar?.reason).toContain('visual index');
    expect(similar?.cover.id).toBe('s0');
  });

  it('ignores generic shared tags when naming a similarity group', () => {
    const photos = Array.from({ length: 4 }, (_, index) =>
      photo(`g${index}`, {
        tags: ['photography'],
        takenAt: `2023-07-0${index + 1}T10:00:00.000Z`,
      }),
    );

    const collections = buildSmartCollections({
      albums: [album('album-1', 'Coast')],
      photos,
      similarityGroups: [{ seedId: 'g0', photoIds: ['g1', 'g2', 'g3'] }],
    });
    const similar = collections.find((collection) => collection.kind === 'similar');

    expect(similar?.title).toBe('Coast');
  });

  it('ignores a neighbour list that is too small to be a collection', () => {
    const photos = Array.from({ length: 4 }, (_, index) =>
      photo(`s${index}`, { takenAt: `2023-07-0${index + 1}T10:00:00.000Z` }),
    );

    const collections = buildSmartCollections({
      albums: [album('album-1', 'Coast')],
      photos,
      similarityGroups: [{ seedId: 's0', photoIds: ['s1', 's2'] }],
    });

    expect(collections.some((collection) => collection.kind === 'similar')).toBe(false);
  });

  it('deduplicates overlapping groups and keeps both similarity and time when possible', () => {
    const recent = [
      photo('a', { takenAt: '2023-06-01T10:00:00.000Z', tags: ['harbour'] }),
      photo('b', { takenAt: '2023-06-01T20:00:00.000Z', tags: ['harbour'] }),
      photo('c', { takenAt: '2023-06-02T08:00:00.000Z', tags: ['harbour'] }),
      photo('d', { takenAt: '2023-06-02T18:00:00.000Z', tags: ['harbour'] }),
    ];
    const older = [
      photo('x', { takenAt: '2022-01-01T10:00:00.000Z', tags: ['desert'] }),
      photo('y', { takenAt: '2022-01-02T10:00:00.000Z', tags: ['desert'] }),
      photo('z', { takenAt: '2022-01-03T10:00:00.000Z', tags: ['desert'] }),
      photo('w', { takenAt: '2022-01-04T10:00:00.000Z', tags: ['desert'] }),
    ];

    const collections = buildSmartCollections({
      albums: [album('album-1', 'Coast')],
      photos: [...recent, ...older],
      similarityGroups: [{ seedId: 'a', photoIds: ['b', 'c', 'd'] }],
      limit: 2,
    });

    expect(collections).toHaveLength(2);
    expect(new Set(collections.map((collection) => collection.kind))).toEqual(
      new Set(['similar', 'time']),
    );
  });

  it('ranks related albums by shared tags and nearby dates, excluding albums already in it', () => {
    const photos = [
      photo('a', {
        albumId: 'a1',
        albumName: 'Coast',
        takenAt: '2023-06-01T10:00:00.000Z',
        tags: ['castle'],
      }),
      photo('b', {
        albumId: 'a1',
        albumName: 'Coast',
        takenAt: '2023-06-01T12:00:00.000Z',
        tags: ['castle'],
      }),
      photo('c', {
        albumId: 'a1',
        albumName: 'Coast',
        takenAt: '2023-06-02T10:00:00.000Z',
        tags: ['castle'],
      }),
      photo('d', {
        albumId: 'a1',
        albumName: 'Coast',
        takenAt: '2023-06-02T12:00:00.000Z',
        tags: ['castle'],
      }),
      photo('e', {
        albumId: 'a2',
        albumName: 'Inland',
        takenAt: '2020-01-01T10:00:00.000Z',
        tags: ['castle'],
      }),
      photo('f', {
        albumId: 'a3',
        albumName: 'Desert',
        takenAt: '2023-06-15T10:00:00.000Z',
        tags: ['sand'],
      }),
    ];

    const collections = buildSmartCollections({
      albums: [album('a1', 'Coast'), album('a2', 'Inland'), album('a3', 'Desert')],
      photos,
    });
    const time = collections.find((collection) => collection.kind === 'time');

    expect(time?.relatedAlbums.map((item) => item.name)).toEqual(['Inland']);
  });

  it('keeps a time collection id when a photo is added later', () => {
    const photos = Array.from({ length: 4 }, (_, index) =>
      photo(`p${index}`, { takenAt: `2023-06-0${index + 1}T10:00:00.000Z` }),
    );

    const first = buildSmartCollections({
      albums: [album('album-1', 'Coast')],
      photos,
    }).find((collection) => collection.kind === 'time');
    const second = buildSmartCollections({
      albums: [album('album-1', 'Coast')],
      photos: [...photos, photo('p4', { takenAt: '2023-06-05T10:00:00.000Z' })],
    }).find((collection) => collection.kind === 'time');

    expect(first?.id).toBeDefined();
    expect(second?.id).toBe(first?.id);
  });

  it('ignores impossible camera dates', () => {
    const futureYear = new Date().getUTCFullYear() + 20;
    const photos = Array.from({ length: 4 }, (_, index) =>
      photo(`p${index}`, { takenAt: `${futureYear}-06-0${index + 1}T10:00:00.000Z` }),
    );

    const collections = buildSmartCollections({
      albums: [album('album-1', 'Coast')],
      photos,
    });

    expect(collections.some((collection) => collection.kind === 'time')).toBe(false);
  });

  it('is deterministic for the same input', () => {
    const photos = Array.from({ length: 4 }, (_, index) =>
      photo(`p${index}`, {
        takenAt: `2023-06-0${index + 1}T10:00:00.000Z`,
        tags: ['lighthouse'],
      }),
    );
    const input = { albums: [album('album-1', 'Coast')], photos };

    const first = buildSmartCollections(input);
    const second = buildSmartCollections(input);

    expect(first.map((collection) => collection.id)).toEqual(
      second.map((collection) => collection.id),
    );
  });
});
