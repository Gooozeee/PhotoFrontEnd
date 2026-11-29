const MAX_CAPTION_CHARS = 80;

export function clampCaption(
  caption: string | null | undefined,
  maxChars = MAX_CAPTION_CHARS,
): string | null {
  if (!caption) return null;
  const trimmed = caption.trim();
  if (!trimmed) return null;
  if (trimmed.length <= maxChars) return trimmed;
  return `${trimmed.slice(0, maxChars).trimEnd()}…`;
}
