import { render, screen, fireEvent } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import SingleAlbumPage from './SingleAlbumPage';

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
    onImageClick,
    imageIndex,
  }: {
    imageSource?: string;
    imageSrcSet?: string;
    imageSizes?: string;
    originalImageUrl?: string;
    imageDescription?: string | null;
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
      />
    </button>
  ),
}));

vi.mock('../components/ImageModal', () => ({
  default: ({
    imageUrl,
    onClose,
    onNext,
    onPrev,
  }: {
    imageUrl: string;
    onClose: () => void;
    onNext?: () => void;
    onPrev?: () => void;
  }) => (
    <div>
      <span>{imageUrl}</span>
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

  it('renders the album title and photos count', () => {
    render(<SingleAlbumPage />);

    expect(screen.getByText('Birds')).toBeInTheDocument();
    expect(screen.getByText('2 photos')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /alpha/i })).toBeInTheDocument();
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

  it('serves grid tiles from the thumbnail variant and the hero from the preview', () => {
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

    expect(screen.getByTestId('source-0')).toHaveAttribute('data-src', `${base}/thumb.webp`);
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

  it('sizes large-album tiles to the native 300 px thumbnail on desktop', () => {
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
});
