// Kept out of SizeSlider.tsx so that file exports a component only: a module that
// mixes a component with plain functions defeats React fast refresh.
const STORAGE_KEY = "admin.library.thumbSize";
export const MIN_SIZE = 20;
export const MAX_SIZE = 100;

function clamp(value: number) {
  if (Number.isNaN(value)) return 50;
  return Math.min(MAX_SIZE, Math.max(MIN_SIZE, value));
}

export function loadThumbSize(defaultValue = 50): number {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (raw === null) return defaultValue;
    return clamp(Number(raw));
  } catch {
    return defaultValue;
  }
}

export function saveThumbSize(value: number): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, String(value));
  } catch {
    // storage unavailable; ignore
  }
}

export function thumbSizePixels(value: number): number {
  return Math.floor(64 + (clamp(value) / 100) * 288);
}
