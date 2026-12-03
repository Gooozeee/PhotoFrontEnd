import { useState, useCallback, useEffect, useRef } from 'react';
import { motion, useReducedMotion } from 'framer-motion';
import SingleAlbumImage from '../components/SingleAlbumImage';
import ImageModal from '../components/ImageModal';
import Footer from '../components/Footer';
import { useImageGallery } from '../hooks/useImageGallery';
import { getAlbumGridLayout } from '../utils/getAlbumGridLayout';
import {
  getPreviewImageUrl,
  getThumbImageUrl,
  getVariantSrcSet,
} from '../utils/getPreviewImageUrl';

const SingleAlbumPage = () => {
  const queryParameters = new URLSearchParams(globalThis.location.search);
  const albumName = queryParameters.get('album')?.trim() ?? '';
  const missingAlbumName = albumName.length === 0;

  const {
    albums = [],
    images,
    loading,
    loadingMore,
    error,
    hasMore,
    totalCount,
    loadMore,
    retry,
  } = useImageGallery({
    albumName: albumName || undefined,
    cacheKey: `album-${albumName || 'unknown'}`,
  });

  const [selectedImageIndex, setSelectedImageIndex] = useState<number | null>(null);
  const loadMoreRef = useRef<HTMLDivElement | null>(null);
  const shouldReduceMotion = useReducedMotion();
  const albumSelectionError = missingAlbumName ? 'Album link is missing or invalid.' : error;
  const isAlbumSelectionError = missingAlbumName || Boolean(error?.startsWith('Album'));
  const statusText = loading
    ? 'Loading album photos...'
    : isAlbumSelectionError
      ? 'Invalid album link'
      : error
        ? 'Gallery unavailable right now'
        : `${totalCount || images.length} photos`;

  const album = albums.find((item) => item.name.toLowerCase() === albumName.toLowerCase()) ?? null;
  const cover = album?.coverUrl ?? images[0]?.url ?? null;
  const coverPreview = getPreviewImageUrl(cover) ?? cover;
  const { gridClassName, maxWidthClassName } = getAlbumGridLayout(images.length);
  const selectedImage = selectedImageIndex === null ? null : (images[selectedImageIndex] ?? null);

  useEffect(() => {
    const target = loadMoreRef.current;
    if (!target || !hasMore || loadingMore) {
      return;
    }

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          void loadMore();
        }
      },
      { rootMargin: '300px 0px' },
    );

    observer.observe(target);
    return () => observer.disconnect();
  }, [hasMore, loadMore, loadingMore]);

  const imageCount = images.length;
  // Large albums get four columns on desktop, where a 300 px tile is close to the
  // 300 px thumbnail's native size. Smaller albums use wider tiles and should stay
  // on the 800 px preview so nothing is visibly upscaled.
  const imageSizes =
    imageCount > 10
      ? '(min-width: 1024px) and (max-width: 1471px) 300px, (min-width: 1472px) 24vw, (min-width: 640px) 45vw, 90vw'
      : '(min-width: 640px) 50vw, 100vw';

  const handleImageClick = useCallback(
    (index: number) => {
      setSelectedImageIndex(index);
    },
    [setSelectedImageIndex],
  );

  const handleCloseModal = useCallback(() => {
    setSelectedImageIndex(null);
  }, [setSelectedImageIndex]);

  const handleNext = useCallback(() => {
    setSelectedImageIndex((prev) => {
      if (prev === null) return null;
      return prev < imageCount - 1 ? prev + 1 : 0;
    });
  }, [imageCount, setSelectedImageIndex]);

  const handlePrev = useCallback(() => {
    setSelectedImageIndex((prev) => {
      if (prev === null) return null;
      return prev > 0 ? prev - 1 : imageCount - 1;
    });
  }, [imageCount, setSelectedImageIndex]);

  const renderLoadingGrid = () => (
    <div className={`${gridClassName} ${maxWidthClassName} mx-auto w-full`} aria-hidden="true">
      {Array.from({ length: 12 }, (_, index) => (
        <div
          key={index}
          className="mb-6 break-inside-avoid bg-white p-2 shadow-[0_14px_40px_rgba(18,14,8,0.1)]"
        >
          <div className="aspect-[4/3] animate-pulse bg-black/5" />
        </div>
      ))}
    </div>
  );

  const renderGallery = () => (
    <div className={`${gridClassName} ${maxWidthClassName} mx-auto w-full`}>
      {images.map((img, index) => (
        <motion.div
          key={img.id}
          initial={{ opacity: 0, y: 24 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, margin: '-8% 0px' }}
          transition={{
            duration: shouldReduceMotion ? 0 : 0.5,
            delay: Math.min(index * 0.03, 0.2),
            ease: [0.22, 1, 0.36, 1],
          }}
          className="mb-6 break-inside-avoid"
        >
          <SingleAlbumImage
            imageSource={
              getPreviewImageUrl(img.url) ??
              img.thumbnailUrl ??
              getThumbImageUrl(img.url) ??
              img.url
            }
            imageSrcSet={getVariantSrcSet(img.url, ['preview'], img.width, img.height)}
            imageSizes={imageSizes}
            originalImageUrl={img.url}
            imageDescription={img.caption ?? 'Untitled'}
            imageTags={img.tags}
            imageIndex={index}
            totalImages={images.length}
            onImageClick={handleImageClick}
            blurPlaceholder={img.blurPlaceholder}
            variant="print"
          />
        </motion.div>
      ))}
      {hasMore ? <div ref={loadMoreRef} className="h-12 w-full" /> : null}
    </div>
  );

  return (
    <div className="min-h-screen overflow-x-hidden bg-[#0B0B0C] text-[#E9E2D6]">
      <section className="relative min-h-[72vh] overflow-hidden">
        {coverPreview ? (
          <img
            data-testid="album-cover"
            src={coverPreview}
            srcSet={getVariantSrcSet(cover, ['preview', 'full'])}
            sizes="100vw"
            alt=""
            className="absolute inset-0 h-full w-full object-cover opacity-60"
            decoding="async"
          />
        ) : (
          <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_center,#1a1815_0%,#0B0B0C_70%)]" />
        )}
        <div className="absolute inset-0 bg-gradient-to-t from-[#0B0B0C] via-[#0B0B0C]/45 to-transparent" />
        <div className="relative flex min-h-[72vh] flex-col justify-end px-5 pb-10 pt-32 md:px-10 md:pb-14">
          <div className="flex flex-wrap items-center justify-between gap-4 border-b border-white/15 pb-4 text-xs text-white/45">
            <a href="/" className="transition-colors hover:text-white">
              ← All albums
            </a>
            <span className="tabular-nums">{statusText}</span>
          </div>
          <motion.h1
            className="mt-10 font-display text-[clamp(3rem,9vw,8rem)] leading-[0.85] tracking-[-0.05em] text-white"
            initial={{ opacity: 0, y: 24 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: shouldReduceMotion ? 0 : 0.7, ease: [0.22, 1, 0.36, 1] }}
          >
            {albumName || 'Album'}
          </motion.h1>
          {album?.description ? (
            <motion.p
              className="mt-4 max-w-xl text-sm leading-6 text-white/60"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              transition={{
                duration: shouldReduceMotion ? 0 : 0.6,
                delay: shouldReduceMotion ? 0 : 0.15,
              }}
            >
              {album.description}
            </motion.p>
          ) : null}
        </div>
      </section>

      <section className="bg-[#E9E2D6] px-5 py-16 text-[#0B0B0C] md:px-10 md:py-24">
        <div className="mx-auto max-w-[1600px]">
          <div className="mb-8 flex items-end justify-between gap-6 border-b border-black/10 pb-4">
            <h2 className="font-display text-[clamp(1.8rem,3.5vw,3rem)] leading-none tracking-[-0.04em]">
              Photographs
            </h2>
            <p className="text-xs tabular-nums text-black/45">
              {loading ? 'Loading' : `${images.length} photographs`}
            </p>
          </div>

          {isAlbumSelectionError && images.length === 0 ? (
            <div className="max-w-3xl border-t border-black/15 py-10">
              <p className="font-display text-3xl">Album not found</p>
              <p className="mt-3 text-sm text-black/60">{albumSelectionError}</p>
            </div>
          ) : loading && images.length === 0 ? (
            <div className="space-y-6">
              <div role="status" className="max-w-3xl py-10">
                <p className="text-xs uppercase tracking-[0.3em] text-black/40">Loading</p>
                <p className="mt-4 font-display text-[clamp(1.5rem,3vw,2.2rem)]">
                  Loading photographs...
                </p>
                <p className="mt-3 text-sm text-black/55">
                  The API may need a few seconds to start.
                </p>
              </div>
              {renderLoadingGrid()}
            </div>
          ) : error && images.length === 0 ? (
            <div className="max-w-3xl border-t border-black/15 py-10">
              <p className="font-display text-3xl">Could not load the album.</p>
              <p className="mt-3 text-sm text-black/60">The API may still be waking up.</p>
              <button
                type="button"
                onClick={() => void retry()}
                className="mt-6 cursor-pointer border-b border-black/30 pb-1 font-display text-xl text-black/70 transition-colors hover:border-black hover:text-black focus:outline-none focus-visible:ring-2 focus-visible:ring-[#D9482B] focus-visible:ring-offset-4 focus-visible:ring-offset-[#E9E2D6]"
              >
                Try again
              </button>
            </div>
          ) : (
            <>
              {renderGallery()}
              {loadingMore ? renderLoadingGrid() : null}
              {hasMore ? (
                <p className="mt-6 text-sm text-black/50">
                  Showing {images.length} of {totalCount} photos. More load as you scroll.
                </p>
              ) : null}
              {loadingMore ? (
                <p className="mt-4 text-sm text-black/50">Loading more photos...</p>
              ) : null}
            </>
          )}
        </div>
      </section>

      <Footer />

      {selectedImage && (
        <ImageModal
          imageUrl={selectedImage.url}
          imageIndex={(selectedImageIndex ?? 0) + 1}
          totalImages={images.length}
          caption={selectedImage.caption}
          tags={selectedImage.tags}
          photoId={selectedImage.id}
          onClose={handleCloseModal}
          onNext={handleNext}
          onPrev={handlePrev}
        />
      )}
    </div>
  );
};

export default SingleAlbumPage;
