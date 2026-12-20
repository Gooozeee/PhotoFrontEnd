/**
 * One UUID per file attempt, sent as `Idempotency-Key`. A retry must reuse it so the
 * backend can answer with the photo a timed-out first attempt already stored instead
 * of creating a duplicate (TD-73).
 */
export function createUploadKey(): string {
  const cryptoApi = globalThis.crypto;
  if (cryptoApi && typeof cryptoApi.randomUUID === 'function') {
    return cryptoApi.randomUUID();
  }

  // Old browsers without randomUUID still get an RFC 4122 v4 shape; the backend
  // only needs a stable unique UUID per file.
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (char) => {
    const value = Math.floor(Math.random() * 16);
    return (char === 'x' ? value : (value & 0x3) | 0x8).toString(16);
  });
}

/**
 * The key for a file dropped again in this tab: the same name, size and modification
 * time is the same file, so a manual re-drop after a failure retries instead of
 * duplicating. A different file always gets a new key.
 */
export function getUploadKey(cache: Map<string, string>, file: File): string {
  const identity = fileIdentity(file);
  const existing = cache.get(identity);
  if (existing) {
    return existing;
  }

  const key = createUploadKey();
  cache.set(identity, key);
  return key;
}

/**
 * Drops the cached key once the upload succeeded: an intentional re-upload of the same
 * file later in the session is a new photo, not a retry.
 */
export function forgetUploadKey(cache: Map<string, string>, file: File): void {
  cache.delete(fileIdentity(file));
}

function fileIdentity(file: File): string {
  return `${file.name}:${file.size}:${file.lastModified}`;
}
