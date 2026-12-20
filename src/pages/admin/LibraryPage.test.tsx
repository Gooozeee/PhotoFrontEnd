import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { MemoryRouter } from 'react-router-dom';
import LibraryPage from './LibraryPage';
import { MAX_BATCH_UPLOADS } from './uploadConcurrency';
import type { AdminAlbum, AdminPhoto } from './types';

const loadAlbumsMock = vi.fn();
const loadPhotosMock = vi.fn();
const createAlbumMock = vi.fn();
const updateAlbumMock = vi.fn();
const deleteAlbumMock = vi.fn();
const updatePhotoMock = vi.fn();
const updatePhotoAlbumMock = vi.fn();
updatePhotoAlbumMock.mockImplementation((id: string, albumId: string | null) =>
  updatePhotoMock(id, { albumId }),
);
const deletePhotoMock = vi.fn();
const uploadPhotoWithProgressMock = vi.fn();
const enqueueMetadataMock = vi.fn();

vi.mock('./api', () => ({
  loadAlbums: (...args: unknown[]) => loadAlbumsMock(...args),
  loadPhotos: (...args: unknown[]) => loadPhotosMock(...args),
  createAlbum: (...args: unknown[]) => createAlbumMock(...args),
  updateAlbum: (...args: unknown[]) => updateAlbumMock(...args),
  deleteAlbum: (...args: unknown[]) => deleteAlbumMock(...args),
  updatePhoto: (...args: unknown[]) => updatePhotoMock(...args),
  updatePhotoAlbum: (...args: unknown[]) => updatePhotoAlbumMock(...args),
  deletePhoto: (...args: unknown[]) => deletePhotoMock(...args),
  uploadPhotoWithProgress: (...args: unknown[]) => uploadPhotoWithProgressMock(...args),
  enqueueMetadata: (...args: unknown[]) => enqueueMetadataMock(...args),
}));

vi.mock('./AdminShell', () => ({
  AdminShell: ({ title, children }: { title: string; children: React.ReactNode }) => (
    <div>
      <h1>{title}</h1>
      {children}
    </div>
  ),
}));

function createAlbums(): AdminAlbum[] {
  return [
    {
      id: 'album-1',
      name: 'Travel',
      description: null,
      coverPhotoId: null,
      coverPhotoUrl: null,
      coverThumbnailUrl: null,
      isPublished: true,
      photosCount: 1,
    },
    {
      id: 'album-2',
      name: 'Travel/Thailand',
      description: null,
      coverPhotoId: null,
      coverPhotoUrl: null,
      coverThumbnailUrl: null,
      isPublished: false,
      photosCount: 0,
    },
    {
      id: 'album-3',
      name: 'Cities',
      description: null,
      coverPhotoId: null,
      coverPhotoUrl: null,
      coverThumbnailUrl: null,
      isPublished: true,
      photosCount: 0,
    },
  ];
}

function withCitiesCover(count: number, coverPhotoId: string | null): AdminAlbum[] {
  return createAlbums().map((album) =>
    album.id === 'album-3'
      ? {
          ...album,
          photosCount: count,
          coverPhotoId,
          coverPhotoUrl: coverPhotoId ? '/covers/new.jpg' : null,
          coverThumbnailUrl: coverPhotoId ? '/covers/new-thumb.jpg' : null,
        }
      : album,
  );
}

function createPhotos(): AdminPhoto[] {
  return [
    {
      id: 'photo-1',
      fileName: 'beach.jpg',
      albumId: 'album-1',
      albumName: 'Travel',
      url: '/photos/beach.jpg',
      thumbnailUrl: '/photos/beach-thumb.jpg',
      description: 'Beach',
      caption: null,
      rating: 8,
      contentType: 'image/webp',
      width: 1000,
      height: 800,
      fileSizeBytes: 200,
      takenAt: '2024-01-01T00:00:00Z',
      importedAt: '2024-01-01T00:00:00Z',
      location: null,
      cameraModel: null,
      tags: [],
    },
    {
      id: 'photo-2',
      fileName: 'loose.jpg',
      albumId: null,
      albumName: null,
      url: '/photos/loose.jpg',
      thumbnailUrl: null,
      description: null,
      caption: null,
      rating: null,
      contentType: 'image/webp',
      width: 800,
      height: 600,
      fileSizeBytes: 100,
      takenAt: '2024-01-02T00:00:00Z',
      importedAt: '2024-01-02T00:00:00Z',
      location: null,
      cameraModel: null,
      tags: [],
    },
  ];
}

function renderLibraryPage(initialEntry = '/') {
  return render(
    <MemoryRouter initialEntries={[initialEntry]}>
      <LibraryPage />
    </MemoryRouter>,
  );
}

function getFolderTile(name: string): HTMLElement {
  const tile = screen
    .getAllByText(name)
    .map((element) => element.closest('[draggable="true"]'))
    .find((element): element is HTMLElement => element instanceof HTMLElement);

  if (!tile) {
    throw new Error(`Folder tile not found: ${name}`);
  }

  return tile;
}

describe('LibraryPage', () => {
  beforeEach(() => {
    loadAlbumsMock.mockReset();
    loadPhotosMock.mockReset();
    createAlbumMock.mockReset();
    updateAlbumMock.mockReset();
    deleteAlbumMock.mockReset();
    updatePhotoMock.mockReset();
    updatePhotoAlbumMock.mockClear();
    deletePhotoMock.mockReset();
    uploadPhotoWithProgressMock.mockReset();
    enqueueMetadataMock.mockReset();
    enqueueMetadataMock.mockResolvedValue(undefined);
    loadAlbumsMock.mockResolvedValue(createAlbums());
    loadPhotosMock.mockResolvedValue(createPhotos());
  });

  it('renders the folder tree and root photos', async () => {
    renderLibraryPage();

    expect(await screen.findByRole('heading', { name: 'Library' })).toBeInTheDocument();
    expect(await screen.findByRole('button', { name: /loose\.jpg/ })).toBeInTheDocument();
    expect(screen.getAllByText('Travel').length).toBeGreaterThan(0);
    expect(screen.getAllByText('Cities').length).toBeGreaterThan(0);
    expect(screen.getByRole('button', { name: /loose\.jpg/ })).toBeInTheDocument();
  });

  it('opens a folder and shows its photos', async () => {
    renderLibraryPage();

    await screen.findByRole('heading', { name: 'Library' });
    await screen.findByRole('button', { name: /loose\.jpg/ });
    fireEvent.click(screen.getByRole('button', { name: /Open folder Travel/i }));

    expect(await screen.findByRole('button', { name: /beach\.jpg/ })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /loose\.jpg/ })).not.toBeInTheDocument();
  });

  it('selects a photo with ctrl-click', async () => {
    renderLibraryPage();

    await screen.findByRole('heading', { name: 'Library' });
    await screen.findByRole('button', { name: /loose\.jpg/ });
    fireEvent.click(screen.getByRole('button', { name: /loose\.jpg/ }), { ctrlKey: true });

    expect(screen.getByText('1 selected')).toBeInTheDocument();
  });

  it('opens the editor for the first photo named in a review link', async () => {
    renderLibraryPage('/?review=photo-2,photo-1');

    await screen.findByRole('button', { name: /loose\.jpg/ });

    expect(await screen.findByRole('heading', { name: 'Edit photo' })).toBeInTheDocument();
    expect(await screen.findByRole('textbox', { name: 'File name' })).toHaveValue('loose.jpg');
  });

  it('opens the photo editor on double click', async () => {
    renderLibraryPage();

    await screen.findByRole('heading', { name: 'Library' });
    await screen.findByRole('button', { name: /loose\.jpg/ });
    fireEvent.doubleClick(screen.getByRole('button', { name: /loose\.jpg/ }));

    expect(screen.getByRole('heading', { name: 'Edit photo' })).toBeInTheDocument();
    expect(screen.getByRole('textbox', { name: 'File name' })).toHaveFocus();
  });

  it('moves focus into the editor when it opens from the context menu', async () => {
    renderLibraryPage();

    const card = await screen.findByRole('button', { name: /loose\.jpg/ });
    fireEvent.contextMenu(card, { clientX: 100, clientY: 80 });
    fireEvent.click(screen.getByRole('menuitem', { name: 'Edit metadata' }));

    expect(screen.getByRole('heading', { name: 'Edit photo' })).toBeInTheDocument();
    expect(screen.getByRole('textbox', { name: 'File name' })).toHaveFocus();
  });

  it('creates a new album from the toolbar', async () => {
    const created = { ...createAlbums()[0], id: 'album-4', name: 'New album', photosCount: 0 };
    createAlbumMock.mockResolvedValue(created);
    renderLibraryPage();

    await screen.findByRole('heading', { name: 'Library' });
    await screen.findByRole('button', { name: /loose\.jpg/ });
    fireEvent.click(screen.getByRole('button', { name: 'New album' }));

    expect(screen.getByRole('heading', { name: /New album in "All albums"/ })).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText('Album name'), { target: { value: 'Mountains' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));

    await waitFor(() => {
      expect(createAlbumMock).toHaveBeenCalledWith({
        name: 'Mountains',
        description: '',
        isPublished: false,
      });
    });
  });

  it('updates the folder count and target album immediately after a bulk move', async () => {
    const rootPhotos = [
      { ...createPhotos()[1] },
      { ...createPhotos()[1], id: 'photo-3', fileName: 'loose-two.jpg' },
    ];
    loadPhotosMock.mockResolvedValue(rootPhotos);
    loadAlbumsMock.mockReset();
    loadAlbumsMock
      .mockResolvedValueOnce(withCitiesCover(0, null))
      .mockResolvedValueOnce(withCitiesCover(2, 'photo-2'));
    updatePhotoMock.mockImplementation(async (id: string, payload: { albumId: string | null }) => {
      const source = rootPhotos.find((photo) => photo.id === id)!;
      return {
        ...source,
        albumId: payload.albumId,
        albumName: payload.albumId === 'album-3' ? 'Cities' : null,
      };
    });

    renderLibraryPage();
    await screen.findByRole('heading', { name: 'Library' });

    const firstPhoto = await screen.findByRole('button', { name: /loose\.jpg/ });
    const secondPhoto = screen.getByRole('button', { name: /loose-two\.jpg/ });
    fireEvent.click(firstPhoto, { ctrlKey: true });
    fireEvent.click(secondPhoto, { ctrlKey: true });
    expect(screen.getByText('2 selected')).toBeInTheDocument();

    expect(within(getFolderTile('Cities')).getByText(/0 photos/)).toBeInTheDocument();
    expect(within(getFolderTile('Cities')).getByText('▣')).toBeInTheDocument();

    await act(async () => {
      const dataTransfer = { types: [] };
      fireEvent.dragStart(firstPhoto, { dataTransfer });
      fireEvent.dragOver(getFolderTile('Cities'), { dataTransfer });
      fireEvent.drop(getFolderTile('Cities'), { dataTransfer });
    });

    await waitFor(() => {
      expect(updatePhotoMock).toHaveBeenCalledTimes(2);
      expect(within(getFolderTile('Cities')).getByText(/2 photos/)).toBeInTheDocument();
    });

    expect(getFolderTile('Cities').querySelector('img')).toHaveAttribute(
      'src',
      '/covers/new-thumb.jpg',
    );
    expect(screen.getByRole('status')).toHaveTextContent('Moved 2 photos');
    expect(screen.queryByRole('button', { name: /loose\.jpg/ })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /loose-two\.jpg/ })).not.toBeInTheDocument();

    fireEvent.doubleClick(getFolderTile('Cities'));

    expect(await screen.findByRole('button', { name: /loose\.jpg/ })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /loose-two\.jpg/ })).toBeInTheDocument();
  });

  it('moves the selection from the keyboard-friendly move control', async () => {
    const rootPhotos = [
      { ...createPhotos()[1] },
      { ...createPhotos()[1], id: 'photo-3', fileName: 'loose-two.jpg' },
    ];
    loadPhotosMock.mockResolvedValue(rootPhotos);
    loadAlbumsMock.mockReset();
    loadAlbumsMock
      .mockResolvedValueOnce(withCitiesCover(0, null))
      .mockResolvedValueOnce(withCitiesCover(2, 'photo-2'));
    updatePhotoMock.mockImplementation(async (id: string, payload: { albumId: string | null }) => ({
      ...rootPhotos.find((photo) => photo.id === id)!,
      albumId: payload.albumId,
      albumName: 'Cities',
    }));

    renderLibraryPage();
    await screen.findByRole('heading', { name: 'Library' });

    fireEvent.click(await screen.findByRole('button', { name: /loose\.jpg/ }), { ctrlKey: true });
    fireEvent.click(screen.getByRole('button', { name: /loose-two\.jpg/ }), { ctrlKey: true });

    fireEvent.change(screen.getByRole('combobox', { name: 'Move selected photos to album' }), {
      target: { value: 'album:Cities' },
    });

    await waitFor(() => {
      expect(updatePhotoMock).toHaveBeenCalledTimes(2);
      expect(within(getFolderTile('Cities')).getByText(/2 photos/)).toBeInTheDocument();
    });
    // The move goes through the album-only patch, never the full-record PUT (TD-60).
    expect(updatePhotoAlbumMock).toHaveBeenCalledWith('photo-2', 'album-3');
  });

  it('does not move selected photos that left the folder after a refresh', async () => {
    renderLibraryPage();
    await screen.findByRole('heading', { name: 'Library' });

    fireEvent.click(await screen.findByRole('button', { name: /loose\.jpg/ }), { ctrlKey: true });
    expect(screen.getByText('1 selected')).toBeInTheDocument();

    // Another tab moved it out: the refresh drops it from this folder but keeps the id.
    loadPhotosMock.mockResolvedValue([]);
    fireEvent.click(screen.getByRole('button', { name: 'Refresh' }));
    await waitFor(() => {
      expect(screen.queryByRole('button', { name: /loose\.jpg/ })).not.toBeInTheDocument();
    });

    fireEvent.change(screen.getByRole('combobox', { name: 'Move selected photos to album' }), {
      target: { value: 'album:Cities' },
    });

    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(updatePhotoAlbumMock).not.toHaveBeenCalled();
  });

  it('treats an album named like the no-album sentinel as an album', async () => {
    const albums = [
      ...createAlbums(),
      {
        ...createAlbums()[2],
        id: 'album-4',
        name: 'no-album',
        photosCount: 0,
        coverPhotoId: null,
        coverPhotoUrl: null,
        coverThumbnailUrl: null,
      },
    ];
    loadAlbumsMock.mockResolvedValue(albums);
    updatePhotoMock.mockResolvedValue({
      ...createPhotos()[1],
      albumId: 'album-4',
      albumName: 'no-album',
    });

    renderLibraryPage();
    await screen.findByRole('heading', { name: 'Library' });

    fireEvent.click(await screen.findByRole('button', { name: /loose\.jpg/ }), { ctrlKey: true });
    fireEvent.change(screen.getByRole('combobox', { name: 'Move selected photos to album' }), {
      target: { value: 'album:no-album' },
    });

    await waitFor(() => {
      expect(updatePhotoMock).toHaveBeenCalledWith(
        'photo-2',
        expect.objectContaining({ albumId: 'album-4' }),
      );
    });
  });

  it('moves selected photos into a folder via the context menu', async () => {
    updatePhotoMock.mockImplementation(async (id: string, payload: { albumId: string | null }) => ({
      ...createPhotos().find((photo) => photo.id === id)!,
      albumId: payload.albumId,
      albumName: 'Cities',
    }));
    renderLibraryPage();

    await screen.findByRole('heading', { name: 'Library' });
    await screen.findByRole('button', { name: /loose\.jpg/ });
    fireEvent.click(screen.getByRole('button', { name: /loose\.jpg/ }), { ctrlKey: true });

    const photoButton = screen.getByRole('button', { name: /loose\.jpg/ });
    fireEvent.contextMenu(photoButton, { clientX: 100, clientY: 80 });

    expect(screen.getByRole('menu').parentElement).toBe(document.body);
    fireEvent.click(screen.getByRole('menuitem', { name: 'Move to folder…' }));
    fireEvent.click(screen.getByRole('menuitem', { name: 'Move to Cities' }));

    await waitFor(() => {
      expect(updatePhotoMock).toHaveBeenCalledWith(
        'photo-2',
        expect.objectContaining({ albumId: 'album-3' }),
      );
    });
  });

  it('keeps the moves that succeeded when a later bulk move fails', async () => {
    const rootPhotos = [
      { ...createPhotos()[1] },
      { ...createPhotos()[1], id: 'photo-3', fileName: 'loose-two.jpg' },
    ];
    loadPhotosMock.mockResolvedValue(rootPhotos);
    loadAlbumsMock.mockReset();
    loadAlbumsMock
      .mockResolvedValueOnce(withCitiesCover(0, null))
      .mockResolvedValueOnce(withCitiesCover(1, 'photo-9'));
    updatePhotoMock.mockImplementation(async (id: string, payload: { albumId: string | null }) => {
      if (id === 'photo-3') {
        throw new Error('move failed for loose-two.jpg');
      }
      return { ...rootPhotos[0], albumId: payload.albumId, albumName: 'Cities' };
    });

    renderLibraryPage();
    await screen.findByRole('heading', { name: 'Library' });

    const firstPhoto = await screen.findByRole('button', { name: /loose\.jpg/ });
    fireEvent.click(firstPhoto, { ctrlKey: true });
    fireEvent.click(screen.getByRole('button', { name: /loose-two\.jpg/ }), { ctrlKey: true });

    await act(async () => {
      const dataTransfer = { types: [] };
      fireEvent.dragStart(firstPhoto, { dataTransfer });
      fireEvent.dragOver(getFolderTile('Cities'), { dataTransfer });
      fireEvent.drop(getFolderTile('Cities'), { dataTransfer });
    });

    expect(await screen.findByText('move failed for loose-two.jpg')).toBeInTheDocument();
    expect(screen.getByRole('alert')).toHaveTextContent('move failed for loose-two.jpg');
    await waitFor(() => {
      expect(within(getFolderTile('Cities')).getByText(/1 photo/)).toBeInTheDocument();
      expect(getFolderTile('Cities').querySelector('img')).toHaveAttribute(
        'src',
        '/covers/new-thumb.jpg',
      );
    });
    expect(screen.queryByRole('button', { name: /loose\.jpg/ })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: /loose-two\.jpg/ })).toBeInTheDocument();
  });

  it('moves the whole selection from the photo context menu', async () => {
    const rootPhotos = [
      { ...createPhotos()[1] },
      { ...createPhotos()[1], id: 'photo-3', fileName: 'loose-two.jpg' },
    ];
    loadPhotosMock.mockResolvedValue(rootPhotos);
    loadAlbumsMock.mockReset();
    loadAlbumsMock
      .mockResolvedValueOnce(withCitiesCover(0, null))
      .mockResolvedValueOnce(withCitiesCover(2, 'photo-2'));
    updatePhotoMock.mockImplementation(async (id: string, payload: { albumId: string | null }) => ({
      ...rootPhotos.find((photo) => photo.id === id)!,
      albumId: payload.albumId,
      albumName: 'Cities',
    }));

    renderLibraryPage();
    await screen.findByRole('heading', { name: 'Library' });

    const firstPhoto = await screen.findByRole('button', { name: /loose\.jpg/ });
    fireEvent.click(firstPhoto, { ctrlKey: true });
    fireEvent.click(screen.getByRole('button', { name: /loose-two\.jpg/ }), { ctrlKey: true });
    fireEvent.contextMenu(firstPhoto, { clientX: 100, clientY: 80 });

    fireEvent.click(screen.getByRole('menuitem', { name: 'Move 2 photos to folder…' }));
    fireEvent.click(screen.getByRole('menuitem', { name: 'Move 2 photos to Cities' }));

    await waitFor(() => {
      expect(updatePhotoMock).toHaveBeenCalledTimes(2);
      expect(within(getFolderTile('Cities')).getByText(/2 photos/)).toBeInTheDocument();
    });
  });

  it('opens the delete confirmation and deletes the selected photo', async () => {
    vi.spyOn(window, 'confirm').mockReturnValue(true);
    deletePhotoMock.mockResolvedValue(undefined);
    renderLibraryPage();

    await screen.findByRole('heading', { name: 'Library' });
    await screen.findByRole('button', { name: /loose\.jpg/ });
    fireEvent.click(screen.getByRole('button', { name: /loose\.jpg/ }), { ctrlKey: true });
    fireEvent.click(screen.getByRole('button', { name: 'Delete selected' }));

    await waitFor(() => {
      expect(deletePhotoMock).toHaveBeenCalledWith('photo-2');
    });
    expect(screen.queryByRole('button', { name: /loose\.jpg/ })).not.toBeInTheDocument();
  });

  it('updates the folder count after an album change in the editor', async () => {
    updatePhotoMock.mockResolvedValue({
      ...createPhotos()[0],
      albumId: 'album-3',
      albumName: 'Cities',
    });
    renderLibraryPage('/?review=photo-1');

    expect(await screen.findByRole('heading', { name: 'Edit photo' })).toBeInTheDocument();
    expect(within(getFolderTile('Travel')).getByText(/1 photo/)).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText('Album'), { target: { value: 'album-3' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save photo' }));

    await waitFor(() => {
      expect(updatePhotoMock).toHaveBeenCalledWith(
        'photo-1',
        expect.objectContaining({ albumId: 'album-3' }),
      );
      expect(within(getFolderTile('Travel')).getByText(/0 photos/)).toBeInTheDocument();
      expect(within(getFolderTile('Cities')).getByText(/1 photo/)).toBeInTheDocument();
    });
  });

  it('updates the folder count after deleting a photo inside an album', async () => {
    vi.spyOn(window, 'confirm').mockReturnValue(true);
    deletePhotoMock.mockResolvedValue(undefined);
    renderLibraryPage();

    await screen.findByRole('heading', { name: 'Library' });
    fireEvent.click(await screen.findByRole('button', { name: /Open folder Travel/i }));
    fireEvent.click(await screen.findByRole('button', { name: /beach\.jpg/ }), { ctrlKey: true });
    fireEvent.click(screen.getByRole('button', { name: 'Delete selected' }));

    await waitFor(() => expect(deletePhotoMock).toHaveBeenCalledWith('photo-1'));

    fireEvent.click(
      within(screen.getByRole('navigation', { name: 'Breadcrumb' })).getByRole('button', {
        name: 'All albums',
      }),
    );
    expect(within(getFolderTile('Travel')).getByText(/0 photos/)).toBeInTheDocument();
  });

  it('shows a save error inside the editor that covers the page', async () => {
    updatePhotoMock.mockRejectedValue(new Error('Request failed with 500'));
    renderLibraryPage('/?review=photo-1');

    expect(await screen.findByRole('heading', { name: 'Edit photo' })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Save photo' }));

    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent('Request failed with 500');
    expect(alert.closest('[role="dialog"]')).not.toBeNull();
  });

  it('keeps permanent status and alert live regions', async () => {
    vi.spyOn(window, 'confirm').mockReturnValue(true);
    deletePhotoMock.mockRejectedValue(new Error('delete failed'));
    renderLibraryPage();

    await screen.findByRole('heading', { name: 'Library' });
    expect(screen.getByRole('status')).toBeEmptyDOMElement();
    expect(screen.getByRole('alert')).toBeEmptyDOMElement();

    fireEvent.click(await screen.findByRole('button', { name: /loose\.jpg/ }), { ctrlKey: true });
    fireEvent.click(screen.getByRole('button', { name: 'Delete selected' }));

    await waitFor(() => {
      expect(screen.getByRole('alert')).toHaveTextContent('delete failed');
    });
    expect(screen.getByRole('status')).toBeEmptyDOMElement();
  });

  it('renames an album through the context menu', async () => {
    updateAlbumMock.mockResolvedValue({ ...createAlbums()[0], name: 'Adventures' });
    renderLibraryPage();

    await screen.findByRole('heading', { name: 'Library' });
    await screen.findByRole('button', { name: /loose\.jpg/ });
    fireEvent.click(screen.getByRole('button', { name: /Open folder Travel/i }));

    await screen.findByRole('button', { name: /beach\.jpg/ });
    const travelFolder = screen.getByRole('button', { name: /Open folder Travel/i });
    fireEvent.contextMenu(travelFolder, { clientX: 100, clientY: 80 });

    fireEvent.click(screen.getByRole('menuitem', { name: 'Rename' }));

    expect(screen.getByRole('heading', { name: /Rename "Travel"/ })).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText('Album name'), { target: { value: 'Adventures' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));

    await waitFor(() => {
      expect(updateAlbumMock).toHaveBeenCalledWith(
        'album-1',
        expect.objectContaining({ name: 'Adventures' }),
      );
    });
  });

  it('shows one monotonic aggregate percent while files upload', async () => {
    const releases: Array<(value: unknown) => void> = [];
    const progressCallbacks: Array<(percent: number) => void> = [];
    uploadPhotoWithProgressMock.mockImplementation((_formData: unknown, onProgress: unknown) => {
      progressCallbacks.push(onProgress as (percent: number) => void);
      (onProgress as (percent: number) => void)(55);
      return new Promise((resolve) => {
        releases.push(resolve);
      });
    });

    const { container } = renderLibraryPage();
    await screen.findByRole('heading', { name: 'Library' });

    const input = container.querySelector('input[type="file"]') as HTMLInputElement;
    fireEvent.change(input, {
      target: {
        files: [
          new File(['one'], 'one.jpg', { type: 'image/jpeg' }),
          new File(['two'], 'two.jpg', { type: 'image/jpeg' }),
        ],
      },
    });

    expect(await screen.findByText('Uploading to library')).toBeInTheDocument();
    expect(screen.getByText('2 photos left · 0 of 2 done')).toBeInTheDocument();
    // Both files start together in the bounded window.
    expect(uploadPhotoWithProgressMock).toHaveBeenCalledTimes(2);
    // Each file carries an idempotency key so a manual re-drop retries, not duplicates.
    const uploadOptions = uploadPhotoWithProgressMock.mock.calls[0][2] as {
      idempotencyKey?: string;
    };
    expect(uploadOptions.idempotencyKey).toMatch(/^[0-9a-f-]{36}$/i);

    const batchBar = () => screen.getByRole('progressbar', { name: 'Batch upload progress' });
    expect(batchBar()).toHaveAttribute('aria-valuenow', '55');

    // A retried file can report from zero again; the batch must not move back.
    act(() => {
      progressCallbacks[0](30);
    });
    expect(batchBar()).toHaveAttribute('aria-valuenow', '55');

    await act(async () => {
      releases[0]?.({ ...createPhotos()[0], id: 'photo-3' });
    });

    expect(await screen.findByText('1 photo left · 1 of 2 done')).toBeInTheDocument();
    expect(Number(batchBar().getAttribute('aria-valuenow'))).toBeGreaterThanOrEqual(55);

    await act(async () => {
      releases[1]?.({ ...createPhotos()[0], id: 'photo-4' });
    });

    expect(await screen.findByText('Uploaded 2 photos')).toBeInTheDocument();
    expect(enqueueMetadataMock).toHaveBeenCalledTimes(1);
    expect(screen.queryByText('Uploading to library')).not.toBeInTheDocument();
  });

  it('shows a single file name and its own percent while it uploads', async () => {
    let report: ((percent: number) => void) | null = null;
    let release: ((value: unknown) => void) | null = null;
    uploadPhotoWithProgressMock.mockImplementation((_formData: unknown, onProgress: unknown) => {
      report = onProgress as (percent: number) => void;
      return new Promise((resolve) => {
        release = resolve;
      });
    });

    const { container } = renderLibraryPage();
    await screen.findByRole('heading', { name: 'Library' });

    const input = container.querySelector('input[type="file"]') as HTMLInputElement;
    fireEvent.change(input, {
      target: {
        files: [new File(['one'], 'single.jpg', { type: 'image/jpeg' })],
      },
    });

    expect(await screen.findByText('Uploading to library')).toBeInTheDocument();
    expect(screen.getByText('single.jpg')).toBeInTheDocument();

    act(() => {
      report?.(40);
    });
    expect(screen.getByText('40% sent')).toBeInTheDocument();

    // A progress callback that restarts (e.g. after a rate-limit retry) must not
    // move the single-file line backwards.
    act(() => {
      report?.(20);
    });
    expect(screen.getByText('40% sent')).toBeInTheDocument();

    await act(async () => {
      release?.({ ...createPhotos()[0], id: 'photo-9' });
    });

    expect(await screen.findByText('Uploaded 1 photo')).toBeInTheDocument();
  });

  it('starts up to three library uploads at once and refills the window', async () => {
    const releases: Array<(value: unknown) => void> = [];
    uploadPhotoWithProgressMock.mockImplementation((_formData: unknown, onProgress: unknown) => {
      (onProgress as (percent: number) => void)(40);
      return new Promise((resolve) => {
        releases.push(resolve);
      });
    });

    const { container } = renderLibraryPage();
    await screen.findByRole('heading', { name: 'Library' });

    const input = container.querySelector('input[type="file"]') as HTMLInputElement;
    fireEvent.change(input, {
      target: {
        files: Array.from(
          { length: 5 },
          (_, index) => new File(['x'], `parallel-${index + 1}.jpg`, { type: 'image/jpeg' }),
        ),
      },
    });

    await waitFor(() => {
      expect(uploadPhotoWithProgressMock).toHaveBeenCalledTimes(3);
    });

    const batchBar = () => screen.getByRole('progressbar', { name: 'Batch upload progress' });
    expect(batchBar()).toHaveAttribute('aria-valuenow', '24');

    await act(async () => {
      releases[0]?.({ ...createPhotos()[0], id: 'photo-3' });
    });

    await waitFor(() => {
      expect(uploadPhotoWithProgressMock).toHaveBeenCalledTimes(4);
    });
    expect(Number(batchBar().getAttribute('aria-valuenow'))).toBeGreaterThanOrEqual(24);

    await act(async () => {
      releases[1]?.({ ...createPhotos()[0], id: 'photo-4' });
    });

    await waitFor(() => {
      expect(uploadPhotoWithProgressMock).toHaveBeenCalledTimes(5);
    });

    await act(async () => {
      releases.slice(2).forEach((release, index) => {
        release({ ...createPhotos()[0], id: `photo-${index + 5}` });
      });
    });

    expect(await screen.findByText('Uploaded 5 photos')).toBeInTheDocument();
  });

  it('refuses a batch above the upload limit before starting any request', async () => {
    const { container } = renderLibraryPage();
    await screen.findByRole('heading', { name: 'Library' });

    const input = container.querySelector('input[type="file"]') as HTMLInputElement;
    fireEvent.change(input, {
      target: {
        files: Array.from(
          { length: MAX_BATCH_UPLOADS + 1 },
          (_, index) => new File(['x'], `${index}.jpg`, { type: 'image/jpeg' }),
        ),
      },
    });

    expect(
      await screen.findByText(
        `Too many photos at once. Upload at most ${MAX_BATCH_UPLOADS} at a time.`,
      ),
    ).toBeInTheDocument();
    expect(uploadPhotoWithProgressMock).not.toHaveBeenCalled();
  });

  it('does not start a second batch while the current one is still uploading', async () => {
    let release: ((value: unknown) => void) | null = null;
    uploadPhotoWithProgressMock.mockImplementation(
      () =>
        new Promise((resolve) => {
          release = resolve;
        }),
    );

    const { container } = renderLibraryPage();
    await screen.findByRole('heading', { name: 'Library' });

    const input = container.querySelector('input[type="file"]') as HTMLInputElement;
    fireEvent.change(input, {
      target: { files: [new File(['one'], 'first.jpg', { type: 'image/jpeg' })] },
    });

    await waitFor(() => {
      expect(uploadPhotoWithProgressMock).toHaveBeenCalledTimes(1);
    });

    fireEvent.change(input, {
      target: { files: [new File(['two'], 'second.jpg', { type: 'image/jpeg' })] },
    });

    expect(
      await screen.findByText(
        'Wait for the current upload batch to finish before starting another.',
      ),
    ).toBeInTheDocument();
    expect(uploadPhotoWithProgressMock).toHaveBeenCalledTimes(1);

    await act(async () => {
      release?.({ ...createPhotos()[0], id: 'photo-10' });
    });
  });

  it('keeps the rest of a concurrent batch running when one file fails', async () => {
    const pending: Array<{
      resolve: (value: unknown) => void;
      reject: (reason: unknown) => void;
    }> = [];
    uploadPhotoWithProgressMock.mockImplementation(
      () =>
        new Promise((resolve, reject) => {
          pending.push({ resolve, reject });
        }),
    );

    const { container } = renderLibraryPage();
    await screen.findByRole('heading', { name: 'Library' });

    const input = container.querySelector('input[type="file"]') as HTMLInputElement;
    fireEvent.change(input, {
      target: {
        files: Array.from(
          { length: 5 },
          (_, index) => new File(['x'], `mixed-${index + 1}.jpg`, { type: 'image/jpeg' }),
        ),
      },
    });

    await waitFor(() => {
      expect(uploadPhotoWithProgressMock).toHaveBeenCalledTimes(3);
    });

    await act(async () => {
      pending[0].reject(new Error('Server rejected the photo'));
    });

    // The failed file releases its slot, so the fourth file starts.
    await waitFor(() => {
      expect(uploadPhotoWithProgressMock).toHaveBeenCalledTimes(4);
    });

    await act(async () => {
      pending[1].resolve({ ...createPhotos()[0], id: 'photo-4' });
    });

    await waitFor(() => {
      expect(uploadPhotoWithProgressMock).toHaveBeenCalledTimes(5);
    });

    await act(async () => {
      pending[2].resolve({ ...createPhotos()[0], id: 'photo-5' });
      pending[3].resolve({ ...createPhotos()[0], id: 'photo-6' });
      pending[4].resolve({ ...createPhotos()[0], id: 'photo-7' });
    });

    expect(
      await screen.findByText('1 photo failed to upload: Server rejected the photo'),
    ).toBeInTheDocument();
    expect(uploadPhotoWithProgressMock).toHaveBeenCalledTimes(5);
    expect(enqueueMetadataMock).toHaveBeenCalledTimes(1);
  });
});
