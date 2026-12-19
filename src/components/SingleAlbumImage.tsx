import { useState, useCallback } from 'react';
import { Link } from 'react-router-dom';
import ImageModal from './ImageModal';
import { motion, useReducedMotion } from 'framer-motion';
import { formatImageCounter } from '../utils/formatImageCounter';

interface Props {
  imageSource: string;
  imageSrcSet?: string;
  imageSizes?: string;
  originalImageUrl?: string;
  imageDescription?: string | null;
  imageTags?: string[];
  imageWidth?: number;
  imageHeight?: number;
  albumName?: string;
  imageIndex?: number;
  totalImages?: number;
  onImageClick?: (index: number) => void;
  blurPlaceholder?: string;
  variant?: 'default' | 'print';
}

const SingleAlbumImage = ({
  imageSource,
  imageSrcSet,
  imageSizes,
  originalImageUrl,
  imageDescription,
  imageTags,
  imageWidth,
  imageHeight,
  albumName,
  imageIndex,
  totalImages,
  onImageClick,
  blurPlaceholder,
  variant = 'default',
}: Props) => {
  const shouldReduceMotion = useReducedMotion();
  const [showModal, setShowModal] = useState(false);
  const [imageLoaded, setImageLoaded] = useState(false);
  const [srcSetFailed, setSrcSetFailed] = useState(false);
  const visibleDescription = imageDescription?.trim() ?? '';
  const fallbackDescription = imageIndex !== undefined ? `image ${imageIndex + 1}` : 'image';
  const accessibleDescription = visibleDescription || fallbackDescription;

  const handleImageLoad = () => {
    setImageLoaded(true);
  };

  // A broken thumbnail must not leave the tile blank: drop the candidate list so
  // the preview in `src` takes over. If there was no candidate list, or the
  // preview also fails, reveal the tile instead of looping.
  const handleImageError = () => {
    if (imageSrcSet && !srcSetFailed) {
      setSrcSetFailed(true);
      return;
    }
    handleImageLoad();
  };

  const containerStyle =
    !imageLoaded && blurPlaceholder
      ? {
          background: blurPlaceholder,
          backgroundSize: 'cover',
          backgroundPosition: 'center',
        }
      : {};

  const handleInteraction = useCallback(
    (e: React.MouseEvent | React.KeyboardEvent) => {
      e.preventDefault();
      e.stopPropagation();
      if (!albumName && !showModal) {
        if (onImageClick && imageIndex !== undefined) {
          onImageClick(imageIndex);
          return;
        }

        setShowModal(true);
      }
    },
    [albumName, showModal, onImageClick, imageIndex],
  );

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter' || e.key === ' ') {
      handleInteraction(e);
    }
  };

  const imageClasses = albumName
    ? 'album-cover-img'
    : `w-full h-auto object-cover block transition-all duration-500 ${imageLoaded ? 'opacity-100' : 'opacity-0'}`;

  const overlayClasses = albumName
    ? 'absolute inset-0 bg-gradient-to-t from-black/50 via-black/10 to-transparent rounded flex flex-col items-center justify-end pb-6 px-4'
    : `absolute inset-0 bg-gradient-to-t from-black/80 via-black/20 to-transparent rounded flex flex-col items-center justify-end pb-6 px-4 transition-all duration-300 ${imageLoaded ? 'opacity-100' : 'opacity-0'}`;

  const hasIntrinsicSize =
    typeof imageWidth === 'number' &&
    typeof imageHeight === 'number' &&
    imageWidth > 0 &&
    imageHeight > 0;
  const frameStyle = hasIntrinsicSize
    ? { aspectRatio: `${imageWidth} / ${imageHeight}` }
    : undefined;
  const printImageClasses = hasIntrinsicSize
    ? `absolute inset-0 h-full w-full object-cover [backface-visibility:hidden] transition-opacity duration-500 motion-reduce:transition-none ${imageLoaded ? 'opacity-100' : 'opacity-0'}`
    : `h-auto w-full object-cover [backface-visibility:hidden] transition-opacity duration-500 motion-reduce:transition-none ${imageLoaded ? 'opacity-100' : 'opacity-0'}`;

  if (variant === 'print') {
    return (
      <button
        type="button"
        onClick={handleInteraction}
        onKeyDown={handleKeyDown}
        aria-label={`View ${accessibleDescription}`}
        className="group block w-full cursor-pointer p-0 text-left focus:outline-none focus-visible:ring-2 focus-visible:ring-[#D9482B] focus-visible:ring-offset-8 focus-visible:ring-offset-[#E9E2D6]"
      >
        <div className="overflow-hidden bg-white p-2 shadow-[0_14px_40px_rgba(18,14,8,0.14)] transition-transform duration-500 group-hover:-translate-y-1 group-focus-visible:-translate-y-1">
          <div
            className="album-tile-frame relative w-full overflow-hidden bg-[#E9E2D6]/60"
            style={frameStyle}
            data-testid="album-tile-frame"
          >
            <img
              src={imageSource}
              srcSet={srcSetFailed ? undefined : imageSrcSet}
              sizes={imageSizes}
              alt={visibleDescription || fallbackDescription}
              onLoad={handleImageLoad}
              onError={handleImageError}
              className={printImageClasses}
              loading="lazy"
              decoding="async"
            />
          </div>
        </div>
        <div className="mt-3 flex items-baseline justify-between gap-3">
          <span className="font-display text-base leading-tight tracking-[-0.01em] text-[#0B0B0C]">
            {visibleDescription || fallbackDescription}
          </span>
          {imageIndex !== undefined && totalImages ? (
            <span className="shrink-0 text-[11px] tabular-nums text-black/60">
              {formatImageCounter(imageIndex + 1, totalImages)}
            </span>
          ) : null}
        </div>
        {showModal && (
          <ImageModal
            imageUrl={imageSource}
            originalImageUrl={originalImageUrl}
            imageIndex={(imageIndex ?? 0) + 1}
            totalImages={totalImages ?? 1}
            caption={visibleDescription}
            tags={imageTags}
            onClose={() => setShowModal(false)}
          />
        )}
      </button>
    );
  }

  if (albumName) {
    return (
      <motion.div
        className="relative cursor-pointer overflow-hidden rounded-lg w-full h-full"
        whileHover={{ scale: 1.02 }}
        transition={{ duration: shouldReduceMotion ? 0 : 0.3 }}
      >
        <Link to={`/singleAlbum?album=${albumName}`} className="block w-full h-full">
          <img
            src={imageSource}
            srcSet={srcSetFailed ? undefined : imageSrcSet}
            sizes={imageSizes}
            alt={visibleDescription}
            onLoad={handleImageLoad}
            onError={handleImageError}
            className={imageClasses}
            loading="lazy"
          />
          <div className={overlayClasses}>
            <span
              className="text-white text-lg font-medium tracking-wide"
              style={{ fontFamily: "'Archivo', sans-serif" }}
            >
              {albumName}
            </span>
          </div>
        </Link>
      </motion.div>
    );
  }

  return (
    <motion.div
      className="relative cursor-pointer overflow-hidden rounded-lg w-full"
      style={containerStyle}
      whileHover={{ scale: 1.02 }}
      transition={{ duration: shouldReduceMotion ? 0 : 0.3 }}
    >
      <button
        className="relative w-full flex items-center justify-center overflow-hidden rounded-lg cursor-pointer p-0 border-none bg-transparent"
        onClick={handleInteraction}
        onKeyDown={handleKeyDown}
        aria-label={`View ${accessibleDescription}`}
      >
        <img
          src={imageSource}
          srcSet={srcSetFailed ? undefined : imageSrcSet}
          sizes={imageSizes}
          alt={visibleDescription}
          onLoad={handleImageLoad}
          onError={handleImageError}
          className={imageClasses}
          loading="lazy"
        />
        <div className={overlayClasses}>
          {visibleDescription ? (
            <span
              className="text-white text-sm font-light tracking-wide"
              style={{ fontFamily: "'Space Grotesk', sans-serif" }}
            >
              {visibleDescription}
            </span>
          ) : null}
        </div>
      </button>
      {showModal && (
        <ImageModal
          imageUrl={imageSource}
          originalImageUrl={originalImageUrl}
          imageIndex={1}
          totalImages={1}
          caption={visibleDescription}
          tags={imageTags}
          onClose={() => setShowModal(false)}
        />
      )}
    </motion.div>
  );
};

export default SingleAlbumImage;
