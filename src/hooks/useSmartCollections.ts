import { useCallback, useEffect, useMemo, useState } from 'react';
import type { GalleryAlbum, GalleryPhoto } from './useImageGallery';
import { resolveApiBaseUrl } from '../lib/apiBaseUrl';
import {
  buildSmartCollections,
  type SimilarityGroup,
  type SmartCollection,
} from '../lib/smartCollections';

const API_BASE = resolveApiBaseUrl();
const CACHE_TTL = 10 * 60 * 1000;
const CACHE_KEY = 'smart-collections';
const HIDDEN_STORAGE_KEY = 'photofrontend.smartCollections.hidden.v1';
const MAX_ALBUMS = 16;
const MAX_PHOTOS_PER_ALBUM = 60;
const MAX_SEEDS = 6;
const MAX_HIDDEN_IDS = 100;
const MAX_HIDDEN_ID_LENGTH = 200;
const REQUEST_TIMEOUT_MS = 8000;

interface AlbumPhotoPage {
  items: GalleryPhoto[];
  offset: number;
  limit: number;
  totalCount: number;
  hasMore: boolean;
}

const cache = new Map<string, { timestamp: number; data: SmartCollection[] }>();
const inflight = new Map<string, Promise<SmartCollection[]>>();

function freshCache(): SmartCollection[] | null {
  const cached = cache.get(CACHE_KEY);
  if (cached && Date.now() - cached.timestamp < CACHE_TTL) return cached.data;
  return null;
}

export function readHiddenCollectionIds(): string[] {
  if (typeof window === 'undefined') return [];

  try {
    const stored = window.localStorage.getItem(HIDDEN_STORAGE_KEY);
    if (!stored) return [];
    const parsed: unknown = JSON.parse(stored);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter((value): value is string => typeof value === 'string')
      .slice(0, MAX_HIDDEN_IDS)
      .map((id) => id.slice(0, MAX_HIDDEN_ID_LENGTH));
  } catch {
    return [];
  }
}

function writeHiddenCollectionIds(ids: string[]) {
  if (typeof window === 'undefined') return;

  try {
    window.localStorage.setItem(HIDDEN_STORAGE_KEY, JSON.stringify(ids));
  } catch {
    // Private mode or a full quota should not break the advisory section.
  }
}

/**
 * Advisory data is not worth retrying: a retry storm on top of an already
 * degraded API multiplies load across 16 albums and 6 seeds. One bounded
 * attempt per request, and a failure simply leaves that album or seed out.
 */
async function fetchPublicJson<T>(url: string, attempts = 1): Promise<T> {
  let lastError: unknown;

  for (let attempt = 0; attempt < attempts; attempt += 1) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
    try {
      const response = await fetch(url, {
        headers: { Accept: 'application/json' },
        signal: controller.signal,
      });
      if (!response.ok) throw new Error(`Request failed with ${response.status}`);
      return response.json() as Promise<T>;
    } catch (error) {
      lastError = error;
      if (attempt + 1 >= attempts || !isServerOrNetworkError(error)) throw error;
    } finally {
      clearTimeout(timer);
    }
  }

  throw lastError;
}

function isServerOrNetworkError(error: unknown): boolean {
  if (error instanceof TypeError) return true;
  if (typeof DOMException !== 'undefined' && error instanceof DOMException) return true;
  const message = error instanceof Error ? error.message : '';
  const status = Number(message.match(/Request failed with (\d+)/)?.[1]);
  return Number.isFinite(status) && status >= 500;
}

async function fetchAlbumPhotos(albumId: string): Promise<GalleryPhoto[]> {
  const albumPath = `${API_BASE}/api/albums/${encodeURIComponent(albumId)}/photos`;

  try {
    const page = await fetchPublicJson<AlbumPhotoPage>(
      `${albumPath}?offset=0&limit=${MAX_PHOTOS_PER_ALBUM}`,
    );
    return (page.items ?? []).slice(0, MAX_PHOTOS_PER_ALBUM);
  } catch (error) {
    if (!isServerOrNetworkError(error)) return [];
  }

  // Older deployments can fail the paged route while the unpaged one works.
  try {
    const photos = await fetchPublicJson<GalleryPhoto[]>(albumPath);
    return photos.slice(0, MAX_PHOTOS_PER_ALBUM);
  } catch {
    return [];
  }
}

async function fetchSimilarPhotos(photoId: string): Promise<GalleryPhoto[]> {
  return fetchPublicJson<GalleryPhoto[]>(
    `${API_BASE}/api/photos/${encodeURIComponent(photoId)}/similar?limit=10`,
  );
}

function dedupePhotos(photos: GalleryPhoto[]): GalleryPhoto[] {
  const seen = new Set<string>();
  return photos.filter((photo) => {
    if (seen.has(photo.id)) return false;
    seen.add(photo.id);
    return true;
  });
}

/**
 * Best-rated photo from each album first, then the next best to fill the cap.
 * Seeds are only used to read the persisted embedding index; they never generate
 * new metadata.
 */
export function pickSimilaritySeeds(photos: GalleryPhoto[]): GalleryPhoto[] {
  const ranked = [...photos].sort((a, b) => {
    const rating = (b.rating ?? 0) - (a.rating ?? 0);
    if (rating !== 0) return rating;
    return a.id.localeCompare(b.id);
  });
  const seeds: GalleryPhoto[] = [];
  const albums = new Set<string>();

  for (const photo of ranked) {
    if (seeds.length >= MAX_SEEDS) break;
    const albumKey = photo.albumId ?? photo.id;
    if (albums.has(albumKey)) continue;
    albums.add(albumKey);
    seeds.push(photo);
  }

  for (const photo of ranked) {
    if (seeds.length >= MAX_SEEDS) break;
    if (seeds.some((seed) => seed.id === photo.id)) continue;
    seeds.push(photo);
  }

  return seeds;
}

async function loadSmartCollections(): Promise<SmartCollection[]> {
  // The one shared call gets a single retry for a cold API; the per-album and
  // per-seed reads stay single-shot so a degraded backend cannot cause a storm.
  const albums = await fetchPublicJson<GalleryAlbum[]>(`${API_BASE}/api/albums/published`, 2);
  const albumNameById = new Map(albums.map((album) => [album.id, album.name]));
  const selectedAlbums = [...albums]
    .sort((a, b) => b.photosCount - a.photosCount || a.name.localeCompare(b.name))
    .slice(0, MAX_ALBUMS);

  const albumPages = await Promise.allSettled(
    selectedAlbums.map((album) => fetchAlbumPhotos(album.id)),
  );
  const albumPhotos = dedupePhotos(
    albumPages.flatMap((result) => (result.status === 'fulfilled' ? result.value : [])),
  );

  if (albumPhotos.length === 0) return [];

  const seeds = pickSimilaritySeeds(albumPhotos);
  const similarResults = await Promise.allSettled(seeds.map((seed) => fetchSimilarPhotos(seed.id)));
  const neighbourPhotos: GalleryPhoto[] = [];
  const similarityGroups: SimilarityGroup[] = [];

  similarResults.forEach((result, index) => {
    if (result.status !== 'fulfilled') return;
    // Album membership is the publication gate. `/similar` can return a photo
    // with `AlbumId = NULL`, which is not published anywhere; never surface it.
    // The neighbour query also skips the Album navigation, so fill the display
    // name from the published album list when the DTO carries null.
    const neighbours = result.value
      .filter((photo) => photo.albumId != null && albumNameById.has(photo.albumId))
      .map((photo) =>
        photo.albumName
          ? photo
          : {
              ...photo,
              albumName: albumNameById.get(photo.albumId as string) ?? null,
            },
      );
    if (neighbours.length === 0) return;
    neighbourPhotos.push(...neighbours);
    similarityGroups.push({
      seedId: seeds[index].id,
      photoIds: neighbours.map((photo) => photo.id),
    });
  });

  return buildSmartCollections({
    albums,
    photos: dedupePhotos([...albumPhotos, ...neighbourPhotos]),
    similarityGroups,
  });
}

export interface UseSmartCollectionsState {
  collections: SmartCollection[];
  loading: boolean;
  error: string | null;
  hiddenCount: number;
}

export interface UseSmartCollectionsResult extends UseSmartCollectionsState {
  hide: (id: string) => void;
  restoreHidden: () => void;
}

export function useSmartCollections({
  enabled = true,
}: { enabled?: boolean } = {}): UseSmartCollectionsResult {
  const initialCache = freshCache();
  const [allCollections, setAllCollections] = useState<SmartCollection[]>(() => initialCache ?? []);
  const [loaded, setLoaded] = useState(initialCache !== null);
  const [hiddenIds, setHiddenIds] = useState<string[]>(readHiddenCollectionIds);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!enabled || loaded) return;

    let cancelled = false;

    let request = inflight.get(CACHE_KEY);
    if (!request) {
      request = loadSmartCollections().finally(() => inflight.delete(CACHE_KEY));
      inflight.set(CACHE_KEY, request);
    }

    request
      .then((collections) => {
        cache.set(CACHE_KEY, { timestamp: Date.now(), data: collections });
        setLoaded(true);
        if (cancelled) return;
        setAllCollections(collections);
        setError(null);
      })
      .catch((reason: unknown) => {
        setLoaded(true);
        if (cancelled) return;
        setError(reason instanceof Error ? reason.message : 'Could not build suggestions');
      });

    return () => {
      cancelled = true;
    };
  }, [enabled, loaded]);

  useEffect(() => {
    writeHiddenCollectionIds(hiddenIds);
  }, [hiddenIds]);

  const hide = useCallback((id: string) => {
    setHiddenIds((current) => {
      if (current.includes(id)) return current;
      return [...current, id].slice(0, MAX_HIDDEN_IDS);
    });
  }, []);

  const restoreHidden = useCallback(() => {
    setHiddenIds([]);
  }, []);

  const hiddenSet = useMemo(() => new Set(hiddenIds), [hiddenIds]);
  const collections = useMemo(
    () => allCollections.filter((collection) => !hiddenSet.has(collection.id)),
    [allCollections, hiddenSet],
  );
  const hiddenCount = useMemo(
    () => allCollections.filter((collection) => hiddenSet.has(collection.id)).length,
    [allCollections, hiddenSet],
  );
  // A cache hit seeds the state on mount, so "loading" is derived from what is
  // still missing rather than set synchronously inside the effect.
  const loading = enabled && !loaded && error === null;

  return {
    collections,
    loading,
    error,
    hiddenCount,
    hide,
    restoreHidden,
  };
}
