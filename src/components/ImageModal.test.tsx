import { render, screen, fireEvent } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import ImageModal from './ImageModal';
import { clampCaption } from '../utils/clampCaption';

const similarState = vi.hoisted(() => ({
  photos: [
    {
      id: 'sim-1',
      fileName: 'sim.webp',
      albumId: null,
      albumName: null,
      url: 'sim.webp',
      thumbnailUrl: null,
      caption: 'Similar frame',
      description: null,
      rating: 8,
      width: 1200,
      height: 800,
      tags: ['x'],
    },
    {
      id: 'sim-2',
      fileName: 'sim2.webp',
      albumId: null,
      albumName: null,
      url: 'https://cdn.example.com/photos/sim2/full.webp',
      thumbnailUrl: 'https://cdn.example.com/photos/sim2/thumb.webp',
      caption: 'Second similar frame',
      description: null,
      rating: 7,
      width: 1200,
      height: 800,
      tags: ['y'],
    },
  ],
}));

vi.mock('../hooks/useDiscovery', () => ({
  useSimilarPhotos: () => ({
    photos: similarState.photos,
    loading: false,
    error: null,
  }),
}));

vi.mock('react-icons/io5', () => ({
  IoClose: () => <span>close</span>,
  IoChevronBack: () => <span>back</span>,
  IoChevronForward: () => <span>forward</span>,
  IoExpand: () => <span>expand</span>,
  IoContract: () => <span>contract</span>,
}));

describe('ImageModal', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  it('renders the image and close control', () => {
    const onClose = vi.fn();

    render(<ImageModal imageUrl="test.jpg" onClose={onClose} />);

    expect(screen.getByAltText('Full size view')).toBeInTheDocument();
    expect(screen.getByLabelText('Close image')).toBeInTheDocument();
  });

  it('opens on the preview and can open the original', () => {
    const full = 'https://cdn.example.com/photos/abc/full.webp';
    const preview = 'https://cdn.example.com/photos/abc/preview.webp';

    render(<ImageModal imageUrl={full} onClose={() => undefined} />);

    const image = screen.getByAltText('Full size view');
    expect(image).toHaveAttribute('src', preview);

    fireEvent.click(screen.getByRole('button', { name: 'Open the original photo' }));
    expect(screen.getByAltText('Full size view')).toHaveAttribute('src', full);
    fireEvent.click(screen.getByRole('button', { name: 'Show the preview' }));
    expect(screen.getByAltText('Full size view')).toHaveAttribute('src', preview);
  });

  it('accepts a grid preview plus the original separately', () => {
    const full = 'https://cdn.example.com/photos/abc/full.webp';
    const preview = 'https://cdn.example.com/photos/abc/preview.webp';

    render(<ImageModal imageUrl={preview} originalImageUrl={full} onClose={() => undefined} />);

    expect(screen.getByAltText('Full size view')).toHaveAttribute('src', preview);
    fireEvent.click(screen.getByRole('button', { name: 'Open the original photo' }));
    expect(screen.getByAltText('Full size view')).toHaveAttribute('src', full);
  });

  it('opens similar photos on the preview to cap egress', () => {
    const full = 'https://cdn.example.com/photos/abc/full.webp';
    const preview = 'https://cdn.example.com/photos/abc/preview.webp';

    render(<ImageModal imageUrl={full} photoId="p1" totalImages={3} onClose={() => undefined} />);

    expect(screen.getByAltText('Full size view')).toHaveAttribute('src', preview);

    fireEvent.click(screen.getByRole('button', { name: 'View similar photo sim2.webp' }));

    expect(screen.getByAltText('Second similar frame')).toHaveAttribute(
      'src',
      'https://cdn.example.com/photos/sim2/preview.webp',
    );
    expect(screen.getByRole('button', { name: 'Open the original photo' })).toBeInTheDocument();
  });

  it('keeps album navigation on the preview after opening an original', () => {
    const first = 'https://cdn.example.com/photos/a/full.webp';
    const firstPreview = 'https://cdn.example.com/photos/a/preview.webp';
    const second = 'https://cdn.example.com/photos/b/full.webp';
    const secondPreview = 'https://cdn.example.com/photos/b/preview.webp';

    const { rerender } = render(<ImageModal imageUrl={first} onClose={() => undefined} />);

    expect(screen.getByAltText('Full size view')).toHaveAttribute('src', firstPreview);

    fireEvent.click(screen.getByRole('button', { name: 'Open the original photo' }));
    expect(screen.getByAltText('Full size view')).toHaveAttribute('src', first);

    rerender(<ImageModal imageUrl={second} onClose={() => undefined} />);

    expect(screen.getByAltText('Full size view')).toHaveAttribute('src', secondPreview);
  });

  it('falls back to the original once when the preview fails', () => {
    const full = 'https://cdn.example.com/photos/abc/full.webp';
    const preview = 'https://cdn.example.com/photos/abc/preview.webp';

    render(<ImageModal imageUrl={full} onClose={() => undefined} />);

    expect(screen.getByAltText('Full size view')).toHaveAttribute('src', preview);

    fireEvent.error(screen.getByAltText('Full size view'));

    expect(screen.getByAltText('Full size view')).toHaveAttribute('src', full);
  });

  it('falls back to the preview once when the original fails', () => {
    const full = 'https://cdn.example.com/photos/abc/full.webp';
    const preview = 'https://cdn.example.com/photos/abc/preview.webp';

    render(<ImageModal imageUrl={full} onClose={() => undefined} />);

    expect(screen.getByAltText('Full size view')).toHaveAttribute('src', preview);

    fireEvent.click(screen.getByRole('button', { name: 'Open the original photo' }));
    const image = screen.getByAltText('Full size view');
    expect(image).toHaveAttribute('src', full);

    fireEvent.error(image);

    expect(screen.getByAltText('Full size view')).toHaveAttribute('src', preview);
    expect(
      screen.queryByRole('button', { name: 'Open the original photo' }),
    ).not.toBeInTheDocument();
    expect(screen.getByText('Original unavailable')).toBeInTheDocument();

    // A second failure must not bounce back to the known-broken original.
    fireEvent.error(screen.getByAltText('Full size view'));

    expect(screen.getByAltText('Full size view')).toHaveAttribute('src', preview);
  });

  it('calls close when escape is pressed', () => {
    const onClose = vi.fn();

    render(<ImageModal imageUrl="test.jpg" onClose={onClose} />);

    fireEvent.keyDown(document, { key: 'Escape' });
    vi.runAllTimers();
    expect(onClose).toHaveBeenCalled();
  });

  it('consumes Escape so an overlay underneath stays open', () => {
    const onClose = vi.fn();
    const onWindowKeyDown = vi.fn();
    window.addEventListener('keydown', onWindowKeyDown);

    render(<ImageModal imageUrl="test.jpg" onClose={onClose} />);
    fireEvent.keyDown(document, { key: 'Escape' });
    vi.runAllTimers();

    expect(onClose).toHaveBeenCalled();
    expect(onWindowKeyDown).not.toHaveBeenCalled();
    window.removeEventListener('keydown', onWindowKeyDown);
  });

  it('does not advance when Space activates a control', () => {
    const onNext = vi.fn();
    const full = 'https://cdn.example.com/photos/abc/full.webp';

    render(
      <ImageModal
        imageUrl={full}
        totalImages={3}
        onClose={() => undefined}
        onNext={onNext}
        onPrev={() => undefined}
      />,
    );

    fireEvent.keyDown(screen.getByRole('button', { name: 'Open the original photo' }), {
      key: ' ',
    });

    expect(onNext).not.toHaveBeenCalled();
  });

  it('calls next and prev navigation handlers', () => {
    const onClose = vi.fn();
    const onNext = vi.fn();
    const onPrev = vi.fn();

    render(
      <ImageModal
        imageUrl="test.jpg"
        totalImages={3}
        onClose={onClose}
        onNext={onNext}
        onPrev={onPrev}
      />,
    );

    fireEvent.keyDown(document, { key: 'ArrowRight' });
    fireEvent.keyDown(document, { key: 'ArrowLeft' });

    expect(onNext).toHaveBeenCalled();
    expect(onPrev).toHaveBeenCalled();
  });

  it('exposes the zoom as a real button with a pressed state', () => {
    render(<ImageModal imageUrl="/images/test.webp" onClose={() => undefined} />);

    const zoom = screen.getByRole('button', { name: 'Zoom into the photo' });
    expect(zoom).toHaveAttribute('aria-pressed', 'false');

    fireEvent.click(zoom);

    expect(screen.getByRole('button', { name: 'Zoom out of the photo' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
  });

  it('switches to a similar photo and hides the album controls', () => {
    const onClose = vi.fn();
    const onNext = vi.fn();
    const onPrev = vi.fn();

    render(
      <ImageModal
        imageUrl="test.jpg"
        imageIndex={2}
        totalImages={3}
        caption="Original frame"
        photoId="p1"
        onClose={onClose}
        onNext={onNext}
        onPrev={onPrev}
      />,
    );

    expect(screen.getByText('02 / 03')).toBeInTheDocument();
    expect(screen.getByLabelText('Next image')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'View similar photo sim.webp' }));

    expect(screen.getByAltText('Similar frame')).toBeInTheDocument();
    expect(screen.getByText('Photograph')).toBeInTheDocument();
    expect(screen.queryByText('02 / 03')).not.toBeInTheDocument();
    expect(screen.queryByLabelText('Next image')).not.toBeInTheDocument();
    expect(screen.queryByLabelText('Previous image')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'View similar photo sim.webp' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );

    fireEvent.keyDown(document, { key: 'ArrowRight' });
    expect(onNext).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole('button', { name: 'Back to original' }));

    expect(screen.getByAltText('Original frame')).toBeInTheDocument();
    expect(screen.getByText('02 / 03')).toBeInTheDocument();
    expect(screen.getByLabelText('Next image')).toBeInTheDocument();
  });

  it('renders a short caption without internal tags', () => {
    const onClose = vi.fn();

    render(
      <ImageModal
        imageUrl="test.jpg"
        caption="Storm over the Mournes"
        tags={['nature', 'landscape']}
        onClose={onClose}
      />,
    );

    expect(screen.getByText('Storm over the Mournes')).toBeInTheDocument();
    expect(screen.queryByText('nature')).not.toBeInTheDocument();
    expect(screen.queryByText('landscape')).not.toBeInTheDocument();
  });

  describe('clampCaption', () => {
    it('returns null for empty captions', () => {
      expect(clampCaption(null)).toBeNull();
      expect(clampCaption(undefined)).toBeNull();
      expect(clampCaption('   ')).toBeNull();
    });

    it('keeps short captions unchanged', () => {
      expect(clampCaption('Storm over the Mournes')).toBe('Storm over the Mournes');
    });

    it('truncates long captions to the limit with an ellipsis', () => {
      const long = 'A'.repeat(200);
      const result = clampCaption(long);
      expect(result).toBe(`${'A'.repeat(80)}…`);
      expect(result!.length).toBe(81);
    });

    it('does not leave trailing whitespace before the ellipsis', () => {
      const result = clampCaption('a '.repeat(50));
      expect(result!.endsWith('…')).toBe(true);
      expect(result!.endsWith(' …')).toBe(false);
    });
  });

  afterEach(() => {
    vi.useRealTimers();
  });
});
