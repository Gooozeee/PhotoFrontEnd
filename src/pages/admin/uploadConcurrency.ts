/**
 * How many photo uploads a browser sends at once. The backend already stores
 * the variants of one photo in parallel, so one request at a time left the
 * server idle between photos. Three keeps the request pipeline full without
 * exhausting the browser's per-host connection pool or the backend's
 * image-processing CPU.
 */
export const MAX_CONCURRENT_UPLOADS = 3;

/**
 * One drop/queue batch is held in the tab's memory and fanned out to the
 * backend. Refuse a batch this large up front instead of letting an accidental
 * folder drop exhaust the tab.
 */
export const MAX_BATCH_UPLOADS = 200;
export const MAX_BATCH_BYTES = 2 * 1024 * 1024 * 1024;

const BYTES_PER_GIB = 1024 * 1024 * 1024;

export function getUploadBatchError(files: readonly File[]): string | null {
  if (files.length > MAX_BATCH_UPLOADS) {
    return `Too many photos at once. Upload at most ${MAX_BATCH_UPLOADS} at a time.`;
  }

  const totalBytes = files.reduce((total, file) => total + file.size, 0);
  if (totalBytes > MAX_BATCH_BYTES) {
    return `That batch is too large (over ${MAX_BATCH_BYTES / BYTES_PER_GIB} GB). Split it into smaller batches.`;
  }

  return null;
}

/**
 * Run `worker` over `items` with at most `limit` calls in flight, starting the
 * next item as soon as one settles. `worker` owns its error handling so one
 * failed item does not stop the rest of the batch.
 */
export async function runWithConcurrency<T>(
  items: readonly T[],
  limit: number,
  worker: (item: T, index: number) => Promise<void>,
): Promise<void> {
  if (items.length === 0) {
    return;
  }

  const width = Math.max(1, Math.min(limit, items.length));
  let nextIndex = 0;

  async function drain() {
    while (nextIndex < items.length) {
      const index = nextIndex;
      nextIndex += 1;
      await worker(items[index], index);
    }
  }

  await Promise.all(Array.from({ length: width }, () => drain()));
}
