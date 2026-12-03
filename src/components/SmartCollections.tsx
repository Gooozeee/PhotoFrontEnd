import { useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import { Link } from 'react-router-dom';
import { useSmartCollections } from '../hooks/useSmartCollections';
import { type SmartCollection, type SmartCollectionKind } from '../lib/smartCollections';
import { getPreviewImageUrl, getVariantSrcSet } from '../utils/getPreviewImageUrl';
import { clampCaption } from '../utils/clampCaption';
import ImageModal from './ImageModal';

type CollectionFilter = 'all' | SmartCollectionKind;

const MAX_VISIBLE_COLLECTION_PHOTOS = 60;

const FILTERS: { id: CollectionFilter; label: string }[] = [
  { id: 'all', label: 'All' },
  { id: 'similar', label: 'Similar' },
  { id: 'time', label: 'By date' },
  { id: 'theme', label: 'Tags' },
];

const KIND_LABELS: Record<SmartCollectionKind, string> = {
  similar: 'Similarity',
  time: 'By date',
  theme: 'Saved tag',
};

function coverUrl(collection: SmartCollection): string {
  const photo = collection.cover;
  return (
    getPreviewImageUrl(photo.thumbnailUrl) ??
    photo.thumbnailUrl ??
    getPreviewImageUrl(photo.url) ??
    photo.url
  );
}

function photoCaption(photo: SmartCollection['photos'][number]): string {
  return photo.caption?.trim() || photo.description?.trim() || photo.fileName;
}

export default function SmartCollections() {
  const reduceMotion = Boolean(useReducedMotion());
  const sectionRef = useRef<HTMLElement | null>(null);
  const detailRef = useRef<HTMLDivElement | null>(null);
  const [nearViewport, setNearViewport] = useState(
    () => typeof IntersectionObserver === 'undefined',
  );
  const [filter, setFilter] = useState<CollectionFilter>('all');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [openPhotoIndex, setOpenPhotoIndex] = useState<number | null>(null);

  const { collections, loading, error, hiddenCount, hide, restoreHidden } = useSmartCollections({
    enabled: nearViewport,
  });

  useEffect(() => {
    if (nearViewport) return;
    const node = sectionRef.current;
    if (!node) return;

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          setNearViewport(true);
          observer.disconnect();
        }
      },
      { rootMargin: '400px 0px' },
    );

    observer.observe(node);
    return () => observer.disconnect();
  }, [nearViewport]);

  useEffect(() => {
    if (!selectedId) return;
    detailRef.current?.scrollIntoView?.({
      behavior: reduceMotion ? 'auto' : 'smooth',
      block: 'nearest',
    });
  }, [reduceMotion, selectedId]);

  const filtered = useMemo(
    () =>
      filter === 'all'
        ? collections
        : collections.filter((collection) => collection.kind === filter),
    [collections, filter],
  );
  const selected = collections.find((collection) => collection.id === selectedId) ?? null;
  const selectedPhotos = selected ? selected.photos.slice(0, MAX_VISIBLE_COLLECTION_PHOTOS) : [];
  const selectedPhoto = openPhotoIndex !== null ? (selectedPhotos[openPhotoIndex] ?? null) : null;

  function changeFilter(next: CollectionFilter) {
    setFilter(next);
    setSelectedId(null);
    setOpenPhotoIndex(null);
  }

  function openCollection(collection: SmartCollection) {
    setSelectedId((current) => (current === collection.id ? null : collection.id));
    setOpenPhotoIndex(null);
  }

  function hideCollection(collection: SmartCollection) {
    hide(collection.id);
    if (selectedId === collection.id) {
      setSelectedId(null);
      setOpenPhotoIndex(null);
    }
  }

  function showNextPhoto() {
    if (selectedPhotos.length === 0) return;
    setOpenPhotoIndex((current) =>
      current === null ? null : (current + 1) % selectedPhotos.length,
    );
  }

  function showPreviousPhoto() {
    if (selectedPhotos.length === 0) return;
    setOpenPhotoIndex((current) =>
      current === null ? null : (current - 1 + selectedPhotos.length) % selectedPhotos.length,
    );
  }

  if (nearViewport && !loading && collections.length === 0 && (hiddenCount === 0 || error)) {
    return null;
  }

  const showSkeleton = (!nearViewport || loading) && collections.length === 0;

  return (
    <section
      id="smart-collections"
      ref={sectionRef}
      className="mt-16 scroll-mt-24 border-t border-black/10 pt-8"
    >
      <div className="flex flex-wrap items-end justify-between gap-6">
        <div>
          <p className="text-[11px] uppercase tracking-[0.25em] text-black/40">Smart collections</p>
          <h3 className="mt-3 font-display text-[clamp(1.8rem,3.5vw,3rem)] leading-none tracking-[-0.04em]">
            What the archive already knows.
          </h3>
        </div>
        <p className="max-w-sm text-sm leading-6 text-black/55">
          Suggestions from saved captions and tags, dates and the similarity index. Advisory only —
          no new AI calls.
        </p>
      </div>

      <div className="mt-6 flex flex-wrap items-center justify-between gap-3">
        <div role="group" aria-label="Filter smart collections" className="flex flex-wrap gap-2">
          {FILTERS.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => changeFilter(item.id)}
              aria-pressed={filter === item.id}
              className={`inline-flex min-h-11 cursor-pointer items-center border px-3 py-1.5 text-[10px] uppercase tracking-[0.18em] transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-[#D9482B] focus-visible:ring-offset-2 sm:min-h-0 ${
                filter === item.id
                  ? 'border-black bg-black text-[#E9E2D6]'
                  : 'border-black/15 text-black/60 hover:border-black/40 hover:text-black'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>
        {hiddenCount > 0 ? (
          <button
            type="button"
            onClick={restoreHidden}
            className="inline-flex min-h-11 cursor-pointer items-center text-[10px] uppercase tracking-[0.18em] text-black/50 transition-colors hover:text-black focus:outline-none focus-visible:ring-2 focus-visible:ring-[#D9482B] focus-visible:ring-offset-2 sm:min-h-0"
          >
            Restore hidden ({hiddenCount})
          </button>
        ) : (
          <p className="text-[10px] uppercase tracking-[0.18em] text-black/40">
            Suggestions, not albums
          </p>
        )}
      </div>

      {showSkeleton ? (
        <>
          <p className="sr-only" role="status">
            Building suggestions from the saved archive.
          </p>
          <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-3" aria-hidden="true">
            {Array.from({ length: 3 }, (_, index) => (
              <div key={index} className="border border-black/10 bg-white/40">
                <div className="aspect-[4/3] animate-pulse bg-black/5" />
                <div className="space-y-3 p-4">
                  <div className="h-2 w-16 animate-pulse bg-black/10" />
                  <div className="h-5 w-3/4 animate-pulse bg-black/10" />
                </div>
              </div>
            ))}
          </div>
        </>
      ) : filtered.length === 0 ? (
        <p className="mt-6 max-w-xl text-sm leading-6 text-black/55">
          {collections.length === 0
            ? 'Every suggestion is hidden.'
            : 'No suggestions match this filter right now.'}{' '}
          {hiddenCount > 0 ? 'Restore hidden suggestions to bring them back.' : null}
        </p>
      ) : (
        <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {filtered.map((collection) => {
            const isSelected = selectedId === collection.id;
            return (
              <article
                key={collection.id}
                className={`border bg-white/40 transition-colors ${
                  isSelected ? 'border-black/50' : 'border-black/10 hover:border-black/30'
                }`}
              >
                <button
                  type="button"
                  onClick={() => openCollection(collection)}
                  aria-expanded={isSelected}
                  aria-controls="smart-collection-detail"
                  className="group block w-full cursor-pointer text-left focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#D9482B]"
                >
                  <div className="relative aspect-[4/3] overflow-hidden bg-black/5">
                    <img
                      src={coverUrl(collection)}
                      srcSet={getVariantSrcSet(
                        collection.cover.url,
                        ['thumb', 'preview'],
                        collection.cover.width,
                        collection.cover.height,
                      )}
                      sizes="(min-width: 1024px) 33vw, (min-width: 640px) 50vw, 100vw"
                      alt=""
                      className="h-full w-full object-cover transition-transform duration-700 group-hover:scale-[1.03]"
                      loading="lazy"
                      decoding="async"
                    />
                    <span className="absolute left-3 top-3 bg-[#0B0B0C]/75 px-2 py-1 text-[9px] uppercase tracking-[0.2em] text-[#E9E2D6]">
                      {KIND_LABELS[collection.kind]}
                    </span>
                  </div>
                  <div className="p-4">
                    <h4 className="break-words font-display text-xl leading-tight tracking-[-0.02em]">
                      {collection.title}
                    </h4>
                    <p className="mt-2 line-clamp-2 break-words text-xs leading-5 text-black/60">
                      {collection.reason}
                    </p>
                    <p className="mt-3 break-words text-[10px] uppercase tracking-[0.18em] text-black/45">
                      {collection.photos.length} photographs
                      {collection.albumNames.length > 0
                        ? ` · ${collection.albumNames.slice(0, 2).join(' · ')}`
                        : ''}
                    </p>
                  </div>
                </button>
                <div className="flex items-center justify-between border-t border-black/10 px-4 py-1 text-[10px] uppercase tracking-[0.18em] text-black/55">
                  <button
                    type="button"
                    onClick={() => hideCollection(collection)}
                    className="inline-flex min-h-11 cursor-pointer items-center transition-colors hover:text-black focus:outline-none focus-visible:ring-2 focus-visible:ring-[#D9482B] focus-visible:ring-offset-2 sm:min-h-0"
                  >
                    Hide
                  </button>
                  <button
                    type="button"
                    onClick={() => openCollection(collection)}
                    className="inline-flex min-h-11 cursor-pointer items-center transition-colors hover:text-black focus:outline-none focus-visible:ring-2 focus-visible:ring-[#D9482B] focus-visible:ring-offset-2 sm:min-h-0"
                    aria-label={`${isSelected ? 'Close' : 'View'} ${collection.title}`}
                  >
                    {isSelected ? 'Close' : 'View →'}
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      )}

      <AnimatePresence initial={false}>
        {selected ? (
          <motion.div
            key={selected.id}
            ref={detailRef}
            id="smart-collection-detail"
            role="region"
            aria-label={`${selected.title} photographs`}
            initial={reduceMotion ? false : { opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            exit={reduceMotion ? { opacity: 0 } : { opacity: 0, y: 8 }}
            transition={{ duration: reduceMotion ? 0 : 0.28, ease: [0.22, 1, 0.36, 1] }}
            className="mt-6 scroll-mt-24 border-t border-black/20 pt-5"
          >
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div className="max-w-xl">
                <p className="text-[10px] uppercase tracking-[0.22em] text-black/40">
                  {KIND_LABELS[selected.kind]}
                </p>
                <h4 className="mt-2 break-words font-display text-2xl leading-tight tracking-[-0.02em]">
                  {selected.title}
                </h4>
                <p className="mt-2 break-words text-sm leading-6 text-black/60">
                  {selected.reason}
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setSelectedId(null);
                  setOpenPhotoIndex(null);
                }}
                className="inline-flex min-h-11 cursor-pointer items-center border-b border-black/25 pb-1 text-[10px] uppercase tracking-[0.18em] text-black/60 transition-colors hover:border-black hover:text-black focus:outline-none focus-visible:ring-2 focus-visible:ring-[#D9482B] focus-visible:ring-offset-2 sm:min-h-0"
              >
                Close
              </button>
            </div>

            {selected.albumNames.length > 0 ? (
              <div className="mt-4 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-black/60">
                <span className="text-[10px] uppercase tracking-[0.18em] text-black/40">
                  Albums
                </span>
                {selected.albumNames.map((name) => (
                  <Link
                    key={name}
                    to={`/singleAlbum?album=${encodeURIComponent(name)}`}
                    className="inline-flex min-h-11 items-center border-b border-black/20 transition-colors hover:border-black hover:text-black focus:outline-none focus-visible:ring-2 focus-visible:ring-[#D9482B] focus-visible:ring-offset-2 sm:min-h-0"
                  >
                    {name}
                  </Link>
                ))}
              </div>
            ) : null}

            <div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-4">
              {selectedPhotos.map((photo, index) => (
                <button
                  key={photo.id}
                  type="button"
                  onClick={() => setOpenPhotoIndex(index)}
                  aria-label={`Open ${photoCaption(photo)}`}
                  className="group aspect-[4/3] cursor-pointer overflow-hidden border border-black/10 bg-black/5 p-0 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#D9482B] focus-visible:ring-offset-2"
                >
                  <img
                    src={
                      getPreviewImageUrl(photo.thumbnailUrl) ??
                      photo.thumbnailUrl ??
                      getPreviewImageUrl(photo.url) ??
                      photo.url
                    }
                    srcSet={getVariantSrcSet(
                      photo.url,
                      ['thumb', 'preview'],
                      photo.width,
                      photo.height,
                    )}
                    sizes="(min-width: 1024px) 25vw, (min-width: 640px) 33vw, 50vw"
                    alt={photoCaption(photo)}
                    className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-[1.04]"
                    loading="lazy"
                    decoding="async"
                  />
                </button>
              ))}
            </div>

            {selected.photos.length > selectedPhotos.length ? (
              <p className="mt-3 text-xs leading-5 text-black/55">
                Showing the first {selectedPhotos.length} of {selected.photos.length}. Open an album
                to see the rest.
              </p>
            ) : null}

            {selected.relatedAlbums.length > 0 ? (
              <div className="mt-4 flex flex-wrap items-center gap-x-3 gap-y-1 border-t border-black/10 pt-3 text-xs text-black/60">
                <span className="text-[10px] uppercase tracking-[0.18em] text-black/40">
                  Also nearby
                </span>
                {selected.relatedAlbums.map((album) => (
                  <Link
                    key={album.id}
                    to={`/singleAlbum?album=${encodeURIComponent(album.name)}`}
                    className="inline-flex min-h-11 items-center border-b border-black/20 transition-colors hover:border-black hover:text-black focus:outline-none focus-visible:ring-2 focus-visible:ring-[#D9482B] focus-visible:ring-offset-2 sm:min-h-0"
                  >
                    {album.name}
                  </Link>
                ))}
              </div>
            ) : null}
          </motion.div>
        ) : null}
      </AnimatePresence>

      {selectedPhoto ? (
        <ImageModal
          imageUrl={selectedPhoto.url}
          imageIndex={(openPhotoIndex ?? 0) + 1}
          totalImages={selectedPhotos.length}
          caption={clampCaption(selectedPhoto.caption ?? selectedPhoto.description)}
          tags={selectedPhoto.tags}
          photoId={selectedPhoto.id}
          onClose={() => setOpenPhotoIndex(null)}
          onNext={showNextPhoto}
          onPrev={showPreviousPhoto}
        />
      ) : null}
    </section>
  );
}
