import type { AlbumTreeNode } from '../../utils/buildAlbumTree';
import type { AdminAlbum, AdminPhoto } from './types';

export type DragPayload =
  { kind: 'photos'; ids: string[] } | { kind: 'folder'; albumId: string; path: string[] };

export type TagFacet = { key: string; label: string; count: number };

/** Tag matching is case-insensitive; the display label keeps the stored casing. */
export function normalizeTag(tag: string): string {
  return tag.trim().toLowerCase();
}

/**
 * One facet per tag across the given photos, ordered by photo count (desc) then
 * label. A tag repeated on the same photo counts once, and blank tags are
 * ignored, so a chip's count is the number of loaded photos carrying that tag.
 */
export function buildTagFacets(photos: Array<Pick<AdminPhoto, 'tags'>>): TagFacet[] {
  const facets = new Map<string, TagFacet>();

  for (const photo of photos) {
    const seen = new Set<string>();
    for (const tag of photo.tags) {
      const key = normalizeTag(tag);
      if (!key || seen.has(key)) {
        continue;
      }
      seen.add(key);

      const existing = facets.get(key);
      if (existing) {
        existing.count += 1;
      } else {
        facets.set(key, { key, label: tag.trim(), count: 1 });
      }
    }
  }

  return [...facets.values()].sort(
    (left, right) => right.count - left.count || left.label.localeCompare(right.label),
  );
}

/** AND semantics: with tags selected, a photo must carry every one of them. */
export function photoMatchesTags(photo: Pick<AdminPhoto, 'tags'>, selectedTags: string[]): boolean {
  if (selectedTags.length === 0) {
    return true;
  }

  const photoTags = new Set(photo.tags.map(normalizeTag));
  return selectedTags.map(normalizeTag).every((tag) => photoTags.has(tag));
}

let currentDrag: DragPayload | null = null;

export function setDragPayload(payload: DragPayload | null): void {
  currentDrag = payload;
}

export function getDragPayload(): DragPayload | null {
  return currentDrag;
}

export function isFileDrag(event: React.DragEvent): boolean {
  return Array.from(event.dataTransfer.types).includes('Files');
}

export function applyAlbumPhotoMove(
  albumsState: AdminAlbum[],
  previousAlbumId: string | null,
  nextAlbumId: string | null,
  movedPhotoId: string,
): AdminAlbum[] {
  if (previousAlbumId === nextAlbumId) {
    return albumsState.map((album) =>
      album.id === nextAlbumId && album.coverPhotoId === null
        ? { ...album, coverPhotoId: movedPhotoId }
        : album,
    );
  }

  return albumsState.map((album) => {
    if (album.id === previousAlbumId) {
      const coverMoved = album.coverPhotoId === movedPhotoId;
      return {
        ...album,
        photosCount: Math.max(0, album.photosCount - 1),
        coverPhotoId: coverMoved ? null : album.coverPhotoId,
        coverPhotoUrl: coverMoved ? null : album.coverPhotoUrl,
        coverThumbnailUrl: coverMoved ? null : album.coverThumbnailUrl,
      };
    }

    if (album.id === nextAlbumId) {
      return {
        ...album,
        photosCount: album.photosCount + 1,
        coverPhotoId: album.coverPhotoId ?? movedPhotoId,
      };
    }

    return album;
  });
}

export function applyAlbumPhotoRemoval(
  albumsState: AdminAlbum[],
  removedPhotos: Array<Pick<AdminPhoto, 'id' | 'albumId'>>,
): AdminAlbum[] {
  const removedByAlbum = new Map<string, number>();
  const removedIds = new Set<string>();

  for (const photo of removedPhotos) {
    removedIds.add(photo.id);
    if (photo.albumId !== null) {
      removedByAlbum.set(photo.albumId, (removedByAlbum.get(photo.albumId) ?? 0) + 1);
    }
  }

  return albumsState.map((album) => {
    const removed = removedByAlbum.get(album.id) ?? 0;
    const coverRemoved = album.coverPhotoId !== null && removedIds.has(album.coverPhotoId);
    if (removed === 0 && !coverRemoved) {
      return album;
    }

    return {
      ...album,
      photosCount: Math.max(0, album.photosCount - removed),
      coverPhotoId: coverRemoved ? null : album.coverPhotoId,
      coverPhotoUrl: coverRemoved ? null : album.coverPhotoUrl,
      coverThumbnailUrl: coverRemoved ? null : album.coverThumbnailUrl,
    };
  });
}

export function computeReparentNames(
  source: AlbumTreeNode,
  targetPrefix: string[],
): Array<{ albumId: string; name: string }> {
  const result: Array<{ albumId: string; name: string }> = [];
  const sourceLength = source.path.length;

  const walk = (node: AlbumTreeNode) => {
    if (node.album) {
      const suffix = node.path.slice(sourceLength - 1);
      result.push({ albumId: node.album.id, name: [...targetPrefix, ...suffix].join('/') });
    }
    node.children.forEach(walk);
  };

  walk(source);
  return result;
}
