import { render, screen, fireEvent } from '@testing-library/react';
import { describe, it, expect, vi } from 'vitest';
import SingleAlbumImage from './SingleAlbumImage';

vi.mock('./ImageModal', () => ({
  default: () => <div>modal</div>,
}));

describe('SingleAlbumImage', () => {
  it('opens the standalone modal when clicked', () => {
    render(<SingleAlbumImage imageSource="/images/test.webp" imageDescription="Test image" />);

    fireEvent.click(screen.getByRole('button', { name: /test image/i }));
    expect(screen.getByText('modal')).toBeInTheDocument();
  });

  it('puts the responsive sources on the image element', () => {
    render(
      <SingleAlbumImage
        imageSource="/thumb.webp"
        imageSrcSet="/thumb.webp 300w, /preview.webp 800w"
        imageSizes="300px"
        imageDescription="Test image"
      />,
    );

    const image = screen.getByRole('img', { name: 'Test image' });
    expect(image).toHaveAttribute('src', '/thumb.webp');
    expect(image).toHaveAttribute('srcSet', '/thumb.webp 300w, /preview.webp 800w');
    expect(image).toHaveAttribute('sizes', '300px');
  });

  it('drops the candidate list when a thumbnail fails so the preview can load', () => {
    render(
      <SingleAlbumImage
        imageSource="/preview.webp"
        imageSrcSet="/thumb.webp 300w, /preview.webp 800w"
        imageSizes="300px"
        imageDescription="Test image"
      />,
    );

    const image = screen.getByRole('img', { name: 'Test image' });
    expect(image).toHaveAttribute('srcSet', '/thumb.webp 300w, /preview.webp 800w');

    fireEvent.error(image);

    expect(image).not.toHaveAttribute('srcSet');
    expect(image).toHaveAttribute('src', '/preview.webp');

    // If the preview also fails, reveal the tile instead of looping.
    fireEvent.error(image);
    expect(image).toHaveClass('opacity-100');
  });

  it('hides the visible caption when no description is provided', () => {
    render(
      <SingleAlbumImage
        imageSource="/images/IMG_7886.jpg"
        imageDescription={null}
        imageIndex={0}
      />,
    );

    expect(screen.getByRole('button', { name: 'View image 1' })).toBeInTheDocument();
    expect(screen.queryByText('IMG_7886.jpg')).not.toBeInTheDocument();
  });

  it('reserves the print tile from the photo dimensions', () => {
    render(
      <SingleAlbumImage
        imageSource="/preview.webp"
        imageDescription="Test image"
        imageWidth={900}
        imageHeight={600}
        variant="print"
      />,
    );

    const frame = screen.getByTestId('album-tile-frame');
    expect(frame).toHaveClass('album-tile-frame');
    expect(frame.style.aspectRatio).toBe('900 / 600');

    const image = screen.getByRole('img', { name: 'Test image' });
    expect(image).toHaveClass('absolute', 'h-full', 'w-full');
    expect(image).toHaveClass('opacity-0');
    expect(image).toHaveClass('motion-reduce:transition-none');
  });

  it('fades the print image in once it has loaded', () => {
    render(
      <SingleAlbumImage
        imageSource="/preview.webp"
        imageDescription="Test image"
        imageWidth={900}
        imageHeight={600}
        variant="print"
      />,
    );

    const image = screen.getByRole('img', { name: 'Test image' });
    fireEvent.load(image);

    expect(image).toHaveClass('opacity-100');
    expect(image).not.toHaveClass('opacity-0');
  });

  it('reveals the print tile when the image fails', () => {
    render(
      <SingleAlbumImage
        imageSource="/missing.webp"
        imageDescription="Test image"
        imageWidth={900}
        imageHeight={600}
        variant="print"
      />,
    );

    const image = screen.getByRole('img', { name: 'Test image' });
    fireEvent.error(image);

    expect(image).toHaveClass('opacity-100');
  });

  it('keeps the natural flow when the photo has no dimensions', () => {
    render(
      <SingleAlbumImage
        imageSource="/preview.webp"
        imageDescription="Test image"
        variant="print"
      />,
    );

    const frame = screen.getByTestId('album-tile-frame');
    expect(frame.style.aspectRatio).toBe('');

    const image = screen.getByRole('img', { name: 'Test image' });
    expect(image).toHaveClass('h-auto', 'w-full');
    expect(image).not.toHaveClass('absolute');
    expect(image).toHaveClass('motion-reduce:transition-none');
  });
});
