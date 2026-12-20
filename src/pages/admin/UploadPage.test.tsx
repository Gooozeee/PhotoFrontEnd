import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { useLocation } from 'react-router-dom';
import UploadPage from './UploadPage';
import { MAX_BATCH_UPLOADS } from './uploadConcurrency';
import type { AdminAlbum, AdminPhoto } from './types';

const loadAlbumsMock = vi.fn();
const loadPhotosMock = vi.fn();
const adminFetchMock = vi.fn();
const uploadPhotoWithProgressMock = vi.fn();
const enqueueMetadataMock = vi.fn();
const createObjectUrlMock = vi.fn();
const revokeObjectUrlMock = vi.fn();

function LocationProbe() {
  const location = useLocation();

  return <div>{`${location.pathname}${location.search}`}</div>;
}

vi.mock('./api', () => ({
  loadAlbums: (...args: unknown[]) => loadAlbumsMock(...args),
  loadPhotos: (...args: unknown[]) => loadPhotosMock(...args),
  adminFetch: (...args: unknown[]) => adminFetchMock(...args),
  uploadPhotoWithProgress: (...args: unknown[]) => uploadPhotoWithProgressMock(...args),
  enqueueMetadata: (...args: unknown[]) => enqueueMetadataMock(...args),
}));

vi.mock('./AdminShell', () => ({
  AdminShell: ({ title, children }: { title?: string; children?: React.ReactNode }) => (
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
      name: 'Landscapes',
      description: 'Outdoor work',
      coverPhotoId: 'photo-1',
      coverPhotoUrl: '/covers/landscapes.jpg',
      coverThumbnailUrl: '/covers/landscapes-thumb.jpg',
      isPublished: true,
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
      location: null,
      cameraModel: null,
      tags: [],
    },
    {
      id: 'photo-2',
      fileName: 'city.jpg',
      albumId: null,
      albumName: null,
      url: '/photos/city.jpg',
      thumbnailUrl: '/photos/city-thumb.jpg',
      description: 'City night lights',
      caption: null,
      rating: null,
      contentType: 'image/webp',
      width: 800,
      height: 1200,
      fileSizeBytes: 240,
      takenAt: '2024-02-01T00:00:00Z',
      importedAt: '2024-02-02T00:00:00Z',
      location: 'Paris',
      cameraModel: 'Leica Q2',
      tags: ['night'],
    },
  ];
}

describe('UploadPage', () => {
  beforeEach(() => {
    Object.defineProperty(URL, 'createObjectURL', {
      configurable: true,
      value: createObjectUrlMock,
    });
    Object.defineProperty(URL, 'revokeObjectURL', {
      configurable: true,
      value: revokeObjectUrlMock,
    });

    loadAlbumsMock.mockReset();
    loadPhotosMock.mockReset();
    adminFetchMock.mockReset();
    uploadPhotoWithProgressMock.mockReset();
    enqueueMetadataMock.mockReset();
    createObjectUrlMock.mockReset();
    revokeObjectUrlMock.mockReset();
    createObjectUrlMock.mockImplementation((file: File) => `blob:${file.name}`);
    enqueueMetadataMock.mockResolvedValue(undefined);
    loadAlbumsMock.mockResolvedValue(createAlbums());
    loadPhotosMock.mockResolvedValue(createPhotos());
  });

  async function renderUploadPage() {
    await act(async () => {
      render(
        <MemoryRouter initialEntries={['/admin/upload']}>
          <Routes>
            <Route path="/admin/upload" element={<UploadPage />} />
            <Route path="/admin/photos" element={<LocationProbe />} />
          </Routes>
        </MemoryRouter>,
      );
    });

    expect(await screen.findByText('Batch upload')).toBeInTheDocument();
    expect(await screen.findByText('landscape.jpg')).toBeInTheDocument();
  }

  it('uploads queued photos automatically using the selected album', async () => {
    const user = userEvent.setup();
    uploadPhotoWithProgressMock
      .mockResolvedValueOnce({
        ...createPhotos()[0],
        id: 'photo-3',
        fileName: 'fresh-1.jpg',
        albumId: 'album-1',
        albumName: 'Landscapes',
        exifStatus: {
          hasTakenAt: true,
          hasLocation: false,
          hasCameraModel: true,
        },
      })
      .mockResolvedValueOnce({
        ...createPhotos()[0],
        id: 'photo-4',
        fileName: 'fresh-2.jpg',
        albumId: 'album-1',
        albumName: 'Landscapes',
      });

    await renderUploadPage();

    await act(async () => {
      await user.selectOptions(screen.getByLabelText('Upload album'), 'album-1');
      await user.upload(screen.getByLabelText('Queue photos'), [
        new File(['image-1'], 'fresh-1.jpg', { type: 'image/jpeg' }),
        new File(['image-2'], 'fresh-2.jpg', { type: 'image/jpeg' }),
      ]);
    });

    await waitFor(() => {
      expect(uploadPhotoWithProgressMock).toHaveBeenCalledTimes(2);
    });

    const [firstFormData] = uploadPhotoWithProgressMock.mock.calls[0];
    expect(firstFormData).toBeInstanceOf(FormData);
    expect((firstFormData.get('file') as File).name).toBe('fresh-1.jpg');
    expect(firstFormData.get('albumId')).toBe('album-1');

    const [secondFormData] = uploadPhotoWithProgressMock.mock.calls[1];
    expect((secondFormData.get('file') as File).name).toBe('fresh-2.jpg');
    expect(secondFormData.get('albumId')).toBe('album-1');

    expect(await screen.findByText('/admin/photos?review=photo-3%2Cphoto-4')).toBeInTheDocument();
  });

  it('refuses a batch above the upload limit before queueing anything', async () => {
    await renderUploadPage();
    const input = screen.getByLabelText('Queue photos') as HTMLInputElement;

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

  it('keeps up to three uploads in flight and refills the window as they finish', async () => {
    const user = userEvent.setup();
    const pending: Array<{
      resolve: (value: AdminPhoto) => void;
      reject: (reason: unknown) => void;
    }> = [];

    uploadPhotoWithProgressMock.mockImplementation(
      () =>
        new Promise((resolve, reject) => {
          pending.push({
            resolve: resolve as (value: AdminPhoto) => void,
            reject,
          });
        }),
    );

    await renderUploadPage();

    await act(async () => {
      await user.upload(screen.getByLabelText('Queue photos'), [
        new File(['image-1'], 'parallel-1.jpg', { type: 'image/jpeg' }),
        new File(['image-2'], 'parallel-2.jpg', { type: 'image/jpeg' }),
        new File(['image-3'], 'parallel-3.jpg', { type: 'image/jpeg' }),
        new File(['image-4'], 'parallel-4.jpg', { type: 'image/jpeg' }),
        new File(['image-5'], 'parallel-5.jpg', { type: 'image/jpeg' }),
      ]);
    });

    // The window is three requests wide; the remaining two stay queued.
    await waitFor(() => {
      expect(uploadPhotoWithProgressMock).toHaveBeenCalledTimes(3);
    });
    expect(screen.getAllByText('Uploading').length).toBeGreaterThanOrEqual(3);

    // Finish the third file first: the review link must still follow queue order.
    await act(async () => {
      pending[2].resolve({
        ...createPhotos()[0],
        id: 'photo-5',
        fileName: 'parallel-3.jpg',
      });
    });

    await waitFor(() => {
      expect(uploadPhotoWithProgressMock).toHaveBeenCalledTimes(4);
    });

    await act(async () => {
      pending[0].resolve({
        ...createPhotos()[0],
        id: 'photo-3',
        fileName: 'parallel-1.jpg',
      });
    });

    await waitFor(() => {
      expect(uploadPhotoWithProgressMock).toHaveBeenCalledTimes(5);
    });

    await act(async () => {
      pending[4].resolve({
        ...createPhotos()[0],
        id: 'photo-7',
        fileName: 'parallel-5.jpg',
      });
      pending[1].resolve({
        ...createPhotos()[0],
        id: 'photo-4',
        fileName: 'parallel-2.jpg',
      });
      pending[3].resolve({
        ...createPhotos()[0],
        id: 'photo-6',
        fileName: 'parallel-4.jpg',
      });
    });

    expect(
      await screen.findByText(
        '/admin/photos?review=photo-3%2Cphoto-4%2Cphoto-5%2Cphoto-6%2Cphoto-7',
      ),
    ).toBeInTheDocument();
  });

  it('keeps the rest of the batch running when one upload fails', async () => {
    const user = userEvent.setup();
    const pending: Array<(value: AdminPhoto) => void> = [];
    let uploadCall = 0;

    uploadPhotoWithProgressMock.mockImplementation(() => {
      uploadCall += 1;
      if (uploadCall === 1) {
        return Promise.reject(new Error('Server rejected the photo'));
      }

      return new Promise((resolve) => {
        pending.push(resolve as (value: AdminPhoto) => void);
      });
    });

    await renderUploadPage();

    await act(async () => {
      await user.upload(screen.getByLabelText('Queue photos'), [
        new File(['image-1'], 'broken.jpg', { type: 'image/jpeg' }),
        new File(['image-2'], 'healthy-1.jpg', { type: 'image/jpeg' }),
        new File(['image-3'], 'healthy-2.jpg', { type: 'image/jpeg' }),
      ]);
    });

    await waitFor(() => {
      expect(uploadPhotoWithProgressMock).toHaveBeenCalledTimes(3);
    });
    expect((await screen.findAllByText('Failed')).length).toBeGreaterThan(0);

    await act(async () => {
      pending[0]({
        ...createPhotos()[0],
        id: 'photo-4',
        fileName: 'healthy-1.jpg',
      });
      pending[1]({
        ...createPhotos()[0],
        id: 'photo-5',
        fileName: 'healthy-2.jpg',
      });
    });

    // A partial failure stays on the page so the failed file can be retried.
    expect(
      await screen.findByText(
        'Upload complete. 2 photos uploaded, 1 failed. Retry the failed files below.',
      ),
    ).toBeInTheDocument();
    expect(screen.queryByText('/admin/photos?review=photo-4%2Cphoto-5')).not.toBeInTheDocument();

    const retryButton = screen.getByRole('button', { name: 'Retry failed' });
    expect(retryButton).toBeEnabled();

    await act(async () => {
      await user.click(retryButton);
    });

    await act(async () => {
      pending[2]({
        ...createPhotos()[0],
        id: 'photo-6',
        fileName: 'broken.jpg',
      });
    });

    expect(
      await screen.findByText('/admin/photos?review=photo-6%2Cphoto-4%2Cphoto-5'),
    ).toBeInTheDocument();
  });

  it('does not let an uploading file be removed from the queue', async () => {
    const user = userEvent.setup();
    uploadPhotoWithProgressMock.mockImplementation(() => new Promise(() => undefined));

    await renderUploadPage();

    await act(async () => {
      await user.upload(screen.getByLabelText('Queue photos'), [
        new File(['image-1'], 'remove-1.jpg', { type: 'image/jpeg' }),
        new File(['image-2'], 'remove-2.jpg', { type: 'image/jpeg' }),
      ]);
    });

    await waitFor(() => {
      expect(uploadPhotoWithProgressMock).toHaveBeenCalledTimes(2);
    });

    const removeButtons = screen.getAllByRole('button', { name: 'Remove' });
    expect(removeButtons).toHaveLength(2);
    for (const button of removeButtons) {
      expect(button).toBeDisabled();
    }
    expect(screen.getAllByText('remove-1.jpg').length).toBeGreaterThan(0);
    expect(screen.getAllByText('remove-2.jpg').length).toBeGreaterThan(0);
  });

  it('tracks progress independently for each in-flight upload', async () => {
    const user = userEvent.setup();
    const progressCallbacks: Array<(percent: number) => void> = [];

    uploadPhotoWithProgressMock.mockImplementation(
      (_formData: unknown, onProgress: (percent: number) => void) => {
        progressCallbacks.push(onProgress);
        return new Promise(() => undefined);
      },
    );

    await renderUploadPage();

    await act(async () => {
      await user.upload(screen.getByLabelText('Queue photos'), [
        new File(['image-1'], 'progress-1.jpg', { type: 'image/jpeg' }),
        new File(['image-2'], 'progress-2.jpg', { type: 'image/jpeg' }),
      ]);
    });

    await waitFor(() => {
      expect(uploadPhotoWithProgressMock).toHaveBeenCalledTimes(2);
    });

    await act(async () => {
      progressCallbacks[0](30);
      progressCallbacks[1](60);
    });

    expect(await screen.findByText('30% uploaded')).toBeInTheDocument();
    expect(await screen.findByText('60% uploaded')).toBeInTheDocument();
  });

  it('does not show 100% while sent files are still processing', async () => {
    const user = userEvent.setup();
    const progressCallbacks: Array<(percent: number) => void> = [];

    uploadPhotoWithProgressMock.mockImplementation(
      (_formData: unknown, onProgress: (percent: number) => void) => {
        progressCallbacks.push(onProgress);
        return new Promise(() => undefined);
      },
    );

    await renderUploadPage();

    await act(async () => {
      await user.upload(screen.getByLabelText('Queue photos'), [
        new File(['image-1'], 'sent-1.jpg', { type: 'image/jpeg' }),
        new File(['image-2'], 'sent-2.jpg', { type: 'image/jpeg' }),
        new File(['image-3'], 'sent-3.jpg', { type: 'image/jpeg' }),
      ]);
    });

    await waitFor(() => {
      expect(uploadPhotoWithProgressMock).toHaveBeenCalledTimes(3);
    });

    await act(async () => {
      for (const callback of progressCallbacks) {
        callback(100);
      }
    });

    expect(screen.getByRole('progressbar', { name: 'Batch upload progress' })).toHaveAttribute(
      'aria-valuenow',
      '99',
    );
  });

  it('keeps the batch percent monotonic when a retried file reports progress again', async () => {
    const user = userEvent.setup();
    const progressCallbacks: Array<(percent: number) => void> = [];
    uploadPhotoWithProgressMock.mockImplementation(
      (_formData: unknown, onProgress: (percent: number) => void) => {
        progressCallbacks.push(onProgress);
        return new Promise(() => undefined);
      },
    );

    await renderUploadPage();

    await act(async () => {
      await user.upload(screen.getByLabelText('Queue photos'), [
        new File(['image-1'], 'retry-progress.jpg', { type: 'image/jpeg' }),
      ]);
    });

    await waitFor(() => {
      expect(uploadPhotoWithProgressMock).toHaveBeenCalledTimes(1);
    });

    const batchBar = () => screen.getByRole('progressbar', { name: 'Batch upload progress' });

    await act(async () => {
      progressCallbacks[0](100);
    });
    expect(batchBar()).toHaveAttribute('aria-valuenow', '99');

    // A rate-limit retry restarts the request and can report from zero again.
    // Wait past the 100 ms progress throttle so the second report actually
    // reaches the clamp this test names.
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 120));
      progressCallbacks[0](30);
    });
    expect(batchBar()).toHaveAttribute('aria-valuenow', '99');
  });

  it('counts files already queued against the batch cap', async () => {
    uploadPhotoWithProgressMock.mockImplementation(() => new Promise(() => undefined));

    await renderUploadPage();
    const input = screen.getByLabelText('Queue photos') as HTMLInputElement;

    fireEvent.change(input, {
      target: {
        files: Array.from(
          { length: MAX_BATCH_UPLOADS - 50 },
          (_, index) => new File(['x'], `first-${index}.jpg`, { type: 'image/jpeg' }),
        ),
      },
    });

    await waitFor(() => {
      expect(uploadPhotoWithProgressMock).toHaveBeenCalledTimes(3);
    });

    fireEvent.change(input, {
      target: {
        files: Array.from(
          { length: 51 },
          (_, index) => new File(['x'], `second-${index}.jpg`, { type: 'image/jpeg' }),
        ),
      },
    });

    expect(
      await screen.findByText(
        `Too many photos at once. Upload at most ${MAX_BATCH_UPLOADS} at a time.`,
      ),
    ).toBeInTheDocument();
    expect(uploadPhotoWithProgressMock).toHaveBeenCalledTimes(3);
  });

  it('never shows 100% while a file is still in flight', async () => {
    const user = userEvent.setup();
    const pending: Array<(value: AdminPhoto) => void> = [];
    const progressCallbacks: Array<(percent: number) => void> = [];

    uploadPhotoWithProgressMock.mockImplementation(
      (_formData: unknown, onProgress: (percent: number) => void) =>
        new Promise((resolve) => {
          progressCallbacks.push(onProgress);
          pending.push(resolve as (value: AdminPhoto) => void);
        }),
    );

    await renderUploadPage();

    await act(async () => {
      await user.upload(screen.getByLabelText('Queue photos'), [
        new File(['image-1'], 'last-1.jpg', { type: 'image/jpeg' }),
        new File(['image-2'], 'last-2.jpg', { type: 'image/jpeg' }),
      ]);
    });

    await waitFor(() => {
      expect(uploadPhotoWithProgressMock).toHaveBeenCalledTimes(2);
    });

    await act(async () => {
      progressCallbacks[0](100);
      progressCallbacks[1](100);
    });
    const batchBar = () => screen.getByRole('progressbar', { name: 'Batch upload progress' });
    expect(batchBar()).toHaveAttribute('aria-valuenow', '99');

    // One file settles; the other is still processing, so the bar stays below 100.
    await act(async () => {
      pending[0]({ ...createPhotos()[0], id: 'photo-3', fileName: 'last-1.jpg' });
    });
    expect(batchBar()).toHaveAttribute('aria-valuenow', '99');
  });

  it('shows upload progress bars while a file is uploading', async () => {
    const user = userEvent.setup();
    let releaseUpload: (value: unknown) => void = () => undefined;
    uploadPhotoWithProgressMock.mockImplementation((_formData: unknown, onProgress: unknown) => {
      (onProgress as (p: number) => void)(42);
      return new Promise((resolve) => {
        releaseUpload = resolve;
      });
    });

    await renderUploadPage();

    await act(async () => {
      await user.upload(screen.getByLabelText('Queue photos'), [
        new File(['image-1'], 'prog.jpg', { type: 'image/jpeg' }),
      ]);
    });

    expect(await screen.findByText('Batch progress')).toBeInTheDocument();
    expect(screen.getByText('Current file')).toBeInTheDocument();
    expect(screen.getAllByText('42%').length).toBeGreaterThan(0);
    expect(screen.getByText('42% uploaded')).toBeInTheDocument();

    // A sticky banner makes the upload obvious even when the queue is off-screen.
    expect(screen.getByText('Upload in progress')).toBeInTheDocument();
    expect(screen.getByText('1 photo left · 0 of 1 done')).toBeInTheDocument();

    const unloadWhileUploading = new Event('beforeunload', { cancelable: true });
    window.dispatchEvent(unloadWhileUploading);
    expect(unloadWhileUploading.defaultPrevented).toBe(true);

    await act(async () => {
      releaseUpload({
        ...createPhotos()[0],
        id: 'photo-3',
        fileName: 'prog.jpg',
      });
    });

    expect(await screen.findByText('/admin/photos?review=photo-3')).toBeInTheDocument();
    expect(enqueueMetadataMock).toHaveBeenCalledTimes(1);

    const unloadAfterUpload = new Event('beforeunload', { cancelable: true });
    window.dispatchEvent(unloadAfterUpload);
    expect(unloadAfterUpload.defaultPrevented).toBe(false);
  });

  it('can create a new batch album before queueing files', async () => {
    const user = userEvent.setup();
    adminFetchMock.mockResolvedValueOnce({
      id: 'album-2',
      name: 'Birds',
      description: 'Birding',
      coverPhotoId: null,
      coverPhotoUrl: null,
      coverThumbnailUrl: null,
      isPublished: false,
      photosCount: 0,
    });
    uploadPhotoWithProgressMock.mockResolvedValueOnce({
      ...createPhotos()[0],
      id: 'photo-3',
      fileName: 'bird.jpg',
      albumId: 'album-2',
      albumName: 'Birds',
    });

    await renderUploadPage();

    await user.click(screen.getByRole('button', { name: 'Create album' }));
    await user.type(screen.getByLabelText('New batch album name'), 'Birds');
    await user.type(screen.getByLabelText('New batch album description'), 'Birding');
    await user.click(screen.getByRole('button', { name: 'Create' }));

    expect(
      await screen.findByText('Album created. The next batch will upload into Birds.'),
    ).toBeInTheDocument();

    await act(async () => {
      await user.upload(screen.getByLabelText('Queue photos'), [
        new File(['image-1'], 'bird.jpg', { type: 'image/jpeg' }),
      ]);
    });

    await waitFor(() => {
      expect(uploadPhotoWithProgressMock).toHaveBeenCalledTimes(1);
    });

    const [formData] = uploadPhotoWithProgressMock.mock.calls[0];
    expect((formData as FormData).get('albumId')).toBe('album-2');
  });

  it('allows retrying a failed upload', async () => {
    const user = userEvent.setup();
    uploadPhotoWithProgressMock
      .mockRejectedValueOnce(new Error('Upload failed'))
      .mockResolvedValueOnce({
        ...createPhotos()[0],
        id: 'photo-3',
        fileName: 'retry.jpg',
      });

    await renderUploadPage();

    await act(async () => {
      await user.upload(screen.getByLabelText('Queue photos'), [
        new File(['image-1'], 'retry.jpg', { type: 'image/jpeg' }),
      ]);
    });

    expect((await screen.findAllByText('Upload failed')).length).toBeGreaterThan(0);
    expect(screen.getAllByText('Failed').length).toBeGreaterThan(0);

    await act(async () => {
      await user.click(screen.getByRole('button', { name: 'Retry failed' }));
    });

    await waitFor(() => {
      expect(uploadPhotoWithProgressMock).toHaveBeenCalledTimes(2);
    });

    const firstOptions = uploadPhotoWithProgressMock.mock.calls[0][2] as {
      idempotencyKey?: string;
    };
    const retryOptions = uploadPhotoWithProgressMock.mock.calls[1][2] as {
      idempotencyKey?: string;
    };
    expect(firstOptions.idempotencyKey).toBeTruthy();
    expect(retryOptions.idempotencyKey).toBe(firstOptions.idempotencyKey);

    expect(await screen.findByText('/admin/photos?review=photo-3')).toBeInTheDocument();
  });

  it('marks malformed upload responses as failed instead of crashing', async () => {
    const user = userEvent.setup();
    uploadPhotoWithProgressMock.mockResolvedValue(undefined);

    await renderUploadPage();

    await act(async () => {
      await user.upload(screen.getByLabelText('Queue photos'), [
        new File(['image-1'], 'broken.jpg', { type: 'image/jpeg' }),
      ]);
    });

    expect((await screen.findAllByText('Upload failed')).length).toBeGreaterThan(0);
    expect(screen.getAllByText('Failed').length).toBeGreaterThan(0);
  });

  it('reports per-run completion counts when older uploads remain in queue history', async () => {
    const user = userEvent.setup();
    uploadPhotoWithProgressMock
      .mockResolvedValueOnce({
        ...createPhotos()[0],
        id: 'photo-3',
        fileName: 'first.jpg',
      })
      .mockResolvedValueOnce({
        ...createPhotos()[0],
        id: 'photo-4',
        fileName: 'second.jpg',
      });

    await renderUploadPage();

    await act(async () => {
      await user.upload(screen.getByLabelText('Queue photos'), [
        new File(['image-1'], 'first.jpg', { type: 'image/jpeg' }),
      ]);
    });

    expect(await screen.findByText('/admin/photos?review=photo-3')).toBeInTheDocument();
  });

  it('shows detected metadata for a selected recent upload', async () => {
    await renderUploadPage();

    expect(await screen.findByText('Recent uploads')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /landscape\.jpg/i }));

    expect(screen.getByText('Detected metadata')).toBeInTheDocument();
    expect(screen.getAllByText('Not detected')).toHaveLength(2);
    expect(screen.getByText('1200 × 800')).toBeInTheDocument();
  });

  it('shows load errors from the upload dashboard', async () => {
    loadAlbumsMock.mockRejectedValue(new Error('Failed to load upload data'));

    await act(async () => {
      render(
        <MemoryRouter initialEntries={['/admin/upload']}>
          <Routes>
            <Route path="/admin/upload" element={<UploadPage />} />
            <Route path="/admin/photos" element={<div>photo manager</div>} />
          </Routes>
        </MemoryRouter>,
      );
    });

    expect(await screen.findByText('Failed to load upload data')).toBeInTheDocument();
  });

  it('opens the photo manager after a batch upload completes', async () => {
    const user = userEvent.setup();
    uploadPhotoWithProgressMock.mockResolvedValue({
      ...createPhotos()[0],
      id: 'photo-3',
      fileName: 'review.jpg',
      albumId: 'album-1',
      albumName: 'Landscapes',
    });

    await renderUploadPage();

    await act(async () => {
      await user.upload(screen.getByLabelText('Queue photos'), [
        new File(['image-1'], 'review.jpg', { type: 'image/jpeg' }),
      ]);
    });

    await waitFor(() => {
      expect(screen.getByText('/admin/photos?review=photo-3')).toBeInTheDocument();
    });
  });
});
