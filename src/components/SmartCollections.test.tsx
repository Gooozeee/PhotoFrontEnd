import { fireEvent, render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { SmartCollection } from '../lib/smartCollections';
import type { GalleryPhoto } from '../hooks/useImageGallery';
import SmartCollections from './SmartCollections';

const hookState = vi.hoisted(() => ({
  collections: [] as SmartCollection[],
  loading: false,
  error: null as string | null,
  hiddenCount: 0,
  enabled: true,
  hide: vi.fn(),
  restoreHidden: vi.fn(),
}));

vi.mock('../hooks/useSmartCollections', () => ({
  useSmartCollections: () => hookState,
}));

vi.mock('./ImageModal', () => ({
  default: ({
    caption,
    onClose,
    onNext,
  }: {
    caption?: string | null;
    onClose: () => void;
    onNext?: () => void;
  }) => (
    <div>
      <span>lightbox {caption}</span>
      <button type="button" onClick={onClose}>
        close lightbox
      </button>
      <button type="button" onClick={onNext}>
        next lightbox
      </button>
    </div>
  ),
}));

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
    caption: `${id} caption`,
    rating: 7,
    takenAt: '2023-06-01T10:00:00.000Z',
    importedAt: '2023-06-02T10:00:00.000Z',
    location: 'Donegal',
    cameraModel: null,
    tags: ['lighthouse'],
    ...overrides,
  };
}

function collection(overrides: Partial<SmartCollection> = {}): SmartCollection {
  const photos = [photo('a'), photo('b'), photo('c'), photo('d')];
  return {
    id: 'similar:seed',
    kind: 'similar',
    title: 'Harbour Lights',
    reason: 'Frames that sit closest in the visual index.',
    score: 5,
    photos,
    cover: photos[0],
    albumNames: ['Coast', 'Inland'],
    tags: ['lighthouse'],
    relatedAlbums: [
      {
        id: 'album-3',
        name: 'Harbour',
        description: null,
        coverPhotoId: null,
        coverUrl: null,
        coverThumbnailUrl: null,
        isPublished: true,
        photosCount: 8,
      },
    ],
    ...overrides,
  };
}

function renderSection() {
  return render(
    <MemoryRouter>
      <SmartCollections />
    </MemoryRouter>,
  );
}

class ImmediateIntersectionObserver {
  private callback: IntersectionObserverCallback;

  constructor(callback: IntersectionObserverCallback) {
    this.callback = callback;
  }

  observe() {
    this.callback(
      [{ isIntersecting: true } as IntersectionObserverEntry],
      this as unknown as IntersectionObserver,
    );
  }

  unobserve() {}

  disconnect() {}

  takeRecords() {
    return [];
  }
}

describe('SmartCollections', () => {
  beforeEach(() => {
    vi.stubGlobal('IntersectionObserver', ImmediateIntersectionObserver);

    hookState.collections = [
      collection(),
      collection({
        id: 'time:run',
        kind: 'time',
        title: 'Donegal, June 2023',
        reason: '4 photographs taken within 2 days.',
        albumNames: ['Coast'],
        relatedAlbums: [],
      }),
    ];
    hookState.loading = false;
    hookState.error = null;
    hookState.hiddenCount = 0;
    hookState.hide.mockClear();
    hookState.restoreHidden.mockClear();
  });

  it('renders the heading, cards and advisory copy', () => {
    renderSection();

    expect(screen.getByRole('heading', { name: /What the archive already knows/i })).toBeVisible();
    expect(screen.getByText(/Grouped from the archive's own tags/i)).toBeVisible();
    expect(screen.getByRole('heading', { name: 'Harbour Lights' })).toBeVisible();
    expect(screen.getByRole('heading', { name: 'Donegal, June 2023' })).toBeVisible();
    expect(screen.getByRole('button', { name: 'Saved tags' })).toBeVisible();
  });

  it('filters by collection kind', () => {
    renderSection();

    fireEvent.click(screen.getByRole('button', { name: 'By date' }));

    expect(screen.queryByRole('heading', { name: 'Harbour Lights' })).not.toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Donegal, June 2023' })).toBeVisible();
    expect(screen.getByRole('button', { name: 'By date' })).toHaveAttribute('aria-pressed', 'true');
  });

  it('opens a collection inline with its photos, albums and related albums', () => {
    renderSection();

    fireEvent.click(screen.getByRole('button', { name: 'Harbour Lights' }));

    const region = screen.getByRole('region', { name: 'Harbour Lights photographs' });
    expect(within(region).getByText('Coast')).toBeInTheDocument();
    expect(within(region).getByText('Inland')).toBeInTheDocument();
    expect(within(region).getByText('Also nearby')).toBeInTheDocument();
    expect(within(region).getByRole('link', { name: 'Harbour' })).toHaveAttribute(
      'href',
      '/singleAlbum?album=Harbour',
    );
    expect(within(region).getAllByRole('button', { name: /Open .* caption/ })).toHaveLength(4);
  });

  it('moves focus into the panel and back to the card on close', () => {
    renderSection();
    const toggle = screen.getByRole('button', { name: 'Harbour Lights' });
    toggle.focus();

    fireEvent.click(toggle);
    const region = screen.getByRole('region', { name: 'Harbour Lights photographs' });
    expect(document.activeElement).toBe(region);

    fireEvent.click(within(region).getByRole('button', { name: 'Close' }));
    expect(document.activeElement).toBe(toggle);
  });

  it('opens a photo in the lightbox and advances inside the collection', () => {
    renderSection();
    fireEvent.click(screen.getByRole('button', { name: 'Harbour Lights' }));

    fireEvent.click(screen.getByRole('button', { name: 'Open a caption' }));

    expect(screen.getByText('lightbox a caption')).toBeVisible();
    fireEvent.click(screen.getByRole('button', { name: 'next lightbox' }));
    expect(screen.getByText('lightbox b caption')).toBeVisible();
    fireEvent.click(screen.getByRole('button', { name: 'close lightbox' }));
    expect(screen.queryByText(/lightbox .* caption/)).not.toBeInTheDocument();
  });

  it('hides a suggestion through the hook', () => {
    renderSection();

    fireEvent.click(screen.getByRole('button', { name: 'Hide Harbour Lights' }));

    expect(hookState.hide).toHaveBeenCalledWith('similar:seed');
  });

  it('lets the footer strip click through to the card except Hide', () => {
    renderSection();

    const hide = screen.getByRole('button', { name: 'Hide Harbour Lights' });
    expect(hide.parentElement).toHaveClass('pointer-events-none');
    expect(hide).toHaveClass('pointer-events-auto');
  });

  it('keeps aria-controls valid when a collection id contains spaces', () => {
    hookState.collections = [
      collection({ id: 'theme:golden hour', kind: 'theme', title: 'Golden Hour' }),
    ];
    renderSection();
    const toggle = screen.getByRole('button', { name: 'Golden Hour' });

    fireEvent.click(toggle);

    const controls = toggle.getAttribute('aria-controls');
    const region = screen.getByRole('region', { name: 'Golden Hour photographs' });
    expect(controls).toBeTruthy();
    expect(region.id).toBe(controls);
    expect(document.getElementById(controls as string)).toBe(region);
  });

  it('offers to restore hidden suggestions', () => {
    hookState.hiddenCount = 2;
    renderSection();

    expect(screen.getByRole('status')).toHaveTextContent('2 suggestions hidden');
    fireEvent.click(screen.getByRole('button', { name: 'Restore hidden (2)' }));

    expect(hookState.restoreHidden).toHaveBeenCalled();
  });

  it('renders nothing when there is nothing to suggest', () => {
    hookState.collections = [];
    const { container } = renderSection();

    expect(container).toBeEmptyDOMElement();
  });

  it('shows a loading skeleton while the first request is running', () => {
    hookState.collections = [];
    hookState.loading = true;
    renderSection();

    expect(screen.getByRole('heading', { name: /What the archive already knows/i })).toBeVisible();
    expect(screen.getByRole('status')).toHaveTextContent('Building suggestions');
    expect(screen.queryAllByRole('article')).toHaveLength(0);
  });

  it('says so when every suggestion is hidden', () => {
    hookState.collections = [];
    hookState.hiddenCount = 1;
    renderSection();

    expect(screen.getByText(/Every suggestion is hidden/i)).toBeVisible();
  });

  it('renders nothing when the advisory load fails', () => {
    hookState.collections = [];
    hookState.hiddenCount = 2;
    hookState.error = 'Failed to fetch';
    const { container } = renderSection();

    expect(container).toBeEmptyDOMElement();
  });
});
