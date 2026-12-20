import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { buildAlbumTree, findAlbumById, type AlbumTreeNode } from '../../utils/buildAlbumTree';
import {
  applyAlbumPhotoMove,
  applyAlbumPhotoRemoval,
  buildPhotoPayload,
  computeReparentNames,
  getDragPayload,
  isFileDrag,
  setDragPayload,
} from './libraryUtils';
import type { AdminAlbum, AdminPhoto } from './types';

const album = (id: string, name: string): AdminAlbum => ({
  id,
  name,
  description: null,
  coverPhotoId: null,
  coverPhotoUrl: null,
  coverThumbnailUrl: null,
  isPublished: true,
  photosCount: 0,
});

const photo: AdminPhoto = {
  id: 'p1',
  fileName: 'beach.jpg',
  albumId: 'a1',
  albumName: 'Travel',
  url: '/photos/beach.jpg',
  thumbnailUrl: null,
  description: 'Shore',
  caption: 'Sunset',
  rating: 9,
  contentType: 'image/webp',
  width: 1000,
  height: 800,
  fileSizeBytes: 200,
  takenAt: '2024-01-01T00:00:00Z',
  importedAt: '2024-01-01T00:00:00Z',
  location: null,
  cameraModel: null,
  tags: [],
};

describe('libraryUtils drag payload', () => {
  beforeEach(() => setDragPayload(null));
  afterEach(() => setDragPayload(null));

  it('stores and retrieves the active drag payload', () => {
    expect(getDragPayload()).toBeNull();
    setDragPayload({ kind: 'photos', ids: ['p1'] });
    expect(getDragPayload()).toEqual({ kind: 'photos', ids: ['p1'] });
  });

  it('clears the payload with null', () => {
    setDragPayload({ kind: 'folder', albumId: 'a1', path: ['Travel'] });
    setDragPayload(null);
    expect(getDragPayload()).toBeNull();
  });

  it('detects file drags from dataTransfer types', () => {
    const event = { dataTransfer: { types: ['Files'] } } as unknown as React.DragEvent;
    expect(isFileDrag(event)).toBe(true);

    const other = { dataTransfer: { types: ['text/plain'] } } as unknown as React.DragEvent;
    expect(isFileDrag(other)).toBe(false);
  });

  it('builds a photo payload preserving metadata with a new album', () => {
    const payload = buildPhotoPayload(photo, 'a2');
    expect(payload).toEqual({
      fileName: 'beach.jpg',
      description: 'Shore',
      fileSizeBytes: 200,
      contentType: 'image/webp',
      width: 1000,
      height: 800,
      takenAt: '2024-01-01T00:00:00Z',
      albumId: 'a2',
      location: null,
      cameraModel: null,
      tags: [],
    });
  });

  it('keeps the current album by default', () => {
    expect(buildPhotoPayload(photo).albumId).toBe('a1');
  });
});

describe('applyAlbumPhotoMove', () => {
  it('moves the count and the empty cover to the destination album', () => {
    const albums = [
      { ...album('a1', 'Travel'), photosCount: 2, coverPhotoId: 'p2' },
      { ...album('a2', 'Cities'), photosCount: 1 },
    ];

    const result = applyAlbumPhotoMove(albums, 'a1', 'a2', 'p1');

    expect(result[0]).toMatchObject({ photosCount: 1, coverPhotoId: 'p2' });
    expect(result[1]).toMatchObject({ photosCount: 2, coverPhotoId: 'p1' });
  });

  it('clears the previous cover when the cover photo moves out', () => {
    const albums = [
      {
        ...album('a1', 'Travel'),
        photosCount: 1,
        coverPhotoId: 'p1',
        coverPhotoUrl: '/covers/p1.jpg',
        coverThumbnailUrl: '/covers/p1-thumb.jpg',
      },
      { ...album('a2', 'Cities'), photosCount: 0, coverPhotoId: 'p9' },
    ];

    const result = applyAlbumPhotoMove(albums, 'a1', 'a2', 'p1');

    expect(result[0]).toMatchObject({
      photosCount: 0,
      coverPhotoId: null,
      coverPhotoUrl: null,
      coverThumbnailUrl: null,
    });
    expect(result[1]).toMatchObject({ photosCount: 1, coverPhotoId: 'p9' });
  });

  it('keeps the count when the photo is already in the album', () => {
    const albums = [{ ...album('a1', 'Travel'), photosCount: 1 }];

    const result = applyAlbumPhotoMove(albums, 'a1', 'a1', 'p1');

    expect(result[0]).toMatchObject({ photosCount: 1, coverPhotoId: 'p1' });
  });

  it('keeps an existing cover when the photo is already in the album', () => {
    const albums = [{ ...album('a1', 'Travel'), photosCount: 2, coverPhotoId: 'p9' }];

    const result = applyAlbumPhotoMove(albums, 'a1', 'a1', 'p1');

    expect(result[0]).toMatchObject({ photosCount: 2, coverPhotoId: 'p9' });
  });

  it('leaves unrelated albums untouched', () => {
    const albums = [album('a1', 'Travel'), album('a2', 'Cities'), album('a3', 'Birds')];

    const result = applyAlbumPhotoMove(albums, 'a1', 'a2', 'p1');

    expect(result[2]).toBe(albums[2]);
  });
});

describe('applyAlbumPhotoRemoval', () => {
  it('drops the count for each deleted photo', () => {
    const albums = [
      { ...album('a1', 'Travel'), photosCount: 3 },
      { ...album('a2', 'Cities'), photosCount: 1 },
    ];

    const result = applyAlbumPhotoRemoval(albums, [
      { id: 'p1', albumId: 'a1' },
      { id: 'p2', albumId: 'a1' },
    ]);

    expect(result[0].photosCount).toBe(1);
    expect(result[1].photosCount).toBe(1);
  });

  it('clears the cover and its urls when the cover photo is deleted', () => {
    const albums = [
      {
        ...album('a1', 'Travel'),
        photosCount: 1,
        coverPhotoId: 'p1',
        coverPhotoUrl: '/covers/p1.jpg',
        coverThumbnailUrl: '/covers/p1-thumb.jpg',
      },
    ];

    const [result] = applyAlbumPhotoRemoval(albums, [{ id: 'p1', albumId: 'a1' }]);

    expect(result).toMatchObject({
      photosCount: 0,
      coverPhotoId: null,
      coverPhotoUrl: null,
      coverThumbnailUrl: null,
    });
  });

  it('keeps a cover that was not deleted', () => {
    const albums = [{ ...album('a1', 'Travel'), photosCount: 2, coverPhotoId: 'p9' }];

    const [result] = applyAlbumPhotoRemoval(albums, [{ id: 'p1', albumId: 'a1' }]);

    expect(result).toMatchObject({ photosCount: 1, coverPhotoId: 'p9' });
  });

  it('ignores photos without an album and never goes below zero', () => {
    const albums = [{ ...album('a1', 'Travel'), photosCount: 0 }];

    const result = applyAlbumPhotoRemoval(albums, [
      { id: 'p1', albumId: null },
      { id: 'p2', albumId: 'a1' },
    ]);

    expect(result[0].photosCount).toBe(0);
  });

  it('leaves unrelated albums untouched', () => {
    const albums = [album('a1', 'Travel'), album('a2', 'Cities'), album('a3', 'Birds')];

    const result = applyAlbumPhotoRemoval(albums, [{ id: 'p1', albumId: 'a1' }]);

    expect(result[1]).toBe(albums[1]);
    expect(result[2]).toBe(albums[2]);
  });
});

describe('computeReparentNames', () => {
  it('renames a folder subtree under a new prefix', () => {
    const source = buildAlbumTree([
      album('a1', 'Travel'),
      album('a2', 'Travel/Thailand'),
      album('a3', 'Travel/Thailand/Bangkok'),
    ])[0];
    const renames = computeReparentNames(source, ['Europe']);

    expect(renames).toEqual([
      { albumId: 'a1', name: 'Europe/Travel' },
      { albumId: 'a2', name: 'Europe/Travel/Thailand' },
      { albumId: 'a3', name: 'Europe/Travel/Thailand/Bangkok' },
    ]);
  });

  it('moves to the root when the prefix is empty', () => {
    const tree = buildAlbumTree([
      album('a2', 'Travel/Thailand'),
      album('a3', 'Travel/Thailand/Bangkok'),
    ]);
    const source = findAlbumById(tree, 'a2')!;
    const renames = computeReparentNames(source, []);

    expect(renames).toEqual([
      { albumId: 'a2', name: 'Thailand' },
      { albumId: 'a3', name: 'Thailand/Bangkok' },
    ]);
  });

  it('returns no entries for a folder with no albums', () => {
    const source: AlbumTreeNode = { name: 'Empty', path: ['Empty'], album: null, children: [] };
    expect(computeReparentNames(source, ['X'])).toEqual([]);
  });

  it('handles nested children beyond the direct subtree', () => {
    const tree = buildAlbumTree([
      album('a2', 'Travel/Thailand'),
      album('a3', 'Travel/Thailand/Bangkok'),
      album('a4', 'Travel/Thailand/Bangkok/Grand Palace'),
    ]);
    const source = findAlbumById(tree, 'a2')!;
    const renames = computeReparentNames(source, ['Asia', 'SEA']);

    expect(renames.map((item) => item.name)).toEqual([
      'Asia/SEA/Thailand',
      'Asia/SEA/Thailand/Bangkok',
      'Asia/SEA/Thailand/Bangkok/Grand Palace',
    ]);
  });
});
