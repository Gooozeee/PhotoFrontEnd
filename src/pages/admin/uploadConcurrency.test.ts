import { describe, expect, it } from 'vitest';
import {
  getUploadBatchError,
  MAX_BATCH_BYTES,
  MAX_BATCH_UPLOADS,
  MAX_CONCURRENT_UPLOADS,
  runWithConcurrency,
} from './uploadConcurrency';

function fileOfSize(name: string, size: number) {
  const file = new File(['x'], name, { type: 'image/jpeg' });
  Object.defineProperty(file, 'size', { value: size });
  return file;
}

function flush() {
  return new Promise((resolve) => setTimeout(resolve, 0));
}

describe('uploadConcurrency', () => {
  it('caps a batch by file count', () => {
    const files = Array.from(
      { length: MAX_BATCH_UPLOADS + 1 },
      (_, index) => new File(['x'], `${index}.jpg`, { type: 'image/jpeg' }),
    );

    expect(getUploadBatchError(files)).toBe(
      `Too many photos at once. Upload at most ${MAX_BATCH_UPLOADS} per batch.`,
    );
  });

  it('caps a batch by total bytes', () => {
    expect(getUploadBatchError([fileOfSize('huge.jpg', MAX_BATCH_BYTES + 1)])).toBe(
      'That batch is too large (over 2 GB). Split it into smaller batches.',
    );
  });

  it('accepts a batch inside both caps', () => {
    expect(getUploadBatchError([fileOfSize('ok.jpg', 1024)])).toBeNull();
  });

  it('runs no more than the window and starts the next item as one settles', async () => {
    const releases: Array<() => void> = [];
    let active = 0;
    let peak = 0;

    const run = runWithConcurrency([1, 2, 3, 4, 5], MAX_CONCURRENT_UPLOADS, async () => {
      active += 1;
      peak = Math.max(peak, active);
      await new Promise<void>((resolve) => releases.push(resolve));
      active -= 1;
    });

    await flush();
    expect(peak).toBe(MAX_CONCURRENT_UPLOADS);
    expect(releases).toHaveLength(MAX_CONCURRENT_UPLOADS);

    for (let settled = 0; settled < 5; settled += 1) {
      releases.shift()?.();
      await flush();
    }

    await run;
    expect(peak).toBe(MAX_CONCURRENT_UPLOADS);
    expect(releases).toHaveLength(0);
  });

  it('runs one item when the caller passes a zero window', async () => {
    const seen: number[] = [];
    await runWithConcurrency([1, 2], 0, async (item) => {
      seen.push(item);
    });

    expect(seen).toEqual([1, 2]);
  });

  it('resolves an empty batch without calling the worker', async () => {
    let calls = 0;
    await runWithConcurrency([], 3, async () => {
      calls += 1;
    });

    expect(calls).toBe(0);
  });
});
