const VARIANT_WIDTHS = { thumb: 300, preview: 800, full: 1920 } as const;
// Absolute http(s)-style URLs only, with no query or hash in the variant path. The
// prefix is preserved byte-for-byte, so the host can never change.
const VARIANT_PATTERN = /^([a-z][a-z0-9+.-]*:\/\/[^?#]+)\/(thumb|preview|full)\.webp$/i;

export type ImageVariant = keyof typeof VARIANT_WIDTHS;

/**
 * Rewrites a stored photo URL to one of the generated variants. Non-variant URLs
 * (bundled assets, already-sized placeholders) pass through unchanged.
 */
export function getImageVariantUrl(
  url: string | null | undefined,
  variant: ImageVariant,
): string | null {
  if (!url) return null;

  const match = url.match(VARIANT_PATTERN);
  if (!match) return url;

  return `${match[1]}/${variant}.webp`;
}

export function getThumbImageUrl(url: string | null | undefined): string | null {
  return getImageVariantUrl(url, 'thumb');
}

export function getPreviewImageUrl(url: string | null | undefined): string | null {
  return getImageVariantUrl(url, 'preview');
}

/**
 * Responsive candidate list for a stored photo. Keeping `full` out of grid
 * candidates is deliberate: it is only fetched when the lightbox asks for it.
 */
export function getVariantSrcSet(
  url: string | null | undefined,
  variants: ImageVariant[] = ['thumb', 'preview'],
): string | undefined {
  if (!url || !VARIANT_PATTERN.test(url)) return undefined;

  return variants
    .map((variant) => `${getImageVariantUrl(url, variant)} ${VARIANT_WIDTHS[variant]}w`)
    .join(', ');
}
