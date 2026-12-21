import { FormEvent, KeyboardEvent, MouseEvent, useEffect, useMemo, useRef, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import ReviewProgressBar from '../../components/admin/ReviewProgressBar';
import StatusRegions from '../../components/admin/StatusRegions';
import { AdminShell } from './AdminShell';
import { adminFetch, loadAlbums, loadPhotos, updatePhotoAlbum } from './api';
import {
  applyAlbumPhotoMove,
  applyAlbumPhotoRemoval,
  buildTagFacets,
  photoMatchesTags,
} from './libraryUtils';
import type { AdminAlbum, AdminPhoto } from './types';

const bulkMoveUnsetValue = '__unset__';
const bulkMoveClearValue = '__clear__';
const bulkMoveCreateValue = '__create__';
const allPhotosAlbumId = '__all__';
const noAlbumFilterId = '__no-album__';
const tagChipLimit = 12;
const focusRing =
  'focus:outline-none focus-visible:ring-2 focus-visible:ring-white/70 focus-visible:ring-offset-2 focus-visible:ring-offset-[#09090B]';

function photoMatchesAlbum(photo: AdminPhoto, albumId: string): boolean {
  if (albumId === allPhotosAlbumId) {
    return true;
  }
  if (albumId === noAlbumFilterId) {
    return photo.albumId === null;
  }
  return photo.albumId === albumId;
}

function photoMatchesSearch(photo: AdminPhoto, searchTerm: string): boolean {
  const normalizedSearch = searchTerm.trim().toLowerCase();
  if (!normalizedSearch) {
    return true;
  }

  return [
    photo.fileName,
    photo.description,
    photo.albumName,
    photo.location,
    photo.cameraModel,
    photo.tags.join(' '),
  ]
    .filter(Boolean)
    .join(' ')
    .toLowerCase()
    .includes(normalizedSearch);
}

function StatusMessage({ error, message }: { error: string | null; message: string | null }) {
  return <StatusRegions error={error} message={message} />;
}

export default function PhotosPage() {
  const location = useLocation();
  const navigate = useNavigate();
  const [albums, setAlbums] = useState<AdminAlbum[]>([]);
  const [photos, setPhotos] = useState<AdminPhoto[]>([]);
  const [activeAlbumId, setActiveAlbumId] = useState<string>(allPhotosAlbumId);
  const [selectedPhotoId, setSelectedPhotoId] = useState<string>('');
  const [selectedPhotoIds, setSelectedPhotoIds] = useState<string[]>([]);
  const [lastSelectedPhotoId, setLastSelectedPhotoId] = useState<string | null>(null);
  const [bulkMoveAlbumId, setBulkMoveAlbumId] = useState<string>(bulkMoveUnsetValue);
  const [showCreateAlbumForm, setShowCreateAlbumForm] = useState(false);
  const [newAlbumName, setNewAlbumName] = useState('');
  const [newAlbumDescription, setNewAlbumDescription] = useState('');
  const [reviewedPhotoIds, setReviewedPhotoIds] = useState<string[]>([]);
  const [batchAlbumId, setBatchAlbumId] = useState<string>(bulkMoveUnsetValue);
  const [batchProgress, setBatchProgress] = useState<{ done: number; total: number } | null>(null);
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedTags, setSelectedTags] = useState<string[]>([]);
  const [showAllTags, setShowAllTags] = useState(false);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const selectedPhotoIdsRef = useRef<string[]>([]);
  const selectedPhotoIdRef = useRef('');
  const lastSelectedPhotoIdRef = useRef<string | null>(null);
  const saveIntentRef = useRef<'stay' | 'advance'>('stay');
  const reviewTargetIds = useMemo(() => {
    const reviewParam = new URLSearchParams(location.search).get('review');
    if (!reviewParam) {
      return [];
    }
    // De-duplicate: a repeated id would otherwise inflate the batch, repeat the
    // same PUT for the batch album, and stall Next on one photo.
    return Array.from(
      new Set(
        reviewParam
          .split(',')
          .map((item) => item.trim())
          .filter(Boolean),
      ),
    );
  }, [location.search]);

  const selectedPhoto = useMemo(
    () => photos.find((photo) => photo.id === selectedPhotoId) ?? null,
    [photos, selectedPhotoId],
  );
  const activeAlbum = useMemo(
    () => albums.find((album) => album.id === activeAlbumId) ?? null,
    [activeAlbumId, albums],
  );
  const activeFilterLabel =
    activeAlbumId === allPhotosAlbumId
      ? 'All photos'
      : activeAlbumId === noAlbumFilterId
        ? 'No album'
        : (activeAlbum?.name ?? 'All photos');
  // Facets follow the album and search scope, but not the selected tags, so the
  // counts stay truthful and a multi-select does not collapse under itself.
  const tagScopePhotos = useMemo(
    () =>
      photos.filter(
        (photo) => photoMatchesAlbum(photo, activeAlbumId) && photoMatchesSearch(photo, searchTerm),
      ),
    [activeAlbumId, photos, searchTerm],
  );
  const allTagLabels = useMemo(
    () => new Map(buildTagFacets(photos).map((facet) => [facet.key, facet.label])),
    [photos],
  );
  const tagFacets = useMemo(() => {
    const scoped = buildTagFacets(tagScopePhotos);
    const scopedKeys = new Set(scoped.map((facet) => facet.key));
    // A selected tag that left the scope stays as a zero-count chip instead of
    // vanishing: the filter is still on, so it must still be switchable off.
    const outOfScopeSelected = selectedTags
      .filter((key) => !scopedKeys.has(key))
      .map((key) => ({ key, label: allTagLabels.get(key) ?? key, count: 0 }));

    return [...outOfScopeSelected, ...scoped];
  }, [allTagLabels, selectedTags, tagScopePhotos]);
  const visibleTagFacets = useMemo(() => {
    if (showAllTags) {
      return tagFacets;
    }

    const topFacets = tagFacets.slice(0, tagChipLimit);
    const topKeys = new Set(topFacets.map((facet) => facet.key));
    // A selected tag stays reachable even when it falls outside the top list;
    // hiding it would leave the filter on with no chip to turn it off.
    return [
      ...tagFacets.filter((facet) => selectedTags.includes(facet.key) && !topKeys.has(facet.key)),
      ...topFacets,
    ];
  }, [selectedTags, showAllTags, tagFacets]);
  const visiblePhotos = useMemo(
    () => tagScopePhotos.filter((photo) => photoMatchesTags(photo, selectedTags)),
    [selectedTags, tagScopePhotos],
  );
  const emptyGridMessage =
    selectedTags.length > 0 || searchTerm.trim()
      ? 'No photos match the current album, tags, or search.'
      : activeAlbumId === allPhotosAlbumId
        ? 'No photos yet.'
        : activeAlbumId === noAlbumFilterId
          ? 'No photos without an album.'
          : 'No photos in this album.';
  const selectedPhotos = useMemo(
    () => visiblePhotos.filter((photo) => selectedPhotoIds.includes(photo.id)),
    [selectedPhotoIds, visiblePhotos],
  );
  const reviewBatch = useMemo(() => {
    if (reviewTargetIds.length === 0) {
      return [];
    }

    const photosById = new Map(photos.map((photo) => [photo.id, photo]));
    return reviewTargetIds
      .map((id) => photosById.get(id))
      .filter((photo): photo is AdminPhoto => Boolean(photo));
  }, [photos, reviewTargetIds]);
  const inReview = reviewBatch.length > 0;
  const reviewPosition = inReview
    ? reviewBatch.findIndex((photo) => photo.id === selectedPhotoId)
    : -1;
  const reviewedCount = reviewBatch.filter((photo) => reviewedPhotoIds.includes(photo.id)).length;
  const hasNextReviewPhoto = reviewPosition >= 0 && reviewPosition < reviewBatch.length - 1;
  const inReviewPhoto = inReview && reviewPosition >= 0;

  function commitSelection(
    nextSelectedIds: string[],
    nextSelectedPhotoId: string,
    nextLastSelectedPhotoId: string | null,
  ) {
    selectedPhotoIdsRef.current = nextSelectedIds;
    selectedPhotoIdRef.current = nextSelectedPhotoId;
    lastSelectedPhotoIdRef.current = nextLastSelectedPhotoId;
    setSelectedPhotoIds(nextSelectedIds);
    setSelectedPhotoId(nextSelectedPhotoId);
    setLastSelectedPhotoId(nextLastSelectedPhotoId);
  }

  useEffect(() => {
    void refresh();
  }, []);

  useEffect(() => {
    selectedPhotoIdsRef.current = selectedPhotoIds;
    selectedPhotoIdRef.current = selectedPhotoId;
    lastSelectedPhotoIdRef.current = lastSelectedPhotoId;
  }, [lastSelectedPhotoId, selectedPhotoId, selectedPhotoIds]);

  const dialogRef = useRef<HTMLElement | null>(null);
  const savingRef = useRef(false);
  savingRef.current = saving;
  useEffect(() => {
    if (!selectedPhotoId) {
      return;
    }

    dialogRef.current?.focus();

    function handleKeyDown(event: globalThis.KeyboardEvent) {
      if (event.key === 'Escape') {
        if (savingRef.current) {
          return;
        }
        event.stopPropagation();
        saveIntentRef.current = 'stay';
        setShowCreateAlbumForm(false);
        setSelectedPhotoId('');
        return;
      }

      if (event.key !== 'Tab') {
        return;
      }

      const dialog = dialogRef.current;
      if (!dialog) {
        return;
      }

      const focusable = Array.from(
        dialog.querySelectorAll<HTMLElement>(
          'button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), a[href], [tabindex]:not([tabindex="-1"])',
        ),
      );
      if (focusable.length === 0) {
        return;
      }

      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      // Focus starts on the dialog container (tabIndex -1), which is not one of the
      // focusables; wrap on both ends so Tab cannot leave the overlay.
      if (!dialog.contains(document.activeElement) || document.activeElement === dialog) {
        event.preventDefault();
        (event.shiftKey ? last : first).focus();
      } else if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    }

    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [selectedPhotoId]);

  // Advancing to the next photo must start at its top, not wherever the previous
  // photo was scrolled to.
  useEffect(() => {
    if (!selectedPhotoId) {
      return;
    }
    dialogRef.current?.scrollTo?.({ top: 0 });
  }, [selectedPhotoId]);

  // index.css puts overflow-x: clip on html and body, so locking body alone does not
  // propagate to the viewport; the document element has to be locked too.
  useEffect(() => {
    if (!selectedPhotoId) {
      return;
    }

    const previousBody = document.body.style.overflow;
    const previousRoot = document.documentElement.style.overflow;
    document.body.style.overflow = 'hidden';
    document.documentElement.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = previousBody;
      document.documentElement.style.overflow = previousRoot;
    };
  }, [selectedPhotoId]);

  const reviewKey = reviewBatch.map((photo) => photo.id).join(',');
  const [appliedReviewKey, setAppliedReviewKey] = useState('');
  if (reviewKey !== appliedReviewKey) {
    setAppliedReviewKey(reviewKey);
    setReviewedPhotoIds([]);
    setBatchAlbumId(bulkMoveUnsetValue);
    if (reviewBatch.length > 0) {
      setSelectedPhotoId(reviewBatch[0].id);
    }
  }

  async function refresh() {
    setLoading(true);
    setError(null);
    try {
      const [albumsData, photosData] = await Promise.all([loadAlbums(), loadPhotos()]);
      setAlbums(albumsData);
      setPhotos(photosData);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load photos');
    } finally {
      setLoading(false);
    }
  }

  function clearSelection() {
    commitSelection([], '', null);
  }

  function selectAllVisible() {
    const visibleIds = visiblePhotos.map((photo) => photo.id);
    commitSelection(visibleIds, '', visibleIds.at(-1) ?? null);
  }

  function getPhotoIndex(photoId: string) {
    return visiblePhotos.findIndex((photo) => photo.id === photoId);
  }

  function handlePhotoActivate(
    photoId: string,
    event?: MouseEvent<HTMLButtonElement> | KeyboardEvent<HTMLButtonElement>,
  ) {
    const isToggleModifier = Boolean(event && (event.ctrlKey || event.metaKey));
    const isRangeModifier = Boolean(event?.shiftKey);
    const currentSelectedIds = selectedPhotoIdsRef.current;
    const currentSelectedPhotoId = selectedPhotoIdRef.current;
    const currentLastSelectedPhotoId = lastSelectedPhotoIdRef.current;

    if (isRangeModifier && currentLastSelectedPhotoId) {
      const startIndex = getPhotoIndex(currentLastSelectedPhotoId);
      const endIndex = getPhotoIndex(photoId);

      if (startIndex !== -1 && endIndex !== -1) {
        const [rangeStart, rangeEnd] =
          startIndex < endIndex ? [startIndex, endIndex] : [endIndex, startIndex];
        const rangeIds = visiblePhotos.slice(rangeStart, rangeEnd + 1).map((photo) => photo.id);
        const nextSelectedIds = Array.from(new Set([...currentSelectedIds, ...rangeIds]));
        commitSelection(
          nextSelectedIds,
          currentSelectedPhotoId && nextSelectedIds.includes(currentSelectedPhotoId)
            ? currentSelectedPhotoId
            : '',
          photoId,
        );
        return;
      }
    } else if (isToggleModifier) {
      const isSelected = currentSelectedIds.includes(photoId);
      const nextSelectedIds = isSelected
        ? currentSelectedIds.filter((id) => id !== photoId)
        : [...currentSelectedIds, photoId];

      commitSelection(
        nextSelectedIds,
        isSelected && currentSelectedPhotoId === photoId ? '' : currentSelectedPhotoId,
        photoId,
      );
      return;
    }

    commitSelection([photoId], photoId, photoId);
  }

  function selectAlbum(albumId: string) {
    setActiveAlbumId(albumId);
    clearSelection();
  }

  function toggleTag(tag: string) {
    setSelectedTags((current) =>
      current.includes(tag) ? current.filter((item) => item !== tag) : [...current, tag],
    );
    // A changed tag scope hides photos; drop the selection so bulk actions
    // never act on something the user can no longer see.
    clearSelection();
  }

  function clearTagFilter() {
    setSelectedTags([]);
    clearSelection();
  }

  function clearTagAndSearch() {
    setSelectedTags([]);
    setSearchTerm('');
    clearSelection();
  }

  function markReviewed(photoIds: string[]) {
    setReviewedPhotoIds((current) => Array.from(new Set([...current, ...photoIds])));
  }

  function dismissMissingReview() {
    setSelectedPhotoId('');
    setMessage(null);
    navigate('/admin/photos', { replace: true });
  }

  function finishReview() {
    saveIntentRef.current = 'stay';
    setSelectedPhotoId('');
    setShowCreateAlbumForm(false);
    setBatchAlbumId(bulkMoveUnsetValue);
    setMessage('Review complete');
    navigate('/admin/photos', { replace: true });
  }

  function goToReviewOffset(offset: number) {
    if (!inReview) {
      return;
    }

    const base = reviewPosition >= 0 ? reviewPosition : offset > 0 ? -1 : 0;
    const nextIndex = Math.min(Math.max(base + offset, 0), reviewBatch.length - 1);
    setSelectedPhotoId(reviewBatch[nextIndex].id);
  }

  function continueReview() {
    const nextUnreviewed = reviewBatch.find((photo) => !reviewedPhotoIds.includes(photo.id));
    const target = nextUnreviewed ?? reviewBatch[0];
    if (target) {
      setSelectedPhotoId(target.id);
    }
  }

  function closeEditor() {
    saveIntentRef.current = 'stay';
    setShowCreateAlbumForm(false);
    setSelectedPhotoId('');
    setMessage(null);
  }

  async function movePhotosToAlbum(
    targets: AdminPhoto[],
    albumId: string | null,
    onProgress?: (done: number, total: number) => void,
  ) {
    const updatedPhotos: AdminPhoto[] = [];
    let done = 0;
    for (const photo of targets) {
      const updated = await updatePhotoAlbum(photo.id, albumId);
      updatedPhotos.push(updated);
      done += 1;
      onProgress?.(done, targets.length);
      // Commit each result before the next request: a failure half-way through a
      // batch must leave the photos already moved showing their new album.
      setPhotos((current) => current.map((item) => (item.id === updated.id ? updated : item)));
      setAlbums((current) =>
        applyAlbumPhotoMove(current, photo.albumId, updated.albumId, updated.id),
      );
    }

    return updatedPhotos;
  }

  async function applyBatchAlbum(albumId: string | null) {
    if (reviewBatch.length === 0) {
      return;
    }

    const targets = [...reviewBatch];
    setSaving(true);
    setError(null);
    setMessage(null);
    setBatchProgress({ done: 0, total: targets.length });
    try {
      const updatedPhotos = await movePhotosToAlbum(targets, albumId, (done, total) =>
        setBatchProgress({ done, total }),
      );
      // Keep the applied album visible in the select instead of resetting it.
      setBatchAlbumId(albumId ?? bulkMoveClearValue);
      const albumName = albums.find((album) => album.id === albumId)?.name;
      const count = updatedPhotos.length;
      setMessage(
        albumId
          ? `Album set to ${albumName ?? 'the selected album'} for ${count} photo${count === 1 ? '' : 's'}`
          : `Album cleared for ${count} photo${count === 1 ? '' : 's'}`,
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Album update failed');
    } finally {
      setBatchProgress(null);
      setSaving(false);
    }
  }

  async function savePhoto(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const intent = saveIntentRef.current;
    saveIntentRef.current = 'stay';
    if (!selectedPhoto) return;

    const form = new FormData(event.currentTarget);
    const payload = {
      fileName: form.get('fileName')?.toString() ?? selectedPhoto.fileName,
      description: form.get('description')?.toString() || null,
      fileSizeBytes: Number(form.get('fileSizeBytes') ?? selectedPhoto.fileSizeBytes),
      contentType: form.get('contentType')?.toString() ?? selectedPhoto.contentType,
      width: Number(form.get('width') ?? selectedPhoto.width),
      height: Number(form.get('height') ?? selectedPhoto.height),
      takenAt: form.get('takenAt')?.toString() ?? selectedPhoto.takenAt,
      albumId: form.get('albumId')?.toString() || null,
      location: form.get('location')?.toString() || null,
      cameraModel: form.get('cameraModel')?.toString() || null,
      tags: (form.get('tags')?.toString() || '')
        .split(',')
        .map((item) => item.trim())
        .filter(Boolean),
    };

    setSaving(true);
    setError(null);
    try {
      const updated = await adminFetch<AdminPhoto>(`/api/photos/${selectedPhoto.id}`, {
        method: 'PUT',
        body: JSON.stringify(payload),
      });
      setPhotos((current) => current.map((photo) => (photo.id === updated.id ? updated : photo)));
      setAlbums((current) =>
        applyAlbumPhotoMove(current, selectedPhoto.albumId, updated.albumId, updated.id),
      );
      setSelectedPhotoId(updated.id);

      if (!inReviewPhoto) {
        setMessage('Photo saved');
        return;
      }

      markReviewed([updated.id]);
      const currentIndex = reviewBatch.findIndex((photo) => photo.id === updated.id);
      const nextPhoto = currentIndex >= 0 ? reviewBatch[currentIndex + 1] : undefined;

      if (intent === 'advance' && nextPhoto) {
        setSelectedPhotoId(nextPhoto.id);
        setMessage(`Saved. Reviewing photo ${currentIndex + 2} of ${reviewBatch.length}`);
      } else if (intent === 'advance') {
        finishReview();
        setMessage('Saved. Review complete.');
      } else {
        setMessage('Photo saved');
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Save failed');
    } finally {
      setSaving(false);
    }
  }

  async function movePhoto(photo: AdminPhoto, albumId: string | null) {
    setSaving(true);
    setError(null);
    try {
      const [updated] = await movePhotosToAlbum([photo], albumId);
      setSelectedPhotoId(updated.id);
      if (inReviewPhoto) {
        markReviewed([updated.id]);
      }
      setMessage('Photo moved');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Move failed');
    } finally {
      setSaving(false);
    }
  }

  async function bulkMove(albumId: string | null) {
    if (selectedPhotos.length === 0) return;
    const photosToMove = [...selectedPhotos];
    setSaving(true);
    setError(null);
    try {
      await movePhotosToAlbum(photosToMove, albumId);
      setMessage(`Moved ${photosToMove.length} photos`);
      clearSelection();
      setBulkMoveAlbumId(bulkMoveUnsetValue);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Bulk move failed');
    } finally {
      setSaving(false);
    }
  }

  async function deleteSelectedPhotos() {
    if (selectedPhotos.length === 0) return;
    const photosToDelete = [...selectedPhotos];
    if (
      !window.confirm(
        `Delete ${photosToDelete.length} photo${photosToDelete.length === 1 ? '' : 's'}?`,
      )
    )
      return;

    setSaving(true);
    setError(null);
    try {
      for (const photo of photosToDelete) {
        await adminFetch(`/api/photos/${photo.id}`, { method: 'DELETE' });
      }

      setPhotos((current) =>
        current.filter((photo) => !photosToDelete.some((item) => item.id === photo.id)),
      );
      setAlbums((current) => applyAlbumPhotoRemoval(current, photosToDelete));
      clearSelection();
      setMessage(`Deleted ${photosToDelete.length} photo${photosToDelete.length === 1 ? '' : 's'}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Bulk delete failed');
    } finally {
      setSaving(false);
    }
  }

  async function createAlbumAndMoveSelection() {
    const name = newAlbumName.trim();
    if (!name) {
      setError('Album name is required');
      return;
    }

    setSaving(true);
    setError(null);
    try {
      const created = await adminFetch<AdminAlbum>('/api/albums', {
        method: 'POST',
        body: JSON.stringify({
          name,
          description: newAlbumDescription.trim() || null,
          isPublished: false,
        }),
      });

      setAlbums((current) => [created, ...current]);
      setActiveAlbumId(created.id);
      setShowCreateAlbumForm(false);
      setNewAlbumName('');
      setNewAlbumDescription('');
      clearSelection();

      if (selectedPhotos.length > 0) {
        const previousAlbums = new Map(selectedPhotos.map((photo) => [photo.id, photo.albumId]));
        const updatedPhotos: AdminPhoto[] = [];
        for (const photo of [...selectedPhotos]) {
          const updated = await updatePhotoAlbum(photo.id, created.id);
          updatedPhotos.push(updated);
        }

        setPhotos((current) =>
          current.map((photo) => updatedPhotos.find((item) => item.id === photo.id) ?? photo),
        );
        setAlbums((current) => {
          const movedPhotosById = new Map(updatedPhotos.map((photo) => [photo.id, photo]));
          const withCreatedAlbum = [created, ...current.filter((album) => album.id !== created.id)];
          return selectedPhotos.reduce((nextAlbums, originalPhoto) => {
            const updated = movedPhotosById.get(originalPhoto.id);
            return updated
              ? applyAlbumPhotoMove(
                  nextAlbums,
                  previousAlbums.get(originalPhoto.id) ?? null,
                  updated.albumId,
                  updated.id,
                )
              : nextAlbums;
          }, withCreatedAlbum);
        });
        setBulkMoveAlbumId(bulkMoveUnsetValue);
        setMessage(
          `Album created and ${updatedPhotos.length} photo${updatedPhotos.length === 1 ? '' : 's'} moved`,
        );
      } else if (selectedPhoto) {
        const updated = await updatePhotoAlbum(selectedPhoto.id, created.id);
        setPhotos((current) => current.map((photo) => (photo.id === updated.id ? updated : photo)));
        setAlbums((current) =>
          applyAlbumPhotoMove(
            [created, ...current.filter((album) => album.id !== created.id)],
            selectedPhoto.albumId,
            updated.albumId,
            updated.id,
          ),
        );
        setSelectedPhotoId(updated.id);
        setMessage(`Album created and ${updated.fileName} moved`);
      } else {
        setMessage(`Album created: ${created.name}`);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Album creation failed');
    } finally {
      setSaving(false);
    }
  }

  return (
    <AdminShell
      title="Photos"
      subtitle={
        <>
          Browse by album first,{' '}
          <span className="hidden md:inline">multi-select with Ctrl/Cmd and Shift, </span>
          <span className="md:hidden">tap a photo to open it, </span>
          and open the editor only when you need it.
        </>
      }
      active="photos"
      stats={{
        albums: albums.length,
        photos: photos.length,
        published: albums.filter((a) => a.isPublished).length,
      }}
      banner={
        inReview && !selectedPhoto ? (
          <ReviewProgressBar
            reviewedCount={reviewedCount}
            total={reviewBatch.length}
            saving={saving}
            onContinue={continueReview}
            onFinish={finishReview}
          />
        ) : reviewTargetIds.length > 0 && loading ? (
          <section
            aria-label="Upload review"
            className="rounded-3xl border border-white/15 bg-white/10 p-4"
          >
            <p className="text-xs text-white/60 uppercase tracking-[0.2em]">Post-upload review</p>
            <p className="text-lg">Loading the uploaded batch…</p>
          </section>
        ) : reviewTargetIds.length > 0 &&
          !loading &&
          reviewBatch.length === 0 &&
          photos.length > 0 &&
          !selectedPhoto ? (
          <section
            aria-label="Upload review"
            className="flex flex-wrap items-center justify-between gap-3 rounded-3xl border border-white/15 bg-white/10 p-4"
          >
            <div>
              <p className="text-xs text-white/60 uppercase tracking-[0.2em]">Post-upload review</p>
              <p className="text-lg">This upload batch is no longer available.</p>
            </div>
            <button
              type="button"
              onClick={dismissMissingReview}
              className="min-h-[44px] rounded-xl bg-white px-4 py-2 font-medium text-black transition hover:bg-white/90"
            >
              Back to all photos
            </button>
          </section>
        ) : null
      }
    >
      {selectedPhoto ? null : <StatusMessage error={error} message={message} />}

      <section className="grid gap-4 xl:grid-cols-[300px_minmax(0,1fr)]">
        <aside className="rounded-3xl border border-white/10 bg-white/5 p-5 space-y-4 xl:sticky xl:top-[calc(140px+env(safe-area-inset-top))] xl:self-start">
          <div className="flex items-center justify-between gap-3">
            <h2 className="text-lg">Albums</h2>
            <button
              type="button"
              className="text-sm text-white/50"
              onClick={refresh}
              disabled={loading || saving}
            >
              Refresh
            </button>
          </div>
          <button
            aria-label="Browse all photos"
            type="button"
            onClick={() => selectAlbum(allPhotosAlbumId)}
            className={`w-full rounded-2xl border px-4 py-3 text-left transition ${activeAlbumId === allPhotosAlbumId ? 'border-white bg-white text-black' : 'border-white/10 bg-black/20 hover:bg-white/5'}`}
          >
            <div className="font-medium">All photos</div>
            <div className="text-sm opacity-70">{photos.length} total</div>
          </button>
          <button
            aria-label="Browse photos with no album"
            type="button"
            onClick={() => selectAlbum(noAlbumFilterId)}
            className={`w-full rounded-2xl border px-4 py-3 text-left transition ${activeAlbumId === noAlbumFilterId ? 'border-white bg-white text-black' : 'border-white/10 bg-black/20 hover:bg-white/5'}`}
          >
            <div className="font-medium">No album</div>
            <div className="text-sm opacity-70">
              {photos.filter((photo) => photo.albumId === null).length} total
            </div>
          </button>
          <div className="space-y-2 max-h-[600px] overflow-auto pr-1">
            {albums.map((album) => (
              <button
                aria-label={`Open album ${album.name}`}
                type="button"
                key={album.id}
                onClick={() => selectAlbum(album.id)}
                className={`w-full rounded-2xl border px-4 py-3 text-left transition ${activeAlbumId === album.id ? 'border-white bg-white text-black' : 'border-white/10 bg-black/20 hover:bg-white/5'}`}
              >
                <div className="flex items-center justify-between gap-3">
                  <div>
                    <div className="font-medium">{album.name}</div>
                    <div className="text-sm opacity-70">
                      {album.photosCount} photo{album.photosCount === 1 ? '' : 's'}
                    </div>
                  </div>
                  <span
                    className={`rounded-full px-2 py-1 text-[11px] uppercase tracking-[0.2em] ${album.isPublished ? 'bg-emerald-500/15 text-emerald-200' : 'bg-white/10 text-white/60'}`}
                  >
                    {album.isPublished ? 'Published' : 'Draft'}
                  </span>
                </div>
              </button>
            ))}
          </div>
        </aside>

        <div className="rounded-3xl border border-white/10 bg-white/5 p-5 space-y-4 min-w-0">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h2 className="text-lg">{activeFilterLabel}</h2>
              <p className="text-sm text-white/50">
                <span aria-live="polite">
                  {visiblePhotos.length} visible photo{visiblePhotos.length === 1 ? '' : 's'}.
                </span>{' '}
                <span className="hidden md:inline">
                  Click to edit, Ctrl/Cmd-click to toggle selection, Shift-click for a range.
                </span>
                <span className="md:hidden">Tap to edit.</span>
              </p>
            </div>
            <input
              aria-label="Search photos"
              value={searchTerm}
              onChange={(event) => {
                setSearchTerm(event.target.value);
                // A new query invalidates the current selection; clearing it here
                // keeps the action bar in step with the filtered grid.
                if (event.target.value) commitSelection([], '', null);
              }}
              placeholder="Search filename, tag, location..."
              className="w-full max-w-sm bg-black/30 border border-white/10 rounded-xl px-3 py-2"
            />
          </div>

          {tagFacets.length > 0 || selectedTags.length > 0 ? (
            <section
              aria-label="Filter by tags"
              className="space-y-3 rounded-2xl border border-white/10 bg-black/20 p-3"
            >
              <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
                <p className="text-xs uppercase tracking-[0.2em] text-white/60">Tags</p>
                <div className="flex flex-wrap items-center gap-2 text-xs text-white/50">
                  <span>
                    {selectedTags.length > 0
                      ? `All ${selectedTags.length} selected tag${selectedTags.length === 1 ? '' : 's'} must match`
                      : 'Select tags to narrow the grid'}
                  </span>
                  {selectedTags.length > 0 ? (
                    <button
                      type="button"
                      onClick={clearTagFilter}
                      className={`min-h-[44px] px-1 text-white/70 underline-offset-2 hover:text-white hover:underline ${focusRing}`}
                    >
                      Clear tags
                    </button>
                  ) : null}
                </div>
              </div>
              <div
                id="tag-filter-chips"
                className="flex gap-2 overflow-x-auto pb-1 md:flex-wrap md:overflow-visible md:pb-0"
              >
                {visibleTagFacets.map((facet) => {
                  const active = selectedTags.includes(facet.key);
                  return (
                    <button
                      key={facet.key}
                      type="button"
                      aria-pressed={active}
                      aria-label={`Filter by tag ${facet.label} (${facet.count})`}
                      onClick={() => toggleTag(facet.key)}
                      className={`inline-flex min-h-[44px] shrink-0 items-center gap-2 rounded-full border px-3 py-1.5 text-sm transition ${focusRing} ${active ? 'border-white bg-white text-black' : 'border-white/10 bg-white/5 text-white/80 hover:bg-white/10'}`}
                    >
                      <span>{facet.label}</span>
                      <span className={active ? 'text-black/55' : 'text-white/55'}>
                        {facet.count}
                      </span>
                    </button>
                  );
                })}
                {tagFacets.length > tagChipLimit ? (
                  <button
                    type="button"
                    aria-expanded={showAllTags}
                    aria-controls="tag-filter-chips"
                    onClick={() => setShowAllTags((current) => !current)}
                    className={`min-h-[44px] shrink-0 rounded-full border border-dashed border-white/15 px-3 py-1.5 text-sm text-white/60 transition hover:bg-white/5 hover:text-white/80 ${focusRing}`}
                  >
                    {showAllTags ? 'Show fewer tags' : `Show all ${tagFacets.length} tags`}
                  </button>
                ) : null}
              </div>
            </section>
          ) : null}

          <div className="flex flex-wrap gap-2 rounded-2xl border border-white/10 bg-black/20 p-3">
            <button
              type="button"
              className="px-3 py-2 rounded-xl border border-white/10 bg-white/5 text-sm"
              onClick={selectAllVisible}
            >
              Select all visible
            </button>
            <button
              type="button"
              className="px-3 py-2 rounded-xl border border-white/10 bg-white/5 text-sm"
              onClick={clearSelection}
            >
              Clear selection
            </button>
            <select
              aria-label="Bulk move destination"
              value={bulkMoveAlbumId}
              onChange={(event) => setBulkMoveAlbumId(event.target.value)}
              className="px-3 py-2 rounded-xl border border-white/10 bg-black/30 text-sm"
            >
              <option value={bulkMoveUnsetValue}>Move selected to...</option>
              <option value={bulkMoveClearValue}>No album</option>
              <option value={bulkMoveCreateValue}>New album...</option>
              {albums.map((album) => (
                <option key={album.id} value={album.id}>
                  {album.name}
                </option>
              ))}
            </select>
            <button
              type="button"
              className="px-3 py-2 rounded-xl border border-white/10 bg-white/5 text-sm disabled:opacity-50"
              disabled={
                selectedPhotos.length === 0 || bulkMoveAlbumId === bulkMoveUnsetValue || saving
              }
              onClick={() => {
                if (bulkMoveAlbumId === bulkMoveCreateValue) {
                  setShowCreateAlbumForm(true);
                  return;
                }

                void bulkMove(bulkMoveAlbumId === bulkMoveClearValue ? null : bulkMoveAlbumId);
              }}
            >
              Bulk move
            </button>
            <button
              type="button"
              className="px-3 py-2 rounded-xl border border-red-500/30 bg-red-500/10 text-red-100 text-sm disabled:opacity-50"
              disabled={selectedPhotos.length === 0 || saving}
              onClick={deleteSelectedPhotos}
            >
              Delete selected
            </button>
            <div className="ml-auto text-sm text-white/50 self-center">
              {selectedPhotoIds.length} selected
            </div>
          </div>

          {showCreateAlbumForm && !selectedPhoto ? (
            <div className="rounded-2xl border border-white/10 bg-black/20 p-4 space-y-3">
              <div className="flex items-center justify-between gap-3">
                <div>
                  <p className="text-sm font-medium">Create album</p>
                  <p className="text-sm text-white/55">
                    Create a draft album and move the current photo or current selection into it.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setShowCreateAlbumForm(false)}
                  className="text-sm text-white/50"
                >
                  Close
                </button>
              </div>
              <div className="grid gap-3 md:grid-cols-[1fr_1fr_auto]">
                <input
                  aria-label="New move album name"
                  value={newAlbumName}
                  onChange={(event) => setNewAlbumName(event.target.value)}
                  placeholder="Album name"
                  className="w-full bg-black/30 border border-white/10 rounded-xl px-3 py-2"
                />
                <input
                  aria-label="New move album description"
                  value={newAlbumDescription}
                  onChange={(event) => setNewAlbumDescription(event.target.value)}
                  placeholder="Description"
                  className="w-full bg-black/30 border border-white/10 rounded-xl px-3 py-2"
                />
                <button
                  type="button"
                  onClick={() => void createAlbumAndMoveSelection()}
                  disabled={saving}
                  className="px-4 py-2 rounded-xl bg-white text-black font-medium hover:bg-white/90 transition disabled:opacity-50"
                >
                  {saving ? 'Working...' : 'Create'}
                </button>
              </div>
            </div>
          ) : null}

          {visiblePhotos.length === 0 ? (
            <div className="space-y-3 rounded-2xl border border-dashed border-white/10 bg-black/20 p-8 text-sm text-white/60">
              <p>{emptyGridMessage}</p>
              {selectedTags.length > 0 || searchTerm.trim() ? (
                <button
                  type="button"
                  onClick={clearTagAndSearch}
                  className={`min-h-[44px] rounded-xl border border-white/10 bg-white/5 px-3 py-2 text-white/80 transition hover:bg-white/10 ${focusRing}`}
                >
                  Clear tags and search
                </button>
              ) : activeAlbumId !== allPhotosAlbumId ? (
                <button
                  type="button"
                  onClick={() => selectAlbum(allPhotosAlbumId)}
                  className={`min-h-[44px] rounded-xl border border-white/10 bg-white/5 px-3 py-2 text-white/80 transition hover:bg-white/10 ${focusRing}`}
                >
                  Show all photos
                </button>
              ) : null}
            </div>
          ) : (
            <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4">
              {visiblePhotos.map((photo) => (
                <button
                  key={photo.id}
                  aria-label={`Open ${photo.fileName}`}
                  type="button"
                  onClick={(event) => handlePhotoActivate(photo.id, event)}
                  className={`group overflow-hidden rounded-3xl border text-left transition ${selectedPhotoId === photo.id ? 'border-white bg-white/10' : 'border-white/10 bg-black/20 hover:bg-white/5'} ${selectedPhotoIds.includes(photo.id) ? 'ring-2 ring-white/60' : ''}`}
                >
                  <div className="relative aspect-[4/3]">
                    <img
                      src={photo.thumbnailUrl ?? photo.url}
                      alt={photo.fileName}
                      className="h-full w-full object-cover bg-black/30 group-hover:scale-[1.02] transition-transform"
                      loading="lazy"
                    />
                    <div className="absolute top-3 left-3 rounded-full bg-black/65 px-2.5 py-1 text-[11px] uppercase tracking-[0.2em] text-white/80">
                      {selectedPhotoIds.includes(photo.id) ? 'Selected' : 'Open'}
                    </div>
                    <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/90 to-transparent p-4">
                      <div className="font-medium text-white truncate">{photo.fileName}</div>
                      <div className="text-white/65 text-sm truncate">
                        {photo.albumName ?? 'No album'}
                      </div>
                    </div>
                  </div>
                </button>
              ))}
            </div>
          )}
        </div>

        {selectedPhoto ? (
          <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm px-4 pb-6 pt-[max(1.5rem,env(safe-area-inset-top))] md:px-8 md:pb-10 md:pt-[max(2.5rem,env(safe-area-inset-top))]">
            <div className="mx-auto flex h-full max-w-7xl items-stretch justify-end">
              <aside
                role="dialog"
                aria-modal="true"
                aria-labelledby="photo-editor-title"
                ref={dialogRef}
                tabIndex={-1}
                style={{ scrollPaddingBottom: '7rem' }}
                className="flex h-full w-full max-w-2xl flex-col overflow-auto overscroll-contain rounded-3xl border border-white/10 bg-[#09090B] p-5 space-y-4 shadow-2xl shadow-black/30 outline-none"
              >
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <h2 id="photo-editor-title" className="text-xl">
                      {inReviewPhoto ? 'Review photo' : 'Edit photo'}
                    </h2>
                    {inReviewPhoto ? (
                      <p className="text-sm text-white/60">
                        Photo {reviewPosition + 1} of {reviewBatch.length} · {reviewedCount}{' '}
                        reviewed
                      </p>
                    ) : null}
                    {inReview && !inReviewPhoto ? (
                      <p className="text-sm text-white/60">Not part of this upload batch</p>
                    ) : null}
                  </div>
                  <button
                    type="button"
                    className="min-h-[44px] px-3 text-sm text-white/50"
                    onClick={closeEditor}
                  >
                    Close
                  </button>
                </div>

                {inReviewPhoto ? (
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      aria-label="Previous photo in review"
                      onClick={() => goToReviewOffset(-1)}
                      disabled={saving || reviewPosition < 1}
                      className="min-h-[44px] rounded-xl border border-white/10 bg-white/5 px-3 py-2 text-sm transition hover:bg-white/10 disabled:opacity-50"
                    >
                      Previous
                    </button>
                    <button
                      type="button"
                      aria-label="Next photo in review"
                      onClick={() => goToReviewOffset(1)}
                      disabled={saving || reviewPosition >= reviewBatch.length - 1}
                      className="min-h-[44px] rounded-xl border border-white/10 bg-white/5 px-3 py-2 text-sm transition hover:bg-white/10 disabled:opacity-50"
                    >
                      Next
                    </button>
                    <button
                      type="button"
                      onClick={finishReview}
                      disabled={saving}
                      className="ml-auto min-h-[44px] rounded-xl border border-white/10 bg-black/20 px-3 py-2 text-sm transition hover:bg-white/5 disabled:opacity-50"
                    >
                      Finish review
                    </button>
                  </div>
                ) : null}

                {inReview && !inReviewPhoto ? (
                  <div className="flex flex-wrap items-center gap-3 rounded-2xl border border-white/10 bg-black/20 p-3">
                    <p className="text-sm text-white/60">
                      Continue with the uploaded batch when you are done here.
                    </p>
                    <button
                      type="button"
                      onClick={continueReview}
                      disabled={saving}
                      className="min-h-[44px] rounded-xl border border-white/10 bg-white/5 px-3 py-2 text-sm transition hover:bg-white/10 disabled:opacity-50"
                    >
                      Back to the batch
                    </button>
                  </div>
                ) : null}

                {inReviewPhoto ? (
                  <div className="rounded-2xl border border-white/10 bg-black/20 p-3 space-y-2">
                    <p className="text-sm font-medium">Album for the uploaded batch</p>
                    <div className="flex flex-wrap gap-2">
                      <select
                        aria-label="Album for the uploaded batch"
                        value={batchAlbumId}
                        onChange={(event) => setBatchAlbumId(event.target.value)}
                        className="min-h-[44px] min-w-0 flex-1 rounded-xl border border-white/10 bg-black/30 px-3 py-2 text-sm"
                      >
                        <option value={bulkMoveUnsetValue}>Choose an album...</option>
                        <option value={bulkMoveClearValue}>No album</option>
                        {albums.map((album) => (
                          <option key={album.id} value={album.id}>
                            {album.name}
                          </option>
                        ))}
                      </select>
                      <button
                        type="button"
                        onClick={() =>
                          void applyBatchAlbum(
                            batchAlbumId === bulkMoveClearValue ? null : batchAlbumId,
                          )
                        }
                        disabled={saving || batchAlbumId === bulkMoveUnsetValue}
                        className="min-h-[44px] rounded-xl border border-white/10 bg-white/5 px-3 py-2 text-sm transition hover:bg-white/10 disabled:opacity-50"
                      >
                        {batchAlbumId === bulkMoveClearValue
                          ? `Clear album for all ${reviewBatch.length}`
                          : `Apply to all ${reviewBatch.length}`}
                      </button>
                    </div>
                    {batchProgress ? (
                      <p className="text-sm text-white/60" role="status">
                        Applying… {batchProgress.done} of {batchProgress.total}
                      </p>
                    ) : null}
                  </div>
                ) : null}
                <img
                  src={selectedPhoto.url}
                  alt={selectedPhoto.fileName}
                  className="w-full rounded-3xl object-cover bg-black/30 aspect-[16/10]"
                />
                <form key={selectedPhoto.id} className="space-y-3" onSubmit={savePhoto}>
                  <label className="block text-sm text-white/70">
                    <span className="mb-1 block">File name</span>
                    <input
                      name="fileName"
                      defaultValue={selectedPhoto.fileName}
                      className="w-full bg-black/30 border border-white/10 rounded-xl px-3 py-2"
                    />
                  </label>
                  <label className="block text-sm text-white/70">
                    <span className="mb-1 block">Description</span>
                    <input
                      name="description"
                      defaultValue={selectedPhoto.description ?? ''}
                      className="w-full bg-black/30 border border-white/10 rounded-xl px-3 py-2"
                    />
                  </label>
                  <label className="block text-sm text-white/70">
                    <span className="mb-1 block">Location</span>
                    <input
                      name="location"
                      defaultValue={selectedPhoto.location ?? ''}
                      className="w-full bg-black/30 border border-white/10 rounded-xl px-3 py-2"
                    />
                  </label>
                  <label className="block text-sm text-white/70">
                    <span className="mb-1 block">Camera model</span>
                    <input
                      name="cameraModel"
                      defaultValue={selectedPhoto.cameraModel ?? ''}
                      className="w-full bg-black/30 border border-white/10 rounded-xl px-3 py-2"
                    />
                  </label>
                  <label className="block text-sm text-white/70">
                    <span className="mb-1 block">Tags</span>
                    <input
                      name="tags"
                      defaultValue={selectedPhoto.tags.join(', ')}
                      className="w-full bg-black/30 border border-white/10 rounded-xl px-3 py-2"
                    />
                  </label>
                  <label className="block text-sm text-white/70">
                    <span className="mb-1 block">Taken at</span>
                    <input
                      name="takenAt"
                      defaultValue={selectedPhoto.takenAt}
                      className="w-full bg-black/30 border border-white/10 rounded-xl px-3 py-2"
                    />
                  </label>
                  <label className="block text-sm text-white/70">
                    <span className="mb-1 block">
                      {inReviewPhoto ? 'Album (this photo only)' : 'Album'}
                    </span>
                    <select
                      key={`album-${selectedPhoto.id}-${selectedPhoto.albumId ?? 'none'}`}
                      name="albumId"
                      defaultValue={selectedPhoto.albumId ?? ''}
                      className="w-full bg-black/30 border border-white/10 rounded-xl px-3 py-2"
                    >
                      <option value="">No album</option>
                      {albums.map((album) => (
                        <option key={album.id} value={album.id}>
                          {album.name}
                        </option>
                      ))}
                    </select>
                  </label>
                  <div className="grid grid-cols-3 gap-2">
                    <label className="block text-sm text-white/70">
                      <span className="mb-1 block">Size bytes</span>
                      <input
                        name="fileSizeBytes"
                        type="number"
                        defaultValue={selectedPhoto.fileSizeBytes}
                        className="w-full bg-black/30 border border-white/10 rounded-xl px-3 py-2"
                      />
                    </label>
                    <label className="block text-sm text-white/70">
                      <span className="mb-1 block">Width</span>
                      <input
                        name="width"
                        type="number"
                        defaultValue={selectedPhoto.width}
                        className="w-full bg-black/30 border border-white/10 rounded-xl px-3 py-2"
                      />
                    </label>
                    <label className="block text-sm text-white/70">
                      <span className="mb-1 block">Height</span>
                      <input
                        name="height"
                        type="number"
                        defaultValue={selectedPhoto.height}
                        className="w-full bg-black/30 border border-white/10 rounded-xl px-3 py-2"
                      />
                    </label>
                  </div>
                  <label className="block text-sm text-white/70">
                    <span className="mb-1 block">Content type</span>
                    <input
                      name="contentType"
                      defaultValue={selectedPhoto.contentType}
                      className="w-full bg-black/30 border border-white/10 rounded-xl px-3 py-2"
                    />
                  </label>
                  {inReviewPhoto ? (
                    <div className="sticky bottom-0 -mx-5 -mb-5 mt-4 space-y-3 border-t border-white/10 bg-[#09090B]/95 px-5 py-4 backdrop-blur">
                      <StatusMessage error={error} message={message} />
                      <div className="flex flex-wrap gap-2">
                        <button
                          type="submit"
                          onClick={() => {
                            saveIntentRef.current = 'stay';
                          }}
                          disabled={saving}
                          className="flex-1 rounded-xl border border-white/10 bg-white/5 px-4 py-2.5 font-medium transition hover:bg-white/10 disabled:opacity-50"
                        >
                          Save
                        </button>
                        <button
                          type="submit"
                          onClick={() => {
                            saveIntentRef.current = 'advance';
                          }}
                          disabled={saving}
                          className="flex-1 rounded-xl bg-white px-4 py-2.5 font-medium text-black transition hover:bg-white/90 disabled:opacity-50"
                        >
                          {hasNextReviewPhoto ? 'Save and next' : 'Save and finish'}
                        </button>
                      </div>
                    </div>
                  ) : (
                    <>
                      <StatusMessage error={error} message={message} />
                      <button
                        disabled={saving}
                        className="w-full px-4 py-2.5 rounded-xl bg-white text-black font-medium hover:bg-white/90 transition disabled:opacity-50"
                      >
                        Save photo
                      </button>
                    </>
                  )}
                </form>

                <div className="rounded-2xl border border-white/10 bg-black/20 p-4 text-sm space-y-1">
                  <p className="text-white/70 uppercase tracking-[0.2em] text-xs">
                    Detected metadata
                  </p>
                  <p>
                    <span className="text-white/50">Taken:</span>{' '}
                    {new Date(selectedPhoto.takenAt).toLocaleString()}
                  </p>
                  <p>
                    <span className="text-white/50">Location:</span>{' '}
                    {selectedPhoto.location ?? 'Not detected'}
                  </p>
                  <p>
                    <span className="text-white/50">Camera:</span>{' '}
                    {selectedPhoto.cameraModel ?? 'Not detected'}
                  </p>
                  <p>
                    <span className="text-white/50">Size:</span> {selectedPhoto.width} ×{' '}
                    {selectedPhoto.height}
                  </p>
                </div>

                {showCreateAlbumForm ? (
                  <div className="rounded-2xl border border-white/10 bg-black/20 p-4 space-y-3">
                    <div className="flex items-center justify-between gap-3">
                      <div>
                        <p className="text-sm font-medium">Create album</p>
                        <p className="text-sm text-white/55">
                          Create a draft album and move the current photo or current selection into
                          it.
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => setShowCreateAlbumForm(false)}
                        className="text-sm text-white/50"
                      >
                        Close
                      </button>
                    </div>
                    <div className="grid gap-3 md:grid-cols-[1fr_1fr_auto]">
                      <input
                        aria-label="New move album name"
                        value={newAlbumName}
                        onChange={(event) => setNewAlbumName(event.target.value)}
                        placeholder="Album name"
                        className="w-full bg-black/30 border border-white/10 rounded-xl px-3 py-2"
                      />
                      <input
                        aria-label="New move album description"
                        value={newAlbumDescription}
                        onChange={(event) => setNewAlbumDescription(event.target.value)}
                        placeholder="Description"
                        className="w-full bg-black/30 border border-white/10 rounded-xl px-3 py-2"
                      />
                      <button
                        type="button"
                        onClick={() => void createAlbumAndMoveSelection()}
                        disabled={saving}
                        className="px-4 py-2 rounded-xl bg-white text-black font-medium hover:bg-white/90 transition disabled:opacity-50"
                      >
                        {saving ? 'Working...' : 'Create'}
                      </button>
                    </div>
                  </div>
                ) : null}

                <div className="flex flex-wrap gap-2">
                  {albums.map((album) => (
                    <button
                      type="button"
                      key={album.id}
                      onClick={() => void movePhoto(selectedPhoto, album.id)}
                      className="px-3 py-2 rounded-xl border border-white/10 bg-white/5 hover:bg-white/10 transition text-sm"
                    >
                      Move to {album.name}
                    </button>
                  ))}
                  <button
                    type="button"
                    onClick={() => void movePhoto(selectedPhoto, null)}
                    className="px-3 py-2 rounded-xl border border-white/10 bg-black/20 hover:bg-white/5 transition text-sm"
                  >
                    Clear album
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowCreateAlbumForm(true)}
                    className="px-3 py-2 rounded-xl border border-white/10 bg-white/5 hover:bg-white/10 transition text-sm"
                  >
                    New album...
                  </button>
                </div>
              </aside>
            </div>
          </div>
        ) : null}
      </section>
    </AdminShell>
  );
}
