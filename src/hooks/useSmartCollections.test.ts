import { act, renderHook, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { GalleryAlbum, GalleryPhoto } from './useImageGallery';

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

function jsonResponse(data: unknown) {
  return new Response(JSON.stringify(data), {
    status: 200,
    headers: { 'Content-Type': 'application/json' },
  });
}

const albums = [album('album-1', 'Coast'), album('album-2', 'Inland')];
const coastPhotos = Array.from({ length: 4 }, (_, index) =>
  photo(`coast-${index}`, {
    takenAt: `2023-06-0${index + 1}T10:00:00.000Z`,
    tags: ['lighthouse'],
  }),
);
const inlandPhotos = Array.from({ length: 4 }, (_, index) =>
  photo(`inland-${index}`, {
    albumId: 'album-2',
    albumName: 'Inland',
    takenAt: `2022-09-0${index + 1}T10:00:00.000Z`,
    tags: ['castle'],
  }),
);

function installSuccessfulFetch(
  similarPhotos: GalleryPhoto[] = [
    photo('neighbour-1', { tags: ['harbour'] }),
    photo('neighbour-2', { tags: ['harbour'] }),
    photo('neighbour-3', { tags: ['harbour'] }),
    photo('neighbour-4', { tags: ['harbour'] }),
  ],
) {
  const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
    const url = String(input);
    if (url.includes('/api/albums/published')) return jsonResponse(albums);
    if (url.includes('/similar')) {
      return jsonResponse(similarPhotos);
    }
    if (url.includes('/api/albums/album-1/photos')) {
      return jsonResponse({
        items: coastPhotos,
        offset: 0,
        limit: 60,
        totalCount: 4,
        hasMore: false,
      });
    }
    if (url.includes('/api/albums/album-2/photos')) {
      return jsonResponse({
        items: inlandPhotos,
        offset: 0,
        limit: 60,
        totalCount: 4,
        hasMore: false,
      });
    }
    throw new Error(`Unexpected request ${url}`);
  });
  vi.stubGlobal('fetch', fetchMock);
  return fetchMock;
}

describe('useSmartCollections', () => {
  beforeEach(() => {
    vi.resetModules();
    vi.unstubAllGlobals();
    window.localStorage.clear();
  });

  it('does not request anything until enabled', async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);
    const { useSmartCollections } = await import('./useSmartCollections');

    const { result } = renderHook(() => useSmartCollections({ enabled: false }));

    expect(fetchMock).not.toHaveBeenCalled();
    expect(result.current.collections).toEqual([]);
    expect(result.current.loading).toBe(false);
  });

  it('loads albums, reads embedding neighbours and builds collections', async () => {
    const fetchMock = installSuccessfulFetch();
    const { useSmartCollections } = await import('./useSmartCollections');

    const { result } = renderHook(() => useSmartCollections());

    await waitFor(() => expect(result.current.loading).toBe(false));

    expect(result.current.error).toBeNull();
    expect(result.current.collections.length).toBeGreaterThan(0);
    expect(
      fetchMock.mock.calls.some(([url]) =>
        String(url).includes('/api/photos/coast-0/similar?limit=10'),
      ),
    ).toBe(true);
    expect(fetchMock.mock.calls.some(([url]) => String(url).includes('/api/photos/search'))).toBe(
      false,
    );
    // One album list, one page per album, one embedding read per seed (6). No retries.
    expect(fetchMock).toHaveBeenCalledTimes(9);
  });

  it('never surfaces a similarity neighbour that has no album', async () => {
    installSuccessfulFetch([
      photo('neighbour-1', { tags: ['harbour'] }),
      photo('neighbour-2', { tags: ['harbour'] }),
      photo('neighbour-3', { tags: ['harbour'] }),
      photo('neighbour-4', { tags: ['harbour'] }),
      photo('orphan', { albumId: null, albumName: null, caption: 'Not published' }),
    ]);
    const { useSmartCollections } = await import('./useSmartCollections');

    const { result } = renderHook(() => useSmartCollections());

    await waitFor(() => expect(result.current.loading).toBe(false));

    const renderedIds = result.current.collections.flatMap((collection) =>
      collection.photos.map((item) => item.id),
    );
    expect(renderedIds).not.toContain('orphan');
  });

  it('fills a missing album name on similarity neighbours from the album list', async () => {
    installSuccessfulFetch([
      photo('n1', { albumId: 'album-2', albumName: null, tags: ['harbour'] }),
      photo('n2', { albumId: 'album-2', albumName: null, tags: ['harbour'] }),
      photo('n3', { albumId: 'album-2', albumName: null, tags: ['harbour'] }),
      photo('n4', { albumId: 'album-2', albumName: null, tags: ['harbour'] }),
    ]);
    const { useSmartCollections } = await import('./useSmartCollections');

    const { result } = renderHook(() => useSmartCollections());

    await waitFor(() => expect(result.current.loading).toBe(false));

    const similar = result.current.collections.find((collection) => collection.kind === 'similar');
    expect(similar?.albumNames).toContain('Inland');
  });

  it('keeps the collections that could be built when one album fails', async () => {
    const { useSmartCollections } = await import('./useSmartCollections');

    const failingFetch = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.includes('/api/albums/album-2/photos')) throw new TypeError('Failed to fetch');
      if (url.includes('/api/albums/published')) return jsonResponse(albums);
      if (url.includes('/similar')) return jsonResponse([]);
      if (url.includes('/api/albums/album-1/photos')) {
        return jsonResponse({
          items: coastPhotos,
          offset: 0,
          limit: 60,
          totalCount: 4,
          hasMore: false,
        });
      }
      throw new Error(`Unexpected request ${url}`);
    });
    vi.stubGlobal('fetch', failingFetch);

    const { result } = renderHook(() => useSmartCollections());

    await waitFor(() => expect(result.current.loading).toBe(false));

    expect(result.current.error).toBeNull();
    expect(result.current.collections.length).toBeGreaterThan(0);
    expect(
      result.current.collections.every((collection) =>
        collection.photos.every((item) => item.albumId === 'album-1'),
      ),
    ).toBe(true);
  });

  it('reports an error when the album list is unavailable', async () => {
    const fetchMock = vi.fn().mockRejectedValue(new TypeError('Failed to fetch'));
    vi.stubGlobal('fetch', fetchMock);
    const { useSmartCollections } = await import('./useSmartCollections');

    const { result } = renderHook(() => useSmartCollections());

    await waitFor(() => expect(result.current.loading).toBe(false));

    expect(result.current.collections).toEqual([]);
    expect(result.current.error).toContain('Failed to fetch');
  });

  it('hides a collection and restores hidden ones from storage', async () => {
    installSuccessfulFetch();
    const { useSmartCollections, readHiddenCollectionIds } = await import('./useSmartCollections');

    const { result } = renderHook(() => useSmartCollections());
    await waitFor(() => expect(result.current.collections.length).toBeGreaterThan(0));

    const first = result.current.collections[0];

    act(() => result.current.hide(first.id));

    expect(result.current.collections.some((item) => item.id === first.id)).toBe(false);
    expect(result.current.hiddenCount).toBe(1);
    expect(readHiddenCollectionIds()).toEqual([first.id]);

    act(() => result.current.restoreHidden());

    expect(result.current.collections.some((item) => item.id === first.id)).toBe(true);
    expect(result.current.hiddenCount).toBe(0);
    expect(readHiddenCollectionIds()).toEqual([]);
  });

  it('falls back to the unpaged album route only for server errors', async () => {
    const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.includes('/api/albums/published')) return jsonResponse(albums);
      if (url.includes('/similar')) return jsonResponse([]);
      if (url.includes('/api/albums/album-1/photos?offset=0')) {
        return new Response('boom', { status: 500 });
      }
      if (url.includes('/api/albums/album-1/photos')) return jsonResponse(coastPhotos);
      if (url.includes('/api/albums/album-2/photos')) {
        return jsonResponse({
          items: inlandPhotos,
          offset: 0,
          limit: 60,
          totalCount: 4,
          hasMore: false,
        });
      }
      throw new Error(`Unexpected request ${url}`);
    });
    vi.stubGlobal('fetch', fetchMock);
    const { useSmartCollections } = await import('./useSmartCollections');

    const { result } = renderHook(() => useSmartCollections());

    await waitFor(() => expect(result.current.loading).toBe(false));

    const urls = fetchMock.mock.calls.map(([url]) => String(url));
    expect(urls.some((url) => /\/api\/albums\/album-1\/photos$/.test(url))).toBe(true);
    const renderedIds = result.current.collections.flatMap((collection) =>
      collection.photos.map((item) => item.id),
    );
    expect(renderedIds).toContain('coast-0');
  });

  it('does not retry a rate-limited album through the unpaged route', async () => {
    const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.includes('/api/albums/published')) return jsonResponse(albums);
      if (url.includes('/similar')) return jsonResponse([]);
      if (url.includes('/api/albums/album-1/photos')) {
        return new Response('slow down', { status: 429 });
      }
      if (url.includes('/api/albums/album-2/photos')) {
        return jsonResponse({
          items: inlandPhotos,
          offset: 0,
          limit: 60,
          totalCount: 4,
          hasMore: false,
        });
      }
      throw new Error(`Unexpected request ${url}`);
    });
    vi.stubGlobal('fetch', fetchMock);
    const { useSmartCollections } = await import('./useSmartCollections');

    const { result } = renderHook(() => useSmartCollections());

    await waitFor(() => expect(result.current.loading).toBe(false));

    const albumOneCalls = fetchMock.mock.calls.filter(([url]) =>
      String(url).includes('/api/albums/album-1/photos'),
    );
    expect(albumOneCalls).toHaveLength(1);
    expect(result.current.collections.length).toBeGreaterThan(0);
  });

  it('picks one seed per album before filling the cap', async () => {
    const { pickSimilaritySeeds } = await import('./useSmartCollections');
    const photos = [
      photo('a-low', { albumId: 'album-a', albumName: 'A', rating: 2 }),
      photo('a-high', { albumId: 'album-a', albumName: 'A', rating: 9 }),
      photo('b-high', { albumId: 'album-b', albumName: 'B', rating: 8 }),
      photo('c-high', { albumId: 'album-c', albumName: 'C', rating: 7 }),
      photo('d-high', { albumId: 'album-d', albumName: 'D', rating: 6 }),
      photo('e-high', { albumId: 'album-e', albumName: 'E', rating: 5 }),
      photo('a-next', { albumId: 'album-a', albumName: 'A', rating: 4 }),
    ];

    const seeds = pickSimilaritySeeds(photos);

    expect(seeds).toHaveLength(6);
    expect(new Set(seeds.slice(0, 5).map((item) => item.albumId))).toEqual(
      new Set(['album-a', 'album-b', 'album-c', 'album-d', 'album-e']),
    );
    expect(seeds[0].id).toBe('a-high');
    expect(seeds.map((item) => item.id)).toContain('a-next');
  });

  it('reuses the in-memory result for a later mount', async () => {
    const fetchMock = installSuccessfulFetch();
    const { useSmartCollections } = await import('./useSmartCollections');

    const first = renderHook(() => useSmartCollections());
    await waitFor(() => expect(first.result.current.loading).toBe(false));
    const callsAfterFirst = fetchMock.mock.calls.length;
    first.unmount();

    const second = renderHook(() => useSmartCollections());
    await waitFor(() => expect(second.result.current.collections.length).toBeGreaterThan(0));

    expect(fetchMock.mock.calls.length).toBe(callsAfterFirst);
  });

  it('ignores malformed or oversized hidden-storage values', async () => {
    const { readHiddenCollectionIds } = await import('./useSmartCollections');
    const key = 'photofrontend.smartCollections.hidden.v1';

    window.localStorage.setItem(key, 'not json');
    expect(readHiddenCollectionIds()).toEqual([]);

    window.localStorage.setItem(key, '{"a":1}');
    expect(readHiddenCollectionIds()).toEqual([]);

    window.localStorage.setItem(key, '[1,null,{}]');
    expect(readHiddenCollectionIds()).toEqual([]);

    const many = Array.from({ length: 200 }, (_, index) => `id-${index}`);
    window.localStorage.setItem(key, JSON.stringify(many));
    expect(readHiddenCollectionIds()).toHaveLength(100);

    window.localStorage.setItem(key, JSON.stringify(['x'.repeat(500)]));
    expect(readHiddenCollectionIds()[0]).toHaveLength(200);
  });
});
