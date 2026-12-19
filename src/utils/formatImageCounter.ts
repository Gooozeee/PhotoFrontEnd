/**
 * One counter format for every lightbox and collection caption.
 *
 * Zero-padded on both sides so the label keeps its width as the count grows
 * (`01 / 03` -> `10 / 12` instead of `1 / 3` -> `10 / 12`), which is also the
 * numbering the rest of the site uses for indices.
 */
export function formatImageCounter(current: number, total: number): string {
  const pad = (value: number) => String(value).padStart(2, '0');
  return `${pad(current)} / ${pad(total)}`;
}
