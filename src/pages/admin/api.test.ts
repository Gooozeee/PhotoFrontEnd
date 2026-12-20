import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('../../lib/apiBaseUrl', () => ({
  resolveApiBaseUrl: () => 'http://localhost:5000',
}));

const getAccessTokenMock = vi.fn();
const signOutAdminMock = vi.fn();

vi.mock('../../lib/supabase', () => ({
  getAccessToken: () => getAccessTokenMock(),
  signOutAdmin: () => signOutAdminMock(),
}));

class FakeXhr {
  static instance: FakeXhr | null = null;
  static instances: FakeXhr[] = [];
  timeout = 0;
  status = 0;
  responseText = '';
  responseHeaders = new Map<string, string>();
  upload = { addEventListener: vi.fn() };
  listeners = new Map<string, () => void>();
  open = vi.fn();
  setRequestHeader = vi.fn();
  send = vi.fn();

  constructor() {
    FakeXhr.instance = this;
    FakeXhr.instances.push(this);
  }

  getResponseHeader(name: string) {
    return this.responseHeaders.get(name.toLowerCase()) ?? null;
  }

  addEventListener(event: string, callback: () => void) {
    this.listeners.set(event, callback);
  }
}

function stubXhr() {
  FakeXhr.instance = null;
  FakeXhr.instances = [];
  vi.stubGlobal('XMLHttpRequest', FakeXhr);
  return FakeXhr;
}

describe('admin api', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
    window.sessionStorage.clear();
    getAccessTokenMock.mockReset();
    signOutAdminMock.mockReset();
    getAccessTokenMock.mockReturnValue('token-123');
    signOutAdminMock.mockResolvedValue(undefined);
  });

  it('adds the bearer token to admin requests', async () => {
    const fetchMock = vi.spyOn(globalThis, 'fetch').mockResolvedValue(
      new Response(JSON.stringify([{ id: '1' }]), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      }),
    );
    const mod = await import('./api');

    await mod.loadPhotos();

    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(fetchMock.mock.calls[0]?.[0]).toContain('/api/admin/photos');
    const headers = new Headers(fetchMock.mock.calls[0]?.[1]?.headers);
    expect(headers.get('Authorization')).toBe('Bearer token-123');
  });

  it('returns all albums for the admin pages', async () => {
    const fetchMock = vi.spyOn(globalThis, 'fetch').mockResolvedValue(
      new Response(JSON.stringify([]), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      }),
    );
    const mod = await import('./api');

    await mod.loadAlbums();

    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(fetchMock.mock.calls[0]?.[0]).toContain('/api/albums');
  });

  it('loads published albums for public selectors', async () => {
    const fetchMock = vi.spyOn(globalThis, 'fetch').mockResolvedValue(
      new Response(JSON.stringify([]), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      }),
    );
    const mod = await import('./api');

    await mod.loadPublishedAlbums();

    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(fetchMock.mock.calls[0]?.[0]).toContain('/api/albums/published');
  });

  it('maps 401 responses to a session error', async () => {
    const originalLocation = window.location;
    Object.defineProperty(window, 'location', {
      configurable: true,
      value: { href: '' },
    });
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(new Response('', { status: 401 }));
    const mod = await import('./api');

    await expect(mod.loadPhotos()).rejects.toThrow(
      'Admin session missing or expired. Sign in again.',
    );
    expect(signOutAdminMock).toHaveBeenCalledTimes(1);
    expect(window.location.href).toBe('/');
    expect(window.sessionStorage.getItem('adminRedirectMessage')).toBe(
      'Your admin session expired. You have been signed out.',
    );

    Object.defineProperty(window, 'location', {
      configurable: true,
      value: originalLocation,
    });
  });

  it('signs out once when two requests expire together', async () => {
    const originalLocation = window.location;
    Object.defineProperty(window, 'location', {
      configurable: true,
      value: { href: '' },
    });
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(new Response('', { status: 401 }));

    let releaseSignOut: () => void = () => undefined;
    signOutAdminMock.mockImplementation(
      () =>
        new Promise<void>((resolve) => {
          releaseSignOut = resolve;
        }),
    );

    const mod = await import('./api');
    const requests = Promise.allSettled([mod.loadPhotos(), mod.loadAlbums()]);

    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(signOutAdminMock).toHaveBeenCalledTimes(1);
    expect(window.location.href).toBe('');

    releaseSignOut();
    await requests;
    expect(window.location.href).toBe('/');

    Object.defineProperty(window, 'location', {
      configurable: true,
      value: originalLocation,
    });
  });

  it('maps 403 responses to an access error', async () => {
    const originalLocation = window.location;
    Object.defineProperty(window, 'location', {
      configurable: true,
      value: { href: '' },
    });
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(new Response('', { status: 403 }));
    const mod = await import('./api');

    await expect(mod.loadPhotos()).rejects.toThrow('Admin access denied for this account.');
    expect(signOutAdminMock).toHaveBeenCalledTimes(1);
    expect(window.location.href).toBe('/');
    expect(window.sessionStorage.getItem('adminRedirectMessage')).toBe(
      'This GitHub account is not allowed to access the admin area. You have been signed out.',
    );

    Object.defineProperty(window, 'location', {
      configurable: true,
      value: originalLocation,
    });
  });

  it('does not hard redirect while verifying the admin session', async () => {
    const originalLocation = window.location;
    Object.defineProperty(window, 'location', {
      configurable: true,
      value: { href: '' },
    });
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(new Response('', { status: 401 }));
    const mod = await import('./api');

    await expect(mod.verifyAdminSession()).rejects.toThrow(
      'Admin session missing or expired. Sign in again.',
    );
    expect(signOutAdminMock).toHaveBeenCalledTimes(1);
    expect(window.location.href).toBe('');
    expect(window.sessionStorage.getItem('adminRedirectMessage')).toBeNull();

    Object.defineProperty(window, 'location', {
      configurable: true,
      value: originalLocation,
    });
  });

  it('checks admin session with the dedicated endpoint', async () => {
    const fetchMock = vi
      .spyOn(globalThis, 'fetch')
      .mockResolvedValue(new Response(null, { status: 204 }));
    const mod = await import('./api');

    await mod.verifyAdminSession();

    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(fetchMock.mock.calls[0]?.[0]).toContain('/api/admin/session');
  });

  it('does not force json content type for form data uploads', async () => {
    const fetchMock = vi.spyOn(globalThis, 'fetch').mockResolvedValue(
      new Response(JSON.stringify({ ok: true }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      }),
    );
    const mod = await import('./api');

    await mod.adminFetch('/api/photos/upload', {
      method: 'POST',
      body: new FormData(),
    });

    const headers = new Headers(fetchMock.mock.calls[0]?.[1]?.headers);
    expect(headers.get('Content-Type')).toBeNull();
    expect(headers.get('Authorization')).toBe('Bearer token-123');
  });

  it('times out an upload that never settles', async () => {
    const Xhr = stubXhr();
    const mod = await import('./api');

    const upload = mod.uploadPhotoWithProgress(new FormData(), () => undefined);
    const xhr = Xhr.instance!;

    expect(xhr.timeout).toBe(120_000);
    xhr.listeners.get('timeout')?.();

    await expect(upload).rejects.toThrow('Upload timed out');
    vi.unstubAllGlobals();
  });

  it('scales the upload timeout with the file size', async () => {
    const Xhr = stubXhr();
    const mod = await import('./api');
    const form = new FormData();
    form.append('file', new File([new Uint8Array(8_000_000)], 'large.jpg'));

    const upload = mod.uploadPhotoWithProgress(form, () => undefined);
    const xhr = Xhr.instance!;

    expect(xhr.timeout).toBe(160_000);
    xhr.listeners.get('timeout')?.();

    await expect(upload).rejects.toThrow('Upload timed out');
    vi.unstubAllGlobals();
  });

  it('sends the per-file idempotency key with the upload', async () => {
    const Xhr = stubXhr();
    const mod = await import('./api');

    const upload = mod.uploadPhotoWithProgress(new FormData(), () => undefined, {
      idempotencyKey: '11111111-1111-4111-8111-111111111111',
    });
    const xhr = Xhr.instance!;

    expect(xhr.setRequestHeader).toHaveBeenCalledWith(
      'Idempotency-Key',
      '11111111-1111-4111-8111-111111111111',
    );

    xhr.status = 200;
    xhr.responseText = JSON.stringify({ id: 'photo-1' });
    xhr.listeners.get('load')?.();
    await expect(upload).resolves.toEqual({ id: 'photo-1' });
    vi.unstubAllGlobals();
  });

  it('omits the idempotency header when no key is given', async () => {
    const Xhr = stubXhr();
    const mod = await import('./api');

    const upload = mod.uploadPhotoWithProgress(new FormData(), () => undefined);
    const xhr = Xhr.instance!;

    expect(xhr.setRequestHeader).not.toHaveBeenCalledWith('Idempotency-Key', expect.anything());
    xhr.listeners.get('timeout')?.();
    await expect(upload).rejects.toThrow('Upload timed out');
    vi.unstubAllGlobals();
  });

  it('patches only the album of a photo', async () => {
    const fetchMock = vi.spyOn(globalThis, 'fetch').mockResolvedValue(
      new Response(JSON.stringify({ id: 'photo-1', albumId: 'album-2' }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      }),
    );
    const mod = await import('./api');

    await mod.updatePhotoAlbum('photo-1', 'album-2');

    expect(fetchMock.mock.calls[0]?.[0]).toContain('/api/photos/photo-1');
    const init = fetchMock.mock.calls[0]?.[1];
    expect(init?.method).toBe('PATCH');
    expect(JSON.parse(String(init?.body))).toEqual({ albumId: 'album-2' });
  });

  it('surfaces a long rate limit with the Retry-After wait', async () => {
    const Xhr = stubXhr();
    const mod = await import('./api');

    const upload = mod.uploadPhotoWithProgress(new FormData(), () => undefined);
    const xhr = Xhr.instance!;
    xhr.status = 429;
    xhr.responseHeaders.set('retry-after', '45');
    xhr.listeners.get('load')?.();

    await expect(upload).rejects.toMatchObject({
      name: 'UploadError',
      retryAfterSeconds: 45,
      message: 'Too many uploads at once. Try again in 45s.',
    });
    expect(Xhr.instances).toHaveLength(1);
    vi.unstubAllGlobals();
  });

  it('waits out a short rate limit and retries the upload once', async () => {
    vi.useFakeTimers();
    const Xhr = stubXhr();
    const mod = await import('./api');

    const upload = mod.uploadPhotoWithProgress(new FormData(), () => undefined);
    const first = Xhr.instance!;
    first.status = 429;
    first.responseHeaders.set('retry-after', '2');
    first.listeners.get('load')?.();

    expect(Xhr.instances).toHaveLength(1);

    await vi.advanceTimersByTimeAsync(2000);

    const second = Xhr.instance!;
    expect(second).not.toBe(first);
    second.status = 200;
    second.responseText = JSON.stringify({ id: 'photo-3' });
    second.listeners.get('load')?.();

    await expect(upload).resolves.toEqual({ id: 'photo-3' });
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it('surfaces a rate limit without a readable header and does not retry', async () => {
    const Xhr = stubXhr();
    const mod = await import('./api');

    const upload = mod.uploadPhotoWithProgress(new FormData(), () => undefined);
    const xhr = Xhr.instance!;
    xhr.status = 429;
    xhr.listeners.get('load')?.();

    await expect(upload).rejects.toMatchObject({
      name: 'UploadError',
      retryAfterSeconds: null,
      message: 'Too many uploads at once. Try again shortly.',
    });
    expect(Xhr.instances).toHaveLength(1);
    vi.unstubAllGlobals();
  });

  it('does not retry a rate limit more than once', async () => {
    vi.useFakeTimers();
    const Xhr = stubXhr();
    const mod = await import('./api');

    const upload = mod.uploadPhotoWithProgress(new FormData(), () => undefined);
    const first = Xhr.instance!;
    first.status = 429;
    first.responseHeaders.set('retry-after', '2');
    first.listeners.get('load')?.();

    await vi.advanceTimersByTimeAsync(2000);

    const second = Xhr.instance!;
    second.status = 429;
    second.responseHeaders.set('retry-after', '2');
    second.listeners.get('load')?.();

    await expect(upload).rejects.toMatchObject({
      name: 'UploadError',
      retryAfterSeconds: 2,
    });
    expect(Xhr.instances).toHaveLength(2);
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it('surfaces a rate-limit date further away than the retry window', async () => {
    const Xhr = stubXhr();
    const mod = await import('./api');

    const upload = mod.uploadPhotoWithProgress(new FormData(), () => undefined);
    const xhr = Xhr.instance!;
    xhr.status = 429;
    xhr.responseHeaders.set('retry-after', new Date(Date.now() + 120_000).toUTCString());
    xhr.listeners.get('load')?.();

    await expect(upload).rejects.toMatchObject({ name: 'UploadError' });
    expect(Xhr.instances).toHaveLength(1);
    vi.unstubAllGlobals();
  });

  it('omits the authorization header when no access token is available', async () => {
    getAccessTokenMock.mockReturnValue(null);
    const fetchMock = vi.spyOn(globalThis, 'fetch').mockResolvedValue(
      new Response(JSON.stringify([]), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      }),
    );
    const mod = await import('./api');

    await mod.loadPhotos();

    const headers = new Headers(fetchMock.mock.calls[0]?.[1]?.headers);
    expect(headers.get('Authorization')).toBeNull();
  });

  it('loads the metadata queue', async () => {
    const fetchMock = vi.spyOn(globalThis, 'fetch').mockResolvedValue(
      new Response(JSON.stringify([{ photoId: 'p1', state: 'Pending', attempts: 0 }]), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      }),
    );
    const mod = await import('./api');

    const queue = await mod.loadMetadataQueue();

    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(fetchMock.mock.calls[0]?.[0]).toContain('/api/admin/metadata/queue');
    expect(queue[0]?.state).toBe('Pending');
  });

  it('normalizes numeric metadata queue states from serverless responses', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(
      new Response(
        JSON.stringify([
          { photoId: 'p1', state: 0 },
          { photoId: 'p2', state: 1 },
          { photoId: 'p3', state: 2 },
          { photoId: 'p4', state: 3 },
        ]),
        {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        },
      ),
    );
    const mod = await import('./api');

    const queue = await mod.loadMetadataQueue();

    expect(queue.map((item) => item.state)).toEqual([
      'Pending',
      'Processing',
      'Completed',
      'Failed',
    ]);
  });

  it('normalizes mixed-case, numeric-string, and unknown metadata states', async () => {
    const mod = await import('./api');

    expect(mod.normalizeMetadataQueueState('failed')).toBe('Failed');
    expect(mod.normalizeMetadataQueueState(' COMPLETED ')).toBe('Completed');
    expect(mod.normalizeMetadataQueueState('2')).toBe('Completed');
    expect(mod.normalizeMetadataQueueState(99)).toBe('Pending');
    expect(mod.normalizeMetadataQueueState(null)).toBe('Pending');
    expect(mod.normalizeMetadataQueueState('something-else')).toBe('Pending');
  });

  it('posts to enqueue missing metadata', async () => {
    const fetchMock = vi
      .spyOn(globalThis, 'fetch')
      .mockResolvedValue(new Response(null, { status: 202 }));
    const mod = await import('./api');

    await mod.enqueueMetadata();

    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(fetchMock.mock.calls[0]?.[0]).toContain('/api/admin/metadata/enqueue');
    expect(fetchMock.mock.calls[0]?.[1]?.method).toBe('POST');
  });

  it('posts to reset failed metadata jobs and returns the reset count', async () => {
    const fetchMock = vi.spyOn(globalThis, 'fetch').mockResolvedValue(
      new Response(JSON.stringify({ reset: 4 }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      }),
    );
    const mod = await import('./api');

    const result = await mod.resetMetadataQueue();

    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(fetchMock.mock.calls[0]?.[0]).toContain('/api/admin/metadata/reset');
    expect(fetchMock.mock.calls[0]?.[1]?.method).toBe('POST');
    expect(result.reset).toBe(4);
  });

  it('maps unknown request failures to a generic error', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(new Response('', { status: 500 }));
    const mod = await import('./api');

    await expect(mod.loadPhotos()).rejects.toThrow('Request failed with 500');
  });

  it('maps redirect messages for denied, expired, and unknown admin errors', async () => {
    const mod = await import('./api');

    expect(mod.getAdminRedirectMessage(new Error('Admin access denied for this account.'))).toBe(
      'This GitHub account is not allowed to access the admin area. You have been signed out.',
    );
    expect(
      mod.getAdminRedirectMessage(new Error('Admin session missing or expired. Sign in again.')),
    ).toBe('Your admin session expired. You have been signed out.');
    expect(mod.getAdminRedirectMessage(new Error('Unexpected failure'))).toBe(
      'Admin access could not be verified. You have been signed out.',
    );
    expect(mod.getAdminRedirectMessage('plain string error')).toBe(
      'Admin access could not be verified. You have been signed out.',
    );
  });
});
