import { describe, expect, it } from 'vitest';
import { createUploadKey, forgetUploadKey, getUploadKey } from './uploadIdempotency';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function file(name: string, size = 3, lastModified = 1_700_000_000_000): File {
  return new File([new Uint8Array(size)], name, { lastModified });
}

describe('upload idempotency keys', () => {
  it('creates a UUID', () => {
    expect(createUploadKey()).toMatch(UUID);
  });

  it('reuses the key for the same file dropped again', () => {
    const cache = new Map<string, string>();
    const first = getUploadKey(cache, file('beach.jpg'));
    const retry = getUploadKey(cache, file('beach.jpg'));

    expect(retry).toBe(first);
  });

  it('gives a different file a different key', () => {
    const cache = new Map<string, string>();
    const first = getUploadKey(cache, file('beach.jpg'));
    const otherName = getUploadKey(cache, file('city.jpg'));
    const otherBytes = getUploadKey(cache, file('beach.jpg', 4));

    expect(otherName).not.toBe(first);
    expect(otherBytes).not.toBe(first);
  });

  it('starts a new key after the upload succeeded', () => {
    const cache = new Map<string, string>();
    const first = getUploadKey(cache, file('beach.jpg'));

    forgetUploadKey(cache, file('beach.jpg'));

    expect(getUploadKey(cache, file('beach.jpg'))).not.toBe(first);
  });
});
