import { render, screen, fireEvent } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import SingleAlbumPage from './SingleAlbumPage';

const originalMatchMedia = window.matchMedia;

function setViewport(matches: (query: string) => boolean) {
  window.matchMedia = vi.fn((query: string) => ({
    matches: matches(query),
    media: query,
    onchange: null,
    addListener: vi.fn(),
    removeListener: vi.fn(),
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
    dispatchEvent: vi.fn(),
  })) as unknown as typeof window.matchMedia;
}

function makePhoto(index: number): MockGalleryImage {
  return {
    id: String(index + 1),
    url: `/images/photo-${index + 1}.webp`,
    thumbnailUrl: null,
    caption: `Photo ${index + 1}`,
    blurPlaceholder: `blur-${index + 1}`,
    unitWidth: 1,
    unitHeight: 1,
  };
}

type MockGalleryImage = {
  id: string;
  url: string;
  thumbnailUrl?: string | null;
  caption: string;
  blurPlaceholder: string;
  unitWidth: number;
  unitHeight: number;
  width?: number;
  height?: number;
};

const useImageGalleryMock = vi.hoisted(() => ({
  images: [
    {
      id: '1',
      url: '/images/alpha.webp',
      thumbnailUrl: null as string | null,
      caption: 'Alpha',
      blurPlaceholder: 'blur-1',
      unitWidth: 1,
      unitHeight: 1,
    },
    {
      id: '2',
      url: '/images/bravo.webp',
      thumbnailUrl: null as string | null,
      caption: 'Bravo',
      blurPlaceholder: 'blur-2',
      unitWidth: 1,
      unitHeight: 1,
    },
  ] as MockGalleryImage[],
  loading: false,
  loadingMore: false,
  error: null as string | null,
  hasMore: false,
  totalCount: 2,
  loadMore: vi.fn(),
}));

vi.mock('../hooks/useImageGallery', () => ({
  useImageGallery: () => ({
    images: useImageGalleryMock.images,
    loading: useImageGalleryMock.loading,
    loadingMore: useImageGalleryMock.loadingMore,
    error: useImageGalleryMock.error,
    hasMore: useImageGalleryMock.hasMore,
    totalCount: useImageGalleryMock.totalCount,
    loadMore: useImageGalleryMock.loadMore,
  }),
}));

vi.mock('../components/SingleAlbumImage', () => ({
  default: ({
    imageSource,
    imageSrcSet,
    imageSizes,
    originalImageUrl,
    imageDescription,
    imageWidth,
    imageHeight,
    totalImages,
    onImageClick,
    imageIndex,
  }: {
    imageSource?: string;
    imageSrcSet?: string;
    imageSizes?: string;
    originalImageUrl?: string;
    imageDescription?: string | null;
    imageWidth?: number;
    imageHeight?: number;
    totalImages?: number;
    onImageClick?: (index: number) => void;
    imageIndex?: number;
  }) => (
    <button type="button" onClick={() => onImageClick?.(imageIndex ?? 0)}>
      {imageDescription}
      <span
        data-testid={`source-${imageIndex}`}
        data-src={imageSource}
        data-srcset={imageSrcSet}
        data-sizes={imageSizes}
        data-original={originalImageUrl}
        data-width={imageWidth}
        data-height={imageHeight}
        data-total={totalImages}
      />
    </button>
  ),
}));

vi.mock('../components/ImageModal', () => ({
  default: ({
    imageUrl,
    totalImages,
    onClose,
    onNext,
    onPrev,
  }: {
    imageUrl: string;
    totalImages?: number;
    onClose: () => void;
    onNext?: () => void;
    onPrev?: () => void;
  }) => (
    <div>
      <span>{imageUrl}</span>
      <span data-testid="viewer-total">{totalImages}</span>
      <button onClick={onClose}>close</button>
      <button onClick={onNext}>next</button>
      <button onClick={onPrev}>prev</button>
    </div>
  ),
}));

vi.mock('../components/Footer', () => ({ default: () => <footer>footer</footer> }));

describe('SingleAlbumPage', () => {
  beforeEach(() => {
    window.history.pushState({}, '', '/singleAlbum?album=Birds');
    useImageGalleryMock.loading = false;
    useImageGalleryMock.loadingMore = false;
    useImageGalleryMock.error = null;
    useImageGalleryMock.hasMore = false;
    useImageGalleryMock.totalCount = 2;
    useImageGalleryMock.loadMore.mockReset();
    useImageGalleryMock.images = [
      {
        id: '1',
        url: '/images/alpha.webp',
        thumbnailUrl: null,
        caption: 'Alpha',
        blurPlaceholder: 'blur-1',
        unitWidth: 1,
        unitHeight: 1,
      },
      {
        id: '2',
        url: '/images/bravo.webp',
        thumbnailUrl: null,
        caption: 'Bravo',
        blurPlaceholder: 'blur-2',
        unitWidth: 1,
        unitHeight: 1,
      },
    ];
  });

  afterEach(() => {
    window.matchMedia = originalMatchMedia;
  });

  it('renders the album title and photos count', () => {
    render(<SingleAlbumPage />);

    expect(screen.getByText('Birds')).toBeInTheDocument();
    expect(screen.getByText('2 photos')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /alpha/i })).toBeInTheDocument();
  });

  it('says one photo, not 1 photos, for a single-image album', () => {
    useImageGalleryMock.images = [makePhoto(0)];
    useImageGalleryMock.totalCount = 1;
    render(<SingleAlbumPage />);

    expect(screen.getByText('1 photo')).toBeInTheDocument();
    expect(screen.getByText('1 photograph')).toBeInTheDocument();
  });

  it('opens the modal when an image is clicked', () => {
    render(<SingleAlbumPage />);

    fireEvent.click(screen.getByRole('button', { name: /alpha/i }));

    expect(screen.getByText('/images/alpha.webp')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'close' })).toBeInTheDocument();
  });

  it('navigates between images inside the modal', () => {
    render(<SingleAlbumPage />);

    fireEvent.click(screen.getByRole('button', { name: /alpha/i }));
    fireEvent.click(screen.getByRole('button', { name: 'next' }));

    expect(screen.getByText('/images/bravo.webp')).toBeInTheDocument();
  });

  it('shows the wake-up message while album images are loading', () => {
    useImageGalleryMock.loading = true;
    useImageGalleryMock.images = [];

    render(<SingleAlbumPage />);

    expect(screen.getByText('Loading photographs...')).toBeInTheDocument();
  });

  it('shows progressive loading status for large collections', () => {
    useImageGalleryMock.hasMore = true;
    useImageGalleryMock.totalCount = 30;
    useImageGalleryMock.images = Array.from({ length: 24 }, (_, index) => ({
      id: String(index + 1),
      url: `/images/photo-${index + 1}.webp`,
      thumbnailUrl: null,
      caption: `Photo ${index + 1}`,
      blurPlaceholder: `blur-${index + 1}`,
      unitWidth: 1,
      unitHeight: 1,
    }));

    render(<SingleAlbumPage />);

    expect(screen.getByRole('button', { name: /photo 24/i })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /photo 25/i })).not.toBeInTheDocument();
    expect(
      screen.getByText('Showing 24 of 30 photos. More load as you scroll.'),
    ).toBeInTheDocument();
  });

  it('shows the loading more state while a later page is loading', () => {
    useImageGalleryMock.loadingMore = true;
    useImageGalleryMock.hasMore = true;
    useImageGalleryMock.totalCount = 30;
    useImageGalleryMock.images = Array.from({ length: 24 }, (_, index) => ({
      id: String(index + 1),
      url: `/images/photo-${index + 1}.webp`,
      thumbnailUrl: null,
      caption: `Photo ${index + 1}`,
      blurPlaceholder: `blur-${index + 1}`,
      unitWidth: 1,
      unitHeight: 1,
    }));

    render(<SingleAlbumPage />);

    expect(screen.getByText('Loading more photos...')).toBeInTheDocument();
  });

  it('serves grid tiles from the thumbnail and preview, and the hero from the preview', () => {
    const base = 'https://cdn.example.com/photos/abc123';
    useImageGalleryMock.images = [
      {
        id: '1',
        url: `${base}/full.webp`,
        thumbnailUrl: `${base}/thumb.webp`,
        caption: 'Alpha',
        blurPlaceholder: `${base}/thumb.webp`,
        unitWidth: 1,
        unitHeight: 1,
      },
    ];
    useImageGalleryMock.totalCount = 1;

    render(<SingleAlbumPage />);

    expect(screen.getByTestId('source-0')).toHaveAttribute('data-src', `${base}/preview.webp`);
    expect(screen.getByTestId('source-0')).toHaveAttribute(
      'data-srcset',
      `${base}/thumb.webp 300w, ${base}/preview.webp 800w`,
    );
    expect(screen.getByTestId('source-0')).toHaveAttribute('data-original', `${base}/full.webp`);
    expect(screen.getByTestId('source-0')).toHaveAttribute(
      'data-sizes',
      '(min-width: 640px) 50vw, 100vw',
    );
    expect(screen.getByTestId('album-cover')).toHaveAttribute('src', `${base}/preview.webp`);
    expect(screen.getByTestId('album-cover')).toHaveAttribute(
      'srcSet',
      `${base}/preview.webp 800w, ${base}/full.webp 1920w`,
    );
  });

  it('offers the thumbnail and preview for large-album tiles', () => {
    const first = 'https://cdn.example.com/photos/photo-1';
    useImageGalleryMock.images = Array.from({ length: 12 }, (_, index) => ({
      id: String(index + 1),
      url: `https://cdn.example.com/photos/photo-${index + 1}/full.webp`,
      thumbnailUrl: `https://cdn.example.com/photos/photo-${index + 1}/thumb.webp`,
      caption: `Photo ${index + 1}`,
      blurPlaceholder: `https://cdn.example.com/photos/photo-${index + 1}/thumb.webp`,
      unitWidth: 1,
      unitHeight: 1,
    }));
    useImageGalleryMock.totalCount = 12;

    render(<SingleAlbumPage />);

    expect(screen.getByTestId('source-0')).toHaveAttribute(
      'data-sizes',
      '(min-width: 1024px) and (max-width: 1471px) 300px, (min-width: 1472px) 24vw, (min-width: 640px) 45vw, 90vw',
    );
    expect(screen.getByTestId('source-0')).toHaveAttribute(
      'data-srcset',
      `${first}/thumb.webp 300w, ${first}/preview.webp 800w`,
    );
  });

  it('uses the real portrait widths in the srcset descriptors', () => {
    const base = 'https://cdn.example.com/photos/portrait';
    useImageGalleryMock.images = [
      {
        id: '1',
        url: `${base}/full.webp`,
        thumbnailUrl: `${base}/thumb.webp`,
        caption: 'Portrait',
        blurPlaceholder: `${base}/thumb.webp`,
        unitWidth: 1,
        unitHeight: 1,
        width: 900,
        height: 1200,
      },
    ];
    useImageGalleryMock.totalCount = 1;

    render(<SingleAlbumPage />);

    expect(screen.getByTestId('source-0')).toHaveAttribute(
      'data-srcset',
      `${base}/thumb.webp 225w, ${base}/preview.webp 600w`,
    );
    expect(screen.getByTestId('album-cover')).toHaveAttribute(
      'srcSet',
      `${base}/preview.webp 600w, ${base}/full.webp 900w`,
    );
  });

  it('forwards the photo dimensions so the tile can reserve its box', () => {
    useImageGalleryMock.images = [
      {
        id: '1',
        url: '/photos/portrait/full.webp',
        thumbnailUrl: '/photos/portrait/thumb.webp',
        caption: 'Portrait',
        blurPlaceholder: '/photos/portrait/thumb.webp',
        unitWidth: 1,
        unitHeight: 1,
        width: 900,
        height: 1200,
      },
    ];
    useImageGalleryMock.totalCount = 1;

    render(<SingleAlbumPage />);

    expect(screen.getByTestId('source-0')).toHaveAttribute('data-width', '900');
    expect(screen.getByTestId('source-0')).toHaveAttribute('data-height', '1200');
  });

  it('shows a clear invalid album message for broken album links', () => {
    window.history.pushState({}, '', '/singleAlbum?album=Missing');
    useImageGalleryMock.images = [];
    useImageGalleryMock.totalCount = 0;
    useImageGalleryMock.error = 'Album "Missing" was not found.';

    render(<SingleAlbumPage />);

    expect(screen.getByText('Album not found')).toBeInTheDocument();
    expect(screen.getByText('Album "Missing" was not found.')).toBeInTheDocument();
    expect(screen.getByText('Invalid album link')).toBeInTheDocument();
  });

  it('keeps a two-photo album in two columns on desktop', () => {
    setViewport(() => true);
    useImageGalleryMock.images = [makePhoto(0), makePhoto(1)];
    useImageGalleryMock.totalCount = 2;

    render(<SingleAlbumPage />);

    expect(screen.getAllByTestId('album-column')).toHaveLength(2);
  });

  it('deals a large album into four columns on desktop', () => {
    setViewport(() => true);
    useImageGalleryMock.images = Array.from({ length: 24 }, (_, index) => makePhoto(index));
    useImageGalleryMock.totalCount = 24;

    render(<SingleAlbumPage />);

    expect(screen.getAllByTestId('album-column')).toHaveLength(4);
  });

  it('keeps the same tile nodes when the next page is appended', () => {
    setViewport(() => true);
    const firstPage = Array.from({ length: 24 }, (_, index) => makePhoto(index));
    useImageGalleryMock.images = firstPage;
    useImageGalleryMock.totalCount = 30;

    const { rerender } = render(<SingleAlbumPage />);
    const firstPageTiles = screen.getAllByRole('button', { name: /photo \d+/i });

    useImageGalleryMock.images = [
      ...firstPage,
      ...Array.from({ length: 6 }, (_, index) => makePhoto(24 + index)),
    ];
    rerender(<SingleAlbumPage />);

    firstPageTiles.forEach((tile) => expect(tile.isConnected).toBe(true));
    expect(screen.getAllByTestId('album-column')).toHaveLength(4);
  });

  it('does not insert the skeleton grid while the next page loads', () => {
    useImageGalleryMock.loadingMore = true;
    useImageGalleryMock.hasMore = true;
    useImageGalleryMock.images = Array.from({ length: 24 }, (_, index) => makePhoto(index));
    useImageGalleryMock.totalCount = 30;

    const { container } = render(<SingleAlbumPage />);

    expect(container.querySelector('.animate-pulse')).not.toBeInTheDocument();
    expect(screen.getByRole('status')).toHaveTextContent('Loading more photos...');
  });

  it('shows survivors and a retry when a later page fails', () => {
    useImageGalleryMock.images = Array.from({ length: 24 }, (_, index) => makePhoto(index));
    useImageGalleryMock.totalCount = 30;
    useImageGalleryMock.hasMore = true;
    useImageGalleryMock.error = 'Failed to load gallery';

    render(<SingleAlbumPage />);

    expect(screen.getByText('Could not load the rest of the photos.')).toBeInTheDocument();
    expect(screen.queryByText(/More load as you scroll/)).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
    expect(useImageGalleryMock.loadMore).toHaveBeenCalledTimes(1);
  });

  it('labels the album with the total count, not the loaded page', () => {
    useImageGalleryMock.images = Array.from({ length: 24 }, (_, index) => makePhoto(index));
    useImageGalleryMock.totalCount = 38;

    render(<SingleAlbumPage />);

    expect(screen.getByText('38 photographs')).toBeInTheDocument();
    expect(screen.getByTestId('source-0')).toBeInTheDocument();
  });

  it('renders the skeleton on the same columns as a large album', () => {
    setViewport(() => true);
    useImageGalleryMock.loading = true;
    useImageGalleryMock.images = [];
    useImageGalleryMock.totalCount = 38;

    const { container } = render(<SingleAlbumPage />);

    expect(screen.getAllByTestId('album-column')).toHaveLength(4);
    expect(container.querySelectorAll('.animate-pulse')).toHaveLength(12);
  });

  it('shows an empty state for an album with no photos', () => {
    useImageGalleryMock.images = [];
    useImageGalleryMock.totalCount = 0;

    render(<SingleAlbumPage />);

    expect(screen.getByText('No photographs in this album yet.')).toBeInTheDocument();
  });

  it('opens the lightbox with the album total, not the loaded page', () => {
    useImageGalleryMock.images = Array.from({ length: 24 }, (_, index) => makePhoto(index));
    useImageGalleryMock.totalCount = 38;

    render(<SingleAlbumPage />);
    fireEvent.click(screen.getByRole('button', { name: 'Photo 1' }));

    expect(screen.getByTestId('viewer-total')).toHaveTextContent('38');
    expect(screen.getByTestId('source-0')).toHaveAttribute('data-total', '38');
  });

  it('asks for the next page instead of wrapping at the last loaded photo', () => {
    useImageGalleryMock.images = Array.from({ length: 24 }, (_, index) => makePhoto(index));
    useImageGalleryMock.totalCount = 38;
    useImageGalleryMock.hasMore = true;

    const { rerender } = render(<SingleAlbumPage />);
    fireEvent.click(screen.getByRole('button', { name: 'Photo 24' }));
    fireEvent.click(screen.getByRole('button', { name: 'next' }));

    expect(useImageGalleryMock.loadMore).toHaveBeenCalledTimes(1);
    expect(screen.getByText('/images/photo-24.webp')).toBeInTheDocument();

    useImageGalleryMock.images = Array.from({ length: 30 }, (_, index) => makePhoto(index));
    rerender(<SingleAlbumPage />);

    expect(screen.getByText('/images/photo-25.webp')).toBeInTheDocument();
  });

  it('does not reopen after closing while a page turn is pending', () => {
    useImageGalleryMock.images = Array.from({ length: 24 }, (_, index) => makePhoto(index));
    useImageGalleryMock.totalCount = 38;
    useImageGalleryMock.hasMore = true;

    const { rerender } = render(<SingleAlbumPage />);
    fireEvent.click(screen.getByRole('button', { name: 'Photo 24' }));
    fireEvent.click(screen.getByRole('button', { name: 'next' }));
    fireEvent.click(screen.getByRole('button', { name: 'close' }));

    useImageGalleryMock.images = Array.from({ length: 30 }, (_, index) => makePhoto(index));
    rerender(<SingleAlbumPage />);

    expect(screen.queryByTestId('viewer-total')).not.toBeInTheDocument();
  });

  it('wraps to the first photo when the album is fully loaded', () => {
    useImageGalleryMock.images = [makePhoto(0), makePhoto(1)];
    useImageGalleryMock.totalCount = 2;
    useImageGalleryMock.hasMore = false;

    render(<SingleAlbumPage />);
    fireEvent.click(screen.getByRole('button', { name: 'Photo 2' }));
    fireEvent.click(screen.getByRole('button', { name: 'next' }));

    expect(screen.getByText('/images/photo-1.webp')).toBeInTheDocument();
  });

  it('closes the viewer when the album changes', () => {
    useImageGalleryMock.images = [makePhoto(0), makePhoto(1)];
    useImageGalleryMock.totalCount = 2;

    const { rerender } = render(<SingleAlbumPage />);
    fireEvent.click(screen.getByRole('button', { name: 'Photo 1' }));
    expect(screen.getByTestId('viewer-total')).toBeInTheDocument();

    window.history.pushState({}, '', '/singleAlbum?album=Other');
    rerender(<SingleAlbumPage />);

    expect(screen.queryByTestId('viewer-total')).not.toBeInTheDocument();
  });

  it('prefetches the next page 900 px before the bottom', () => {
    const observedOptions: IntersectionObserverInit[] = [];
    const OriginalObserver = window.IntersectionObserver;
    window.IntersectionObserver = class {
      constructor(_callback: IntersectionObserverCallback, options?: IntersectionObserverInit) {
        if (options) observedOptions.push(options);
      }
      observe() {}
      unobserve() {}
      disconnect() {}
      takeRecords() {
        return [];
      }
    } as unknown as typeof IntersectionObserver;

    try {
      useImageGalleryMock.hasMore = true;
      render(<SingleAlbumPage />);
    } finally {
      window.IntersectionObserver = OriginalObserver;
    }

    expect(observedOptions.some((options) => options.rootMargin === '900px 0px')).toBe(true);
  });
});
