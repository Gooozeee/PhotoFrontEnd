const VARIANT_WIDTHS = { thumb: 300, preview: 800, full: 1920 } as const;
// Absolute http(s) URLs only, with no query, hash, whitespace, comma or userinfo
// in the variant path. The prefix is preserved byte-for-byte, so the host can
// never change. Whitespace and commas are rejected because the result is
// concatenated into a srcset candidate list, where a comma starts another
// candidate; a stored path never contains either, so a rejected URL passes
// through rather than turning into a misleading candidate.
const VARIANT_PATTERN = /^(https?:\/\/[^\s,?#@]+)\/(thumb|preview|full)\.webp$/i;

export type ImageVariant = keyof typeof VARIANT_WIDTHS;

/**
 * Rewrites a stored photo URL to one of the generated variants. Non-variant URLs
 * (bundled assets, already-sized placeholders) pass through unchanged, so the
 * result is only safe as an image source — never as a link or navigation target.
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
 * candidates is deliberate: a grid never fetches the 1920 px original.
 */
export function getVariantSrcSet(
  url: string | null | undefined,
  variants: ImageVariant[] = ['thumb', 'preview'],
  width?: number | null,
  height?: number | null,
): string | undefined {
  if (!url || !VARIANT_PATTERN.test(url)) return undefined;

  // The processor fits each variant into an N×N box and never upscales, so a
  // portrait image's variant is narrower than its box and a small photo stays at
  // its own width. The `w` descriptor must be the real pixel width, or a browser
  // picks a 225 px portrait thumb for a 300 px tile. Missing, zero or negative
  // dimensions fall back to the box width instead of emitting `0w`/`-5w`.
  const widthValue = Number(width);
  const heightValue = Number(height);
  const longEdge =
    Number.isFinite(widthValue) && widthValue > 0 && Number.isFinite(heightValue) && heightValue > 0
      ? Math.max(widthValue, heightValue)
      : 0;

  return variants
    .map((variant) => {
      const size = VARIANT_WIDTHS[variant];
      const variantWidth =
        longEdge > 0 ? Math.max(1, Math.round(widthValue * Math.min(1, size / longEdge))) : size;
      return `${getImageVariantUrl(url, variant)} ${variantWidth}w`;
    })
    .join(', ');
}
