import { getAccessToken, signOutAdmin } from '../../lib/supabase';
import { storeAdminRedirectMessage } from '../../lib/adminRedirectMessage';
import { resolveApiBaseUrl } from '../../lib/apiBaseUrl';
import type {
  AdminAlbum,
  AdminPhoto,
  CreateAlbumPayload,
  MetadataQueueItem,
  UpdateAlbumPayload,
  UpdatePhotoPayload,
} from './types';

const API_BASE = resolveApiBaseUrl();

/** A limiter window longer than this is surfaced instead of waited out. */
const MAX_AUTO_RATE_LIMIT_RETRY_SECONDS = 30;
/** The message never promises a wait longer than a day. */
const MAX_DISPLAYED_RETRY_AFTER_SECONDS = 86_400;

export class UploadError extends Error {
  readonly retryAfterSeconds: number | null;

  constructor(message: string, retryAfterSeconds: number | null = null) {
    super(message);
    this.name = 'UploadError';
    this.retryAfterSeconds = retryAfterSeconds;
  }
}

function parseRetryAfter(value: string | null): number | null {
  if (!value) {
    return null;
  }

  const seconds = Number(value);
  if (Number.isFinite(seconds) && seconds >= 0) {
    return Math.ceil(seconds);
  }

  const timestamp = Date.parse(value);
  if (Number.isNaN(timestamp)) {
    return null;
  }

  return Math.max(0, Math.ceil((timestamp - Date.now()) / 1000));
}

const METADATA_QUEUE_STATES: MetadataQueueItem['state'][] = [
  'Pending',
  'Processing',
  'Completed',
  'Failed',
];

type RawMetadataQueueItem = Omit<MetadataQueueItem, 'state'> & {
  state: string | number | null;
};

export function normalizeMetadataQueueState(
  state: string | number | null | undefined,
): MetadataQueueItem['state'] {
  if (typeof state === 'number') {
    return METADATA_QUEUE_STATES[state] ?? 'Pending';
  }

  if (typeof state === 'string') {
    const value = state.trim();
    if (value === '') {
      return 'Pending';
    }

    const numeric = Number(value);
    if (Number.isInteger(numeric)) {
      return METADATA_QUEUE_STATES[numeric] ?? 'Pending';
    }

    return (
      METADATA_QUEUE_STATES.find((candidate) => candidate.toLowerCase() === value.toLowerCase()) ??
      'Pending'
    );
  }

  return 'Pending';
}

type AdminFetchOptions = {
  redirectOnAuthFailure?: boolean;
};

function redirectToHomeWithMessage(message: string) {
  storeAdminRedirectMessage(message);
  window.location.href = '/';
}

let signOutPromise: Promise<void> | null = null;

/**
 * Concurrent uploads can receive 401/403 together. Share one sign-out promise
 * so every caller waits for the same teardown before redirecting, and the
 * session is not torn down three times.
 */
function signOutOnce() {
  signOutPromise ??= signOutAdmin()
    .catch(() => undefined)
    .finally(() => {
      signOutPromise = null;
    });

  return signOutPromise;
}

export async function adminFetch<T>(
  path: string,
  init?: RequestInit,
  options: AdminFetchOptions = {},
): Promise<T> {
  const { redirectOnAuthFailure = true } = options;
  const token = getAccessToken();
  const response = await fetch(`${API_BASE}${path}`, {
    ...init,
    headers: {
      Accept: 'application/json',
      ...(init?.body instanceof FormData ? {} : { 'Content-Type': 'application/json' }),
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...(init?.headers ?? {}),
    },
  });

  if (!response.ok) {
    if (response.status === 401) {
      const error = new Error('Admin session missing or expired. Sign in again.');
      await signOutOnce();
      if (redirectOnAuthFailure) {
        redirectToHomeWithMessage(getAdminRedirectMessage(error));
      }
      throw error;
    }

    if (response.status === 403) {
      const error = new Error('Admin access denied for this account.');
      await signOutOnce();
      if (redirectOnAuthFailure) {
        redirectToHomeWithMessage(getAdminRedirectMessage(error));
      }
      throw error;
    }

    throw new Error(`Request failed with ${response.status}`);
  }

  if (response.status === 204) {
    return undefined as T;
  }

  const text = await response.text();
  if (!text) {
    return undefined as T;
  }

  return JSON.parse(text) as Promise<T>;
}

export async function loadAlbums(): Promise<AdminAlbum[]> {
  return adminFetch<AdminAlbum[]>('/api/albums');
}

export async function loadPublishedAlbums(): Promise<AdminAlbum[]> {
  return adminFetch<AdminAlbum[]>('/api/albums/published');
}

export async function loadPhotos(): Promise<AdminPhoto[]> {
  return adminFetch<AdminPhoto[]>('/api/admin/photos');
}

export async function loadMetadataQueue(): Promise<MetadataQueueItem[]> {
  const items = await adminFetch<RawMetadataQueueItem[]>('/api/admin/metadata/queue');
  return items.map((item) => ({
    ...item,
    state: normalizeMetadataQueueState(item.state),
  }));
}

export async function createAlbum(payload: CreateAlbumPayload): Promise<AdminAlbum> {
  return adminFetch<AdminAlbum>('/api/albums', { method: 'POST', body: JSON.stringify(payload) });
}

export async function updateAlbum(id: string, payload: UpdateAlbumPayload): Promise<AdminAlbum> {
  return adminFetch<AdminAlbum>(`/api/albums/${id}`, {
    method: 'PUT',
    body: JSON.stringify(payload),
  });
}

export async function deleteAlbum(id: string): Promise<void> {
  await adminFetch<void>(`/api/albums/${id}`, { method: 'DELETE' });
}

export async function updatePhoto(id: string, payload: UpdatePhotoPayload): Promise<AdminPhoto> {
  return adminFetch<AdminPhoto>(`/api/photos/${id}`, {
    method: 'PUT',
    body: JSON.stringify(payload),
  });
}

/**
 * Changes only the album relation. A full PUT would write the page-load snapshot back over
 * a concurrent metadata write (tags, description, caption); the backend patches the one
 * column instead (TD-60).
 */
export async function updatePhotoAlbum(id: string, albumId: string | null): Promise<AdminPhoto> {
  return adminFetch<AdminPhoto>(`/api/photos/${id}`, {
    method: 'PATCH',
    body: JSON.stringify({ albumId }),
  });
}

export async function deletePhoto(id: string): Promise<void> {
  await adminFetch<void>(`/api/photos/${id}`, { method: 'DELETE' });
}

export async function uploadPhoto(formData: FormData): Promise<AdminPhoto> {
  return adminFetch<AdminPhoto>('/api/photos/upload', { method: 'POST', body: formData });
}

export function uploadPhotoWithProgress(
  formData: FormData,
  onProgress: (percent: number) => void,
  options: AdminFetchOptions & { idempotencyKey?: string } = {},
): Promise<AdminPhoto> {
  return new Promise((resolve, reject) => {
    const { redirectOnAuthFailure = true, idempotencyKey } = options;
    // A request that never settles would hold one of the upload slots forever.
    // Scale with size so a large photo on a slow link is not cut off: assume at
    // least 50 KB/s, with a two-minute floor.
    const file = formData.get('file');
    const fileSizeBytes = file instanceof File ? file.size : 0;
    const timeoutMs = Math.max(120_000, Math.ceil(fileSizeBytes / 50));

    function send(rateLimitRetries: number) {
      const xhr = new XMLHttpRequest();
      // Read the token per attempt: an automatic retry can run up to 30 s after
      // the first call, and Supabase may have refreshed it by then.
      const token = getAccessToken();
      xhr.timeout = timeoutMs;
      xhr.open('POST', `${API_BASE}/api/photos/upload`);
      xhr.setRequestHeader('Accept', 'application/json');
      if (token) {
        xhr.setRequestHeader('Authorization', `Bearer ${token}`);
      }
      // The same key across retries lets the server answer with the photo it already
      // stored instead of creating a duplicate (TD-73).
      if (idempotencyKey) {
        xhr.setRequestHeader('Idempotency-Key', idempotencyKey);
      }

      xhr.upload.addEventListener('progress', (event) => {
        if (event.lengthComputable && event.total > 0) {
          onProgress(Math.round((event.loaded / event.total) * 100));
        }
      });

      xhr.addEventListener('load', () => {
        if (xhr.status >= 200 && xhr.status < 300) {
          const text = xhr.responseText;
          try {
            resolve(text ? (JSON.parse(text) as AdminPhoto) : (undefined as unknown as AdminPhoto));
          } catch {
            reject(new Error('Upload failed'));
          }
          return;
        }

        if (xhr.status === 401) {
          const error = new Error('Admin session missing or expired. Sign in again.');
          void signOutOnce();
          if (redirectOnAuthFailure) {
            redirectToHomeWithMessage(getAdminRedirectMessage(error));
          }
          reject(error);
          return;
        }

        if (xhr.status === 403) {
          const error = new Error('Admin access denied for this account.');
          void signOutOnce();
          if (redirectOnAuthFailure) {
            redirectToHomeWithMessage(getAdminRedirectMessage(error));
          }
          reject(error);
          return;
        }

        if (xhr.status === 429) {
          // `Retry-After` is not CORS-safelisted, so cross-origin builds only
          // see it when the backend exposes it. Never invent a wait: retrying
          // early would hit the same limiter again.
          const retryAfter = parseRetryAfter(xhr.getResponseHeader('Retry-After'));

          // A short limiter window is worth waiting out inside the same slot:
          // the slot stays occupied, so the retry does not add more pressure.
          if (
            retryAfter !== null &&
            retryAfter <= MAX_AUTO_RATE_LIMIT_RETRY_SECONDS &&
            rateLimitRetries < 1
          ) {
            window.setTimeout(() => send(rateLimitRetries + 1), retryAfter * 1000);
            return;
          }

          const displayedRetryAfter =
            retryAfter === null ? null : Math.min(retryAfter, MAX_DISPLAYED_RETRY_AFTER_SECONDS);
          const hint =
            displayedRetryAfter === null
              ? 'Try again shortly.'
              : `Try again in ${displayedRetryAfter}s.`;
          reject(new UploadError(`Too many uploads at once. ${hint}`, displayedRetryAfter));
          return;
        }

        reject(new Error(`Upload failed (${xhr.status}). Retry the file below.`));
      });

      xhr.addEventListener('error', () => reject(new Error('Upload failed')));
      xhr.addEventListener('abort', () => reject(new Error('Upload aborted')));
      xhr.addEventListener('timeout', () => reject(new Error('Upload timed out')));

      xhr.send(formData);
    }

    send(0);
  });
}

export async function enqueueMetadata(): Promise<void> {
  await adminFetch<void>('/api/admin/metadata/enqueue', { method: 'POST' });
}

export async function resetMetadataQueue(): Promise<{ reset: number }> {
  return adminFetch<{ reset: number }>('/api/admin/metadata/reset', { method: 'POST' });
}

export async function verifyAdminSession(): Promise<void> {
  await adminFetch<void>('/api/admin/session', undefined, { redirectOnAuthFailure: false });
}

export function getAdminRedirectMessage(error: unknown): string {
  const message = error instanceof Error ? error.message : '';

  if (message === 'Admin access denied for this account.') {
    return 'This GitHub account is not allowed to access the admin area. You have been signed out.';
  }

  if (message === 'Admin session missing or expired. Sign in again.') {
    return 'Your admin session expired. You have been signed out.';
  }

  return 'Admin access could not be verified. You have been signed out.';
}
