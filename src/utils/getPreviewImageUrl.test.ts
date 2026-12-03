import { describe, expect, it } from 'vitest';
import {
  getImageVariantUrl,
  getPreviewImageUrl,
  getThumbImageUrl,
  getVariantSrcSet,
} from './getPreviewImageUrl';

const FULL =
  'https://wppdrgxdetyuiolvhrex.supabase.co/storage/v1/object/public/photo-backend/photos/abc123/full.webp';
const BASE = FULL.replace('/full.webp', '');

describe('getPreviewImageUrl', () => {
  it('rewrites a thumbnail URL to the preview variant', () => {
    expect(getPreviewImageUrl(`${BASE}/thumb.webp`)).toBe(`${BASE}/preview.webp`);
  });

  it('rewrites a full URL to the preview variant', () => {
    expect(getPreviewImageUrl('https://cdn.example.com/photos/abc123/full.webp')).toBe(
      'https://cdn.example.com/photos/abc123/preview.webp',
    );
  });

  it('is case-insensitive', () => {
    expect(getPreviewImageUrl('https://cdn.example.com/photos/abc123/Thumb.WebP')).toBe(
      'https://cdn.example.com/photos/abc123/preview.webp',
    );
  });

  it('returns non-variant URLs unchanged', () => {
    const original = 'https://cdn.example.com/photos/abc123/original.jpg';
    expect(getPreviewImageUrl(original)).toBe(original);
  });

  it('does not rewrite a variant-looking suffix inside a query string', () => {
    const original = 'https://cdn.example.com/a.webp?next=/full.webp';
    expect(getPreviewImageUrl(original)).toBe(original);
  });

  it('leaves relative paths unchanged', () => {
    expect(getPreviewImageUrl('/photos/abc123/full.webp')).toBe('/photos/abc123/full.webp');
  });

  it('does not rewrite non-http(s) schemes', () => {
    const javascript = 'javascript://cdn.example.com/photos/abc123/full.webp';
    const data = 'data://cdn.example.com/photos/abc123/full.webp';

    expect(getPreviewImageUrl(javascript)).toBe(javascript);
    expect(getImageVariantUrl(data, 'preview')).toBe(data);
  });

  it('passes through protocol-relative and userinfo URLs unchanged', () => {
    const protocolRelative = '//cdn.example.com/photos/abc123/full.webp';
    const userinfo = 'https://user:pw@cdn.example.com/photos/abc123/full.webp';

    expect(getPreviewImageUrl(protocolRelative)).toBe(protocolRelative);
    expect(getPreviewImageUrl(userinfo)).toBe(userinfo);
  });

  it('returns null for nullish input', () => {
    expect(getPreviewImageUrl(null)).toBeNull();
    expect(getPreviewImageUrl(undefined)).toBeNull();
  });
});

describe('getImageVariantUrl', () => {
  it('selects each generated variant', () => {
    expect(getImageVariantUrl(FULL, 'thumb')).toBe(`${BASE}/thumb.webp`);
    expect(getImageVariantUrl(FULL, 'preview')).toBe(`${BASE}/preview.webp`);
    expect(getImageVariantUrl(FULL, 'full')).toBe(FULL);
  });

  it('does not rewrite a URL that is not a stored variant', () => {
    expect(getImageVariantUrl('blur-1', 'preview')).toBe('blur-1');
  });
});

describe('getThumbImageUrl', () => {
  it('selects the thumbnail variant', () => {
    expect(getThumbImageUrl(FULL)).toBe(`${BASE}/thumb.webp`);
  });
});

describe('getVariantSrcSet', () => {
  it('lists the thumbnail and preview with their intrinsic widths', () => {
    expect(getVariantSrcSet(FULL)).toBe(`${BASE}/thumb.webp 300w, ${BASE}/preview.webp 800w`);
  });

  it('can list a single variant', () => {
    expect(getVariantSrcSet(`${BASE}/thumb.webp`, ['preview'])).toBe(`${BASE}/preview.webp 800w`);
  });

  it('reports the real width of a portrait variant', () => {
    expect(getVariantSrcSet(FULL, ['thumb', 'preview'], 900, 1200)).toBe(
      `${BASE}/thumb.webp 225w, ${BASE}/preview.webp 600w`,
    );
  });

  it('does not claim a larger width than a small source', () => {
    expect(getVariantSrcSet(FULL, ['preview'], 700, 467)).toBe(`${BASE}/preview.webp 700w`);
  });

  it('returns undefined for non-variant URLs', () => {
    expect(getVariantSrcSet('/images/alpha.webp')).toBeUndefined();
    expect(getVariantSrcSet(null)).toBeUndefined();
  });

  it('rejects whitespace and commas so a URL cannot inject a srcset candidate', () => {
    expect(
      getVariantSrcSet(
        'https://cdn.example.com/a 300w, https://evil.example.com/photos/x/full.webp',
      ),
    ).toBeUndefined();
    expect(getImageVariantUrl('https://cdn.example.com/a,b/full.webp', 'preview')).toBe(
      'https://cdn.example.com/a,b/full.webp',
    );
  });

  it.each(['\t', '\n', '\r', '\u00a0'])('rejects %j as a srcset separator', (separator) => {
    expect(
      getVariantSrcSet(
        `https://cdn.example.com/a${separator}300w, https://evil.example.com/photos/x/full.webp`,
      ),
    ).toBeUndefined();
  });

  it('falls back to the box widths for zero or negative dimensions', () => {
    expect(getVariantSrcSet(FULL, ['preview'], 0, 0)).toBe(`${BASE}/preview.webp 800w`);
    expect(getVariantSrcSet(FULL, ['preview'], -5, 100)).toBe(`${BASE}/preview.webp 800w`);
  });

  it('never emits a zero descriptor for a very thin source', () => {
    expect(getVariantSrcSet(FULL, ['thumb'], 1, 10000)).toBe(`${BASE}/thumb.webp 1w`);
  });
});
