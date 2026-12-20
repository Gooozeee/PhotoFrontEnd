import type { AlbumTreeNode } from '../../utils/buildAlbumTree';
import type { AdminAlbum, AdminPhoto, UpdatePhotoPayload } from './types';

export type DragPayload =
  { kind: 'photos'; ids: string[] } | { kind: 'folder'; albumId: string; path: string[] };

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

export function buildPhotoPayload(
  photo: AdminPhoto,
  albumId: string | null = photo.albumId,
): UpdatePhotoPayload {
  return {
    fileName: photo.fileName,
    description: photo.description,
    fileSizeBytes: photo.fileSizeBytes,
    contentType: photo.contentType,
    width: photo.width,
    height: photo.height,
    takenAt: photo.takenAt,
    albumId,
    location: photo.location,
    cameraModel: photo.cameraModel,
    tags: photo.tags,
  };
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
