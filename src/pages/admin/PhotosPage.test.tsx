import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import PhotosPage from './PhotosPage';
import type { AdminAlbum, AdminPhoto } from './types';

const loadAlbumsMock = vi.fn();
const loadPhotosMock = vi.fn();
const adminFetchMock = vi.fn();
const updatePhotoAlbumMock = vi.fn();
updatePhotoAlbumMock.mockImplementation((id: string, albumId: string | null) =>
  adminFetchMock(`/api/photos/${id}`, { method: 'PATCH', body: JSON.stringify({ albumId }) }),
);

vi.mock('./api', () => ({
  loadAlbums: (...args: unknown[]) => loadAlbumsMock(...args),
  loadPhotos: (...args: unknown[]) => loadPhotosMock(...args),
  adminFetch: (...args: unknown[]) => adminFetchMock(...args),
  updatePhotoAlbum: (...args: unknown[]) => updatePhotoAlbumMock(...args),
}));

vi.mock('./AdminShell', () => ({
  AdminShell: ({
    title,
    subtitle,
    banner,
    children,
  }: {
    title?: string;
    subtitle?: React.ReactNode;
    banner?: React.ReactNode;
    children?: React.ReactNode;
  }) => (
    <div>
      <h1>{title}</h1>
      {subtitle}
      {banner}
      {children}
    </div>
  ),
}));

function createAlbums(): AdminAlbum[] {
  return [
    {
      id: 'album-1',
      name: 'Landscapes',
      description: 'Outdoor work',
      coverPhotoId: 'photo-1',
      coverPhotoUrl: '/covers/landscapes.jpg',
      coverThumbnailUrl: '/covers/landscapes-thumb.jpg',
      isPublished: true,
      photosCount: 2,
    },
    {
      id: 'album-2',
      name: 'Cities',
      description: 'Urban work',
      coverPhotoId: 'photo-3',
      coverPhotoUrl: '/covers/cities.jpg',
      coverThumbnailUrl: '/covers/cities-thumb.jpg',
      isPublished: false,
      photosCount: 1,
    },
  ];
}

function createPhotos(): AdminPhoto[] {
  return [
    {
      id: 'photo-1',
      fileName: 'landscape.jpg',
      albumId: 'album-1',
      albumName: 'Landscapes',
      url: '/photos/landscape.jpg',
      thumbnailUrl: '/photos/landscape-thumb.jpg',
      description: 'Mountain range',
      caption: null,
      rating: null,
      contentType: 'image/webp',
      width: 1200,
      height: 800,
      fileSizeBytes: 120,
      takenAt: '2024-01-01T00:00:00Z',
      importedAt: '2024-01-02T00:00:00Z',
      location: 'Mournes',
      cameraModel: 'Sony',
      tags: ['nature'],
    },
    {
      id: 'photo-2',
      fileName: 'waterfall.jpg',
      albumId: 'album-1',
      albumName: 'Landscapes',
      url: '/photos/waterfall.jpg',
      thumbnailUrl: '/photos/waterfall-thumb.jpg',
      description: 'Waterfall',
      caption: null,
      rating: null,
      contentType: 'image/webp',
      width: 900,
      height: 1200,
      fileSizeBytes: 130,
      takenAt: '2024-01-03T00:00:00Z',
      importedAt: '2024-01-04T00:00:00Z',
      location: 'Glenariff',
      cameraModel: 'Sony',
      tags: ['nature'],
    },
    {
      id: 'photo-3',
      fileName: 'city.jpg',
      albumId: 'album-2',
      albumName: 'Cities',
      url: '/photos/city.jpg',
      thumbnailUrl: '/photos/city-thumb.jpg',
      description: 'Street scene',
      caption: null,
      rating: null,
      contentType: 'image/webp',
      width: 1000,
      height: 700,
      fileSizeBytes: 110,
      takenAt: '2024-02-01T00:00:00Z',
      importedAt: '2024-02-02T00:00:00Z',
      location: 'Belfast',
      cameraModel: 'Canon',
      tags: ['urban'],
    },
  ];
}

function renderPhotosPage(initialEntries = ['/admin/photos']) {
  return render(
    <MemoryRouter initialEntries={initialEntries}>
      <Routes>
        <Route path="/admin/photos" element={<PhotosPage />} />
      </Routes>
    </MemoryRouter>,
  );
}

describe('PhotosPage', () => {
  beforeEach(() => {
    loadAlbumsMock.mockReset();
    loadPhotosMock.mockReset();
    adminFetchMock.mockReset();
    vi.restoreAllMocks();

    loadAlbumsMock.mockResolvedValue(createAlbums());
    loadPhotosMock.mockResolvedValue(createPhotos());
  });

  it('starts in browse mode and opens the editor only after clicking a photo', async () => {
    renderPhotosPage();

    expect(await screen.findByRole('button', { name: 'Browse all photos' })).toBeInTheDocument();
    expect(screen.queryByText('Edit photo')).not.toBeInTheDocument();

    fireEvent.click(await screen.findByRole('button', { name: 'Open landscape.jpg' }));

    expect(await screen.findByText('Edit photo')).toBeInTheDocument();
  });

  it('keeps the keyboard hint off the phone copy', async () => {
    renderPhotosPage();

    expect(await screen.findByText(/multi-select with Ctrl\/Cmd and Shift/)).toHaveClass(
      'hidden',
      'md:inline',
    );
    expect(screen.getByText(/tap a photo to open it/)).toHaveClass('md:hidden');
  });

  it('shows album-first navigation and filters the grid by album', async () => {
    renderPhotosPage();

    expect(
      await screen.findByRole('button', { name: 'Open album Landscapes' }),
    ).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Open album Cities' }));

    expect(screen.getByRole('button', { name: 'Open city.jpg' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Open landscape.jpg' })).not.toBeInTheDocument();
    expect(screen.getByText(/Ctrl\/Cmd-click to toggle selection/)).toHaveClass(
      'hidden',
      'md:inline',
    );
    expect(screen.getByText('Tap to edit.')).toHaveClass('md:hidden');
  });

  it('saves the selected photo metadata', async () => {
    renderPhotosPage();

    fireEvent.click(await screen.findByRole('button', { name: 'Open landscape.jpg' }));

    adminFetchMock.mockResolvedValue({ ...createPhotos()[0], fileName: 'mountain-edited.jpg' });

    const saveButton = screen.getByRole('button', { name: 'Save photo' });
    const form = saveButton.closest('form');
    const fileNameInput = form?.querySelector('input[name="fileName"]') as HTMLInputElement;

    fireEvent.change(fileNameInput, { target: { value: 'mountain-edited.jpg' } });
    fireEvent.submit(form!);

    await waitFor(() => {
      expect(adminFetchMock).toHaveBeenCalledTimes(1);
    });

    const [path, init] = adminFetchMock.mock.calls[0];
    expect(path).toBe('/api/photos/photo-1');
    expect(init.method).toBe('PUT');
    expect(JSON.parse(String(init.body))).toMatchObject({
      fileName: 'mountain-edited.jpg',
      albumId: 'album-1',
    });
    expect(await screen.findByText('Photo saved')).toBeInTheDocument();
  });

  it('supports ctrl-click multi-selection and bulk clear album', async () => {
    adminFetchMock.mockImplementation((path: string) => {
      if (path === '/api/photos/photo-1') {
        return Promise.resolve({ ...createPhotos()[0], albumId: null, albumName: null });
      }

      if (path === '/api/photos/photo-2') {
        return Promise.resolve({ ...createPhotos()[1], albumId: null, albumName: null });
      }

      return Promise.resolve(undefined);
    });

    renderPhotosPage();

    const firstPhoto = await screen.findByRole('button', { name: 'Open landscape.jpg' });
    const secondPhoto = screen.getByRole('button', { name: 'Open waterfall.jpg' });

    fireEvent.click(firstPhoto, { ctrlKey: true });
    fireEvent.click(secondPhoto, { ctrlKey: true });

    expect(screen.getByText('2 selected')).toBeInTheDocument();

    await act(async () => {
      fireEvent.change(screen.getByRole('combobox', { name: 'Bulk move destination' }), {
        target: { value: '__clear__' },
      });
      fireEvent.click(screen.getByRole('button', { name: 'Bulk move' }));
    });

    await waitFor(() => {
      expect(adminFetchMock).toHaveBeenCalledTimes(2);
    });

    const [, init] = adminFetchMock.mock.calls[0];
    expect(JSON.parse(String(init.body))).toMatchObject({ albumId: null });
    // The move went through the album-only patch helper, not a full-record PUT.
    expect(updatePhotoAlbumMock).toHaveBeenCalledWith('photo-1', null);
  });

  it('updates album counts immediately after a bulk move', async () => {
    adminFetchMock.mockResolvedValueOnce({
      ...createPhotos()[0],
      albumId: 'album-2',
      albumName: 'Cities',
    });
    adminFetchMock.mockResolvedValueOnce({
      ...createPhotos()[1],
      albumId: 'album-2',
      albumName: 'Cities',
    });

    renderPhotosPage();

    fireEvent.click(await screen.findByRole('button', { name: 'Open landscape.jpg' }), {
      ctrlKey: true,
    });
    fireEvent.click(screen.getByRole('button', { name: 'Open waterfall.jpg' }), { ctrlKey: true });

    fireEvent.change(screen.getByRole('combobox', { name: 'Bulk move destination' }), {
      target: { value: 'album-2' },
    });

    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Bulk move' }));
    });

    await waitFor(() => {
      expect(screen.getByRole('button', { name: 'Open album Landscapes' })).toHaveTextContent(
        '0 photos',
      );
      expect(screen.getByRole('button', { name: 'Open album Cities' })).toHaveTextContent(
        '3 photos',
      );
    });
  });

  it('filters photos that are not in any album', async () => {
    loadPhotosMock.mockResolvedValue([
      ...createPhotos(),
      {
        id: 'photo-4',
        fileName: 'loose.jpg',
        albumId: null,
        albumName: null,
        url: '/photos/loose.jpg',
        thumbnailUrl: '/photos/loose-thumb.jpg',
        description: 'Loose photo',
        caption: null,
        rating: null,
        contentType: 'image/webp',
        width: 1000,
        height: 700,
        fileSizeBytes: 110,
        takenAt: '2024-02-01T00:00:00Z',
        importedAt: '2024-02-02T00:00:00Z',
        location: 'Belfast',
        cameraModel: 'Canon',
        tags: ['urban'],
      },
    ]);

    renderPhotosPage();

    fireEvent.click(await screen.findByRole('button', { name: 'Browse photos with no album' }));

    expect(screen.getByRole('heading', { name: 'No album' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Open loose.jpg' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Open landscape.jpg' })).not.toBeInTheDocument();
  });

  it('can create a new album and move the selected photos into it', async () => {
    const user = userEvent.setup();
    adminFetchMock
      .mockResolvedValueOnce({
        id: 'album-3',
        name: 'Birds',
        description: 'Birding',
        coverPhotoId: null,
        coverPhotoUrl: null,
        coverThumbnailUrl: null,
        isPublished: false,
        photosCount: 0,
      })
      .mockResolvedValueOnce({ ...createPhotos()[0], albumId: 'album-3', albumName: 'Birds' })
      .mockResolvedValueOnce({ ...createPhotos()[1], albumId: 'album-3', albumName: 'Birds' });

    renderPhotosPage();

    fireEvent.click(await screen.findByRole('button', { name: 'Open landscape.jpg' }), {
      ctrlKey: true,
    });
    fireEvent.click(screen.getByRole('button', { name: 'Open waterfall.jpg' }), { ctrlKey: true });

    fireEvent.change(screen.getByRole('combobox', { name: 'Bulk move destination' }), {
      target: { value: '__create__' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Bulk move' }));

    expect(screen.queryByText('Edit photo')).not.toBeInTheDocument();

    await user.type(screen.getByLabelText('New move album name'), 'Birds');
    await user.type(screen.getByLabelText('New move album description'), 'Birding');
    await user.click(screen.getByRole('button', { name: 'Create' }));

    await waitFor(() => {
      expect(adminFetchMock).toHaveBeenCalledTimes(3);
    });

    expect(await screen.findByText('Album created and 2 photos moved')).toBeInTheDocument();
  });

  it('supports shift-click range selection', async () => {
    renderPhotosPage();

    const firstPhoto = await screen.findByRole('button', { name: 'Open landscape.jpg' });
    const secondPhoto = screen.getByRole('button', { name: 'Open waterfall.jpg' });

    fireEvent.click(firstPhoto);
    fireEvent.click(secondPhoto, { shiftKey: true });

    expect(screen.getByText('2 selected')).toBeInTheDocument();
  });

  it('deletes the selected photos in bulk', async () => {
    vi.spyOn(window, 'confirm').mockReturnValue(true);
    adminFetchMock.mockResolvedValue(undefined);

    renderPhotosPage();

    fireEvent.click(await screen.findByRole('button', { name: 'Open landscape.jpg' }), {
      ctrlKey: true,
    });
    fireEvent.click(screen.getByRole('button', { name: 'Open waterfall.jpg' }), { ctrlKey: true });
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Delete selected' }));
    });

    await waitFor(() => {
      expect(adminFetchMock).toHaveBeenCalledWith('/api/photos/photo-1', { method: 'DELETE' });
      expect(adminFetchMock).toHaveBeenCalledWith('/api/photos/photo-2', { method: 'DELETE' });
    });

    expect(await screen.findByText('Deleted 2 photos')).toBeInTheDocument();
  });

  it('clears hidden selection when the search scope changes', async () => {
    renderPhotosPage();

    fireEvent.click(await screen.findByRole('button', { name: 'Open landscape.jpg' }), {
      ctrlKey: true,
    });
    fireEvent.click(screen.getByRole('button', { name: 'Open waterfall.jpg' }), { ctrlKey: true });

    expect(screen.getByText('2 selected')).toBeInTheDocument();

    fireEvent.change(screen.getByRole('textbox', { name: 'Search photos' }), {
      target: { value: 'city' },
    });

    expect(screen.getByText('0 selected')).toBeInTheDocument();
  });

  it('opens the first reviewed photo from the query string', async () => {
    renderPhotosPage(['/admin/photos?review=photo-2,photo-1']);

    expect(await screen.findByText('Review photo')).toBeInTheDocument();
    expect(await screen.findByText('Photo 1 of 2 · 0 reviewed')).toBeInTheDocument();
    expect(await screen.findByRole('textbox', { name: 'File name' })).toHaveValue('waterfall.jpg');
    expect(screen.queryByText('This upload batch is no longer available.')).not.toBeInTheDocument();
  });

  it('walks the uploaded batch with next and previous', async () => {
    renderPhotosPage(['/admin/photos?review=photo-2,photo-1']);

    expect(await screen.findByRole('button', { name: 'Previous photo in review' })).toBeDisabled();
    expect(screen.getByRole('textbox', { name: 'File name' })).toHaveValue('waterfall.jpg');

    fireEvent.click(screen.getByRole('button', { name: 'Next photo in review' }));

    expect(screen.getByRole('textbox', { name: 'File name' })).toHaveValue('landscape.jpg');
    expect(screen.getByText('Photo 2 of 2 · 0 reviewed')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Next photo in review' })).toBeDisabled();

    fireEvent.click(screen.getByRole('button', { name: 'Previous photo in review' }));

    expect(screen.getByRole('textbox', { name: 'File name' })).toHaveValue('waterfall.jpg');
    expect(screen.getByText('Photo 1 of 2 · 0 reviewed')).toBeInTheDocument();
  });

  it('saves the metadata and advances to the next photo in the batch', async () => {
    renderPhotosPage(['/admin/photos?review=photo-2,photo-1']);

    adminFetchMock.mockResolvedValue({
      ...createPhotos()[1],
      description: 'Long exposure',
      tags: ['water'],
      albumId: 'album-2',
      albumName: 'Cities',
    });

    fireEvent.change(await screen.findByLabelText('Description'), {
      target: { value: 'Long exposure' },
    });
    fireEvent.change(screen.getByLabelText('Tags'), { target: { value: 'water, long-exposure' } });
    fireEvent.change(screen.getByLabelText('Album (this photo only)'), {
      target: { value: 'album-2' },
    });

    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Save and next' }));
    });

    await waitFor(() => {
      expect(adminFetchMock).toHaveBeenCalledTimes(1);
    });
    const [path, init] = adminFetchMock.mock.calls[0];
    expect(path).toBe('/api/photos/photo-2');
    expect(JSON.parse(String(init.body))).toMatchObject({
      description: 'Long exposure',
      tags: ['water', 'long-exposure'],
      albumId: 'album-2',
    });

    expect(await screen.findByRole('textbox', { name: 'File name' })).toHaveValue('landscape.jpg');
    expect(screen.getByText('Photo 2 of 2 · 1 reviewed')).toBeInTheDocument();
    expect(screen.getByText('Saved. Reviewing photo 2 of 2')).toBeInTheDocument();
  });

  it('assigns one album to every photo in the uploaded batch', async () => {
    adminFetchMock.mockImplementation((path: string) => {
      const photo = createPhotos().find((item) => path.endsWith(item.id));
      return Promise.resolve({ ...photo, albumId: 'album-2', albumName: 'Cities' });
    });
    renderPhotosPage(['/admin/photos?review=photo-2,photo-1']);

    fireEvent.change(
      await screen.findByRole('combobox', { name: 'Album for the uploaded batch' }),
      {
        target: { value: 'album-2' },
      },
    );

    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Apply to all 2' }));
    });

    await waitFor(() => {
      expect(adminFetchMock).toHaveBeenCalledTimes(2);
    });
    expect(adminFetchMock).toHaveBeenCalledWith('/api/photos/photo-2', expect.any(Object));
    expect(adminFetchMock).toHaveBeenCalledWith('/api/photos/photo-1', expect.any(Object));
    expect(await screen.findByText('Album set to Cities for 2 photos')).toBeInTheDocument();
    // A batch album is album cleanup, not a review: descriptions and tags are still open.
    expect(screen.getByText('Photo 1 of 2 · 0 reviewed')).toBeInTheDocument();
  });

  it('keeps the batch album when the open photo is saved afterwards', async () => {
    adminFetchMock.mockImplementation((path: string) => {
      const photo = createPhotos().find((item) => path.endsWith(item.id));
      return Promise.resolve({ ...photo, albumId: 'album-2', albumName: 'Cities' });
    });
    renderPhotosPage(['/admin/photos?review=photo-2,photo-1']);

    fireEvent.change(
      await screen.findByRole('combobox', { name: 'Album for the uploaded batch' }),
      {
        target: { value: 'album-2' },
      },
    );
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Apply to all 2' }));
    });
    await screen.findByText('Album set to Cities for 2 photos');

    // The editor's own Album select has to follow the batch apply, otherwise the
    // next Save re-sends the old album and undoes it for this photo.
    expect(screen.getByLabelText('Album (this photo only)')).toHaveValue('album-2');

    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Save' }));
    });

    await waitFor(() => {
      expect(adminFetchMock).toHaveBeenCalledTimes(3);
    });
    const [savePath, saveInit] = adminFetchMock.mock.calls[2];
    expect(savePath).toBe('/api/photos/photo-2');
    expect(JSON.parse(String(saveInit.body))).toMatchObject({ albumId: 'album-2' });
  });

  it('keeps the photos already moved when a batch album fails half-way', async () => {
    adminFetchMock
      .mockResolvedValueOnce({ ...createPhotos()[1], albumId: 'album-2', albumName: 'Cities' })
      .mockRejectedValueOnce(new Error('Request failed with 500'));
    renderPhotosPage(['/admin/photos?review=photo-2,photo-1']);

    fireEvent.change(
      await screen.findByRole('combobox', { name: 'Album for the uploaded batch' }),
      {
        target: { value: 'album-2' },
      },
    );
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Apply to all 2' }));
    });

    expect(await screen.findByText('Request failed with 500')).toBeInTheDocument();
    // photo-2 moved before the failure, so the album counts must show it moved.
    expect(screen.getByRole('button', { name: 'Open album Landscapes' })).toHaveTextContent(
      '1 photo',
    );
    expect(screen.getByRole('button', { name: 'Open album Cities' })).toHaveTextContent('2 photos');
  });

  it('ignores a repeated id in the review query', async () => {
    renderPhotosPage(['/admin/photos?review=photo-2,photo-2']);

    expect(await screen.findByText('Photo 1 of 1 · 0 reviewed')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Next photo in review' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Save and finish' })).toBeInTheDocument();
  });

  it('focuses the editor on open and closes it with Escape', async () => {
    renderPhotosPage(['/admin/photos?review=photo-2,photo-1']);

    const dialog = await screen.findByRole('dialog');
    await waitFor(() => {
      expect(dialog).toHaveFocus();
    });

    fireEvent.keyDown(dialog, { key: 'Escape' });

    await waitFor(() => {
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    });
    expect(screen.getByText('Post-upload review')).toBeInTheDocument();
  });

  it('keeps Tab inside the dialog from the focused container', async () => {
    renderPhotosPage(['/admin/photos?review=photo-2,photo-1']);

    const dialog = await screen.findByRole('dialog');
    await waitFor(() => {
      expect(dialog).toHaveFocus();
    });

    fireEvent.keyDown(document, { key: 'Tab', shiftKey: true });
    expect(dialog.contains(document.activeElement)).toBe(true);

    fireEvent.keyDown(document, { key: 'Tab' });
    expect(dialog.contains(document.activeElement)).toBe(true);
  });

  it('shows review feedback inside the dialog, not behind it', async () => {
    adminFetchMock.mockImplementation((path: string) => {
      const photo = createPhotos().find((item) => path.endsWith(item.id));
      return Promise.resolve({ ...photo, albumId: 'album-2', albumName: 'Cities' });
    });
    renderPhotosPage(['/admin/photos?review=photo-2,photo-1']);

    fireEvent.change(
      await screen.findByRole('combobox', { name: 'Album for the uploaded batch' }),
      { target: { value: 'album-2' } },
    );
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Apply to all 2' }));
    });

    const dialog = screen.getByRole('dialog');
    await waitFor(() => {
      expect(within(dialog).getByText('Album set to Cities for 2 photos')).toBeInTheDocument();
    });
  });

  it('does not offer review chrome for a photo outside the batch', async () => {
    renderPhotosPage(['/admin/photos?review=photo-2,photo-1']);

    fireEvent.click(await screen.findByRole('button', { name: 'Close' }));
    fireEvent.click(screen.getByRole('button', { name: 'Open city.jpg' }));

    expect(await screen.findByText('Edit photo')).toBeInTheDocument();
    expect(screen.getByText('Not part of this upload batch')).toBeInTheDocument();
    expect(
      screen.queryByRole('combobox', { name: 'Album for the uploaded batch' }),
    ).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Save photo' })).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Back to the batch' }));

    expect(await screen.findByText('Review photo')).toBeInTheDocument();
    expect(screen.getByRole('textbox', { name: 'File name' })).toHaveValue('waterfall.jpg');
  });

  it('shows the batch loading state while the review query is loading', () => {
    loadPhotosMock.mockReturnValue(new Promise(() => undefined));
    loadAlbumsMock.mockReturnValue(new Promise(() => undefined));

    renderPhotosPage(['/admin/photos?review=photo-2,photo-1']);

    expect(screen.getByText('Loading the uploaded batch…')).toBeInTheDocument();
  });

  it('explains a review batch whose photos are gone and lets the user leave it', async () => {
    renderPhotosPage(['/admin/photos?review=deleted-1,deleted-2']);

    expect(
      await screen.findByText('This upload batch is no longer available.'),
    ).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Continue review' })).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Back to all photos' }));

    await waitFor(() => {
      expect(
        screen.queryByText('This upload batch is no longer available.'),
      ).not.toBeInTheDocument();
    });
  });

  it('ignores Escape while a save is in flight', async () => {
    interface PendingSave {
      resolve: (photo: AdminPhoto) => void;
    }
    const pending: PendingSave = { resolve: () => undefined };
    adminFetchMock.mockImplementation(
      () =>
        new Promise<AdminPhoto>((resolve) => {
          pending.resolve = resolve;
        }),
    );

    renderPhotosPage(['/admin/photos?review=photo-2,photo-1']);

    const saveButton = await screen.findByRole('button', { name: 'Save and next' });
    await act(async () => {
      fireEvent.click(saveButton);
    });

    fireEvent.keyDown(document, { key: 'Escape' });
    expect(screen.getByRole('dialog')).toBeInTheDocument();

    await act(async () => {
      pending.resolve({ ...createPhotos()[1], description: 'Saved' });
    });

    expect(screen.getByRole('textbox', { name: 'File name' })).toHaveValue('landscape.jpg');
  });

  it('keeps the batch available after the editor is closed', async () => {
    renderPhotosPage(['/admin/photos?review=photo-2,photo-1']);

    fireEvent.click(await screen.findByRole('button', { name: 'Close' }));

    expect(await screen.findByText('Post-upload review')).toBeInTheDocument();
    expect(screen.getByText('0 of 2 photos reviewed')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Continue review' }));

    expect(await screen.findByText('Review photo')).toBeInTheDocument();
    expect(screen.getByRole('textbox', { name: 'File name' })).toHaveValue('waterfall.jpg');
  });

  it('saves and finishes on the last photo of the batch', async () => {
    renderPhotosPage(['/admin/photos?review=photo-2,photo-1']);

    adminFetchMock.mockResolvedValue({ ...createPhotos()[0], description: 'Done' });

    fireEvent.click(await screen.findByRole('button', { name: 'Next photo in review' }));

    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Save and finish' }));
    });

    await waitFor(() => {
      expect(screen.queryByText('Review photo')).not.toBeInTheDocument();
    });
    expect(await screen.findByText('Saved. Review complete.')).toBeInTheDocument();
    expect(screen.queryByText('Post-upload review')).not.toBeInTheDocument();
  });

  it('finishes review and clears the review query', async () => {
    renderPhotosPage(['/admin/photos?review=photo-2,photo-1']);

    fireEvent.click(await screen.findByRole('button', { name: 'Finish review' }));

    await waitFor(() => {
      expect(screen.queryByText('Review photo')).not.toBeInTheDocument();
    });
    expect(await screen.findByText('Review complete')).toBeInTheDocument();
    expect(screen.queryByText('Post-upload review')).not.toBeInTheDocument();
  });
});

describe('PhotosPage tag filtering', () => {
  beforeEach(() => {
    loadAlbumsMock.mockReset();
    loadPhotosMock.mockReset();
    adminFetchMock.mockReset();
    vi.restoreAllMocks();

    loadAlbumsMock.mockResolvedValue(createAlbums());
    loadPhotosMock.mockResolvedValue(createPhotos());
  });

  it('shows tag chips with counts and filters the grid', async () => {
    renderPhotosPage();

    const natureChip = await screen.findByRole('button', { name: /Filter by tag nature/ });
    expect(natureChip).toHaveAttribute('aria-pressed', 'false');
    expect(within(natureChip).getByText('2')).toBeInTheDocument();
    expect(
      within(screen.getByRole('button', { name: /Filter by tag urban/ })).getByText('1'),
    ).toBeInTheDocument();

    fireEvent.click(natureChip);

    expect(natureChip).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByRole('button', { name: 'Open landscape.jpg' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Open waterfall.jpg' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Open city.jpg' })).not.toBeInTheDocument();
    expect(screen.getByText('All 1 selected tag must match')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Clear tags' }));

    expect(natureChip).toHaveAttribute('aria-pressed', 'false');
    expect(screen.getByRole('button', { name: 'Open city.jpg' })).toBeInTheDocument();
    expect(screen.getByText('Select tags to narrow the grid')).toBeInTheDocument();

    fireEvent.click(natureChip);
    fireEvent.click(natureChip);

    expect(screen.getByRole('button', { name: 'Open city.jpg' })).toBeInTheDocument();
    expect(screen.getByText('Select tags to narrow the grid')).toBeInTheDocument();
  });

  it('requires every selected tag to match', async () => {
    loadPhotosMock.mockResolvedValue([
      { ...createPhotos()[0], id: 'photo-water', fileName: 'water.jpg', tags: ['water'] },
      {
        ...createPhotos()[1],
        id: 'photo-long',
        fileName: 'long.jpg',
        tags: ['water', 'long-exposure'],
      },
    ]);

    renderPhotosPage();

    fireEvent.click(await screen.findByRole('button', { name: /Filter by tag water/ }));

    expect(screen.getByRole('button', { name: 'Open water.jpg' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Open long.jpg' })).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Filter by tag long-exposure/ }));

    expect(screen.queryByRole('button', { name: 'Open water.jpg' })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Open long.jpg' })).toBeInTheDocument();
    expect(screen.getByText('All 2 selected tags must match')).toBeInTheDocument();
  });

  it('keeps facet counts in step with the search', async () => {
    renderPhotosPage();

    fireEvent.click(await screen.findByRole('button', { name: /Filter by tag nature/ }));
    fireEvent.change(screen.getByRole('textbox', { name: 'Search photos' }), {
      target: { value: 'water' },
    });

    expect(screen.getByRole('button', { name: 'Open waterfall.jpg' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Open landscape.jpg' })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Filter by tag nature \(1\)/ })).toBeInTheDocument();
  });

  it('combines the tag filter with the album filter and the search', async () => {
    renderPhotosPage();

    fireEvent.click(await screen.findByRole('button', { name: /Filter by tag nature/ }));

    fireEvent.click(screen.getByRole('button', { name: 'Open album Cities' }));

    // The selected tag left the album scope but stays switchable, at count 0.
    const natureChip = screen.getByRole('button', { name: /Filter by tag nature/ });
    expect(natureChip).toHaveAttribute('aria-pressed', 'true');
    expect(within(natureChip).getByText('0')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Open city.jpg' })).not.toBeInTheDocument();
    expect(
      screen.getByText('No photos match the current album, tags, or search.'),
    ).toBeInTheDocument();

    fireEvent.change(screen.getByRole('textbox', { name: 'Search photos' }), {
      target: { value: 'city' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Clear tags and search' }));

    expect(screen.getByRole('button', { name: 'Open city.jpg' })).toBeInTheDocument();
    expect(screen.getByRole('textbox', { name: 'Search photos' })).toHaveValue('');
    expect(screen.queryByRole('button', { name: /Filter by tag nature/ })).not.toBeInTheDocument();
  });

  it('explains an empty album and offers the way back', async () => {
    loadAlbumsMock.mockResolvedValue([
      ...createAlbums(),
      {
        id: 'album-empty',
        name: 'Empty',
        description: null,
        coverPhotoId: null,
        coverPhotoUrl: null,
        coverThumbnailUrl: null,
        isPublished: false,
        photosCount: 0,
      },
    ]);

    renderPhotosPage();

    fireEvent.click(await screen.findByRole('button', { name: 'Open album Empty' }));

    expect(screen.getByText('No photos in this album.')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Show all photos' }));

    expect(screen.getByRole('button', { name: 'Open landscape.jpg' })).toBeInTheDocument();
  });

  it('clears the selection when the tag scope changes', async () => {
    renderPhotosPage();

    fireEvent.click(await screen.findByRole('button', { name: 'Open landscape.jpg' }), {
      ctrlKey: true,
    });
    fireEvent.click(screen.getByRole('button', { name: 'Open waterfall.jpg' }), { ctrlKey: true });

    expect(screen.getByText('2 selected')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Filter by tag nature/ }));

    expect(screen.getByText('0 selected')).toBeInTheDocument();
  });

  it('reveals tags beyond the first twelve', async () => {
    loadPhotosMock.mockResolvedValue(
      Array.from({ length: 13 }, (_, index) => ({
        ...createPhotos()[0],
        id: `photo-${index}`,
        fileName: `photo-${index}.jpg`,
        tags: [`tag-${String(index).padStart(2, '0')}`],
      })),
    );

    renderPhotosPage();

    expect(await screen.findByRole('button', { name: 'Show all 13 tags' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Filter by tag tag-12/ })).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Show all 13 tags' }));

    expect(screen.getByRole('button', { name: /Filter by tag tag-12/ })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Show fewer tags' })).toBeInTheDocument();

    // A selected tag stays reachable when the list collapses again.
    fireEvent.click(screen.getByRole('button', { name: /Filter by tag tag-12/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Show fewer tags' }));

    expect(screen.getByRole('button', { name: /Filter by tag tag-12/ })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
  });
});
