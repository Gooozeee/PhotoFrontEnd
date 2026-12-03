import type { GalleryAlbum, GalleryPhoto } from '../hooks/useImageGallery';

export type SmartCollectionKind = 'similar' | 'time' | 'theme';

export interface SmartCollection {
  id: string;
  kind: SmartCollectionKind;
  title: string;
  reason: string;
  score: number;
  photos: GalleryPhoto[];
  cover: GalleryPhoto;
  albumNames: string[];
  tags: string[];
  relatedAlbums: GalleryAlbum[];
}

/** A seed photo and the ids returned by the persisted embedding index. */
export interface SimilarityGroup {
  seedId: string;
  photoIds: string[];
}

export interface BuildSmartCollectionsInput {
  albums: GalleryAlbum[];
  photos: GalleryPhoto[];
  similarityGroups?: SimilarityGroup[];
  limit?: number;
}

const MIN_COLLECTION_PHOTOS = 4;
const MIN_TIME_PHOTOS = 4;
const TIME_GAP_MS = 36 * 60 * 60 * 1000;
const RELATED_ALBUM_WINDOW_MS = 14 * 24 * 60 * 60 * 1000;
const DEFAULT_LIMIT = 6;
const MAX_PER_KIND = 2;
const MAX_THEMES = 3;
const MAX_TIME_RUNS = 4;
const OVERLAP_LIMIT = 0.6;
const GENERIC_TAG_SHARE = 0.8;

const MONTHS = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];

const STOP_WORDS = new Set([
  'about',
  'after',
  'again',
  'against',
  'all',
  'along',
  'also',
  'among',
  'and',
  'another',
  'any',
  'are',
  'around',
  'because',
  'been',
  'before',
  'behind',
  'being',
  'between',
  'both',
  'but',
  'can',
  'could',
  'did',
  'does',
  'during',
  'each',
  'for',
  'from',
  'had',
  'has',
  'have',
  'her',
  'his',
  'how',
  'into',
  'its',
  'itself',
  'more',
  'most',
  'much',
  'near',
  'not',
  'off',
  'only',
  'onto',
  'other',
  'our',
  'out',
  'over',
  'same',
  'some',
  'such',
  'than',
  'that',
  'the',
  'their',
  'them',
  'then',
  'there',
  'these',
  'they',
  'this',
  'those',
  'through',
  'under',
  'until',
  'very',
  'was',
  'were',
  'what',
  'when',
  'where',
  'which',
  'while',
  'who',
  'why',
  'will',
  'with',
  'within',
  'without',
  'would',
  'you',
  'your',
]);

const GENERIC_TAGS = new Set([
  'ai',
  'artificial intelligence',
  'image',
  'images',
  'photo',
  'photograph',
  'photography',
  'photos',
  'picture',
  'pictures',
]);

const WORD_PATTERN = /[a-z0-9]+/g;

function addTerm(vector: Map<string, number>, term: string, weight: number) {
  const normalized = term.trim().toLowerCase();
  if (normalized.length < 3 || STOP_WORDS.has(normalized)) return;
  vector.set(normalized, (vector.get(normalized) ?? 0) + weight);
}

function addWords(vector: Map<string, number>, value: string | null | undefined, weight: number) {
  if (!value) return;
  for (const word of value.toLowerCase().match(WORD_PATTERN) ?? []) {
    addTerm(vector, word, weight);
  }
}

/**
 * Sparse text vector from the metadata that is already persisted for a photo.
 * Tags carry the strongest signal, then the location, then free text.
 */
export function buildPhotoVector(photo: GalleryPhoto): Map<string, number> {
  const vector = new Map<string, number>();

  for (const tag of photo.tags) {
    addTerm(vector, tag, 3);
    addWords(vector, tag, 1);
  }

  addWords(vector, photo.location, 2);
  addWords(vector, photo.caption, 1);
  addWords(vector, photo.description, 1);

  return vector;
}

/** Cosine similarity between two sparse vectors. */
export function cosineSimilarity(a: Map<string, number>, b: Map<string, number>): number {
  let dot = 0;
  let normA = 0;
  let normB = 0;

  for (const [term, weight] of a) {
    normA += weight * weight;
    const other = b.get(term);
    if (other) dot += weight * other;
  }

  for (const weight of b.values()) {
    normB += weight * weight;
  }

  if (normA === 0 || normB === 0) return 0;
  return dot / Math.sqrt(normA * normB);
}

export function normalizeTag(tag: string): string {
  return tag.trim().toLowerCase().replace(/\s+/g, ' ');
}

function titleCase(value: string): string {
  return value
    .split(' ')
    .map((word) => {
      if (word.length === 0) return word;
      // Keep saved acronyms ("JDM", "GIF") and already-cased tags intact.
      if (word !== word.toLowerCase()) return word;
      return word[0].toUpperCase() + word.slice(1);
    })
    .join(' ');
}

function stableHash(value: string): string {
  let hash = 5381;
  for (let index = 0; index < value.length; index += 1) {
    hash = (hash * 33) ^ value.charCodeAt(index);
  }
  return (hash >>> 0).toString(36);
}

function parseDate(value: string | null | undefined): Date | null {
  if (!value) return null;
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return null;

  // A wrong camera clock should not create a 1970 or 2035 trip. Keep a year of
  // headroom for a camera that is slightly ahead.
  const time = date.getTime();
  if (date.getUTCFullYear() < 1900) return null;
  if (time > Date.now() + 365 * 24 * 60 * 60 * 1000) return null;

  return date;
}

function monthYear(date: Date): string {
  return `${MONTHS[date.getUTCMonth()]} ${date.getUTCFullYear()}`;
}

function uniqueValues(values: Array<string | null | undefined>): string[] {
  const seen = new Set<string>();
  const result: string[] = [];

  for (const value of values) {
    const trimmed = value?.trim();
    if (!trimmed || seen.has(trimmed)) continue;
    seen.add(trimmed);
    result.push(trimmed);
  }

  return result;
}

function albumNamesOf(photos: GalleryPhoto[]): string[] {
  return uniqueValues(photos.map((photo) => photo.albumName));
}

function sharedTags(photos: GalleryPhoto[]): string[] {
  const counts = new Map<string, { label: string; count: number }>();

  for (const photo of photos) {
    const seen = new Set<string>();
    for (const tag of photo.tags) {
      const key = normalizeTag(tag);
      if (!key || seen.has(key)) continue;
      seen.add(key);
      const entry = counts.get(key) ?? { label: tag.trim(), count: 0 };
      entry.count += 1;
      counts.set(key, entry);
    }
  }

  return [...counts.entries()]
    .filter(([key, entry]) => entry.count >= 2 && !GENERIC_TAGS.has(key))
    .sort(([, a], [, b]) => b.count - a.count || a.label.localeCompare(b.label))
    .slice(0, 3)
    .map(([, entry]) => entry.label);
}

function dominantValue(values: Array<string | null | undefined>): string | null {
  const counts = new Map<string, { label: string; count: number }>();

  for (const value of values) {
    const label = value?.trim();
    if (!label) continue;
    const key = label.toLowerCase();
    const entry = counts.get(key) ?? { label, count: 0 };
    entry.count += 1;
    counts.set(key, entry);
  }

  const ranked = [...counts.values()].sort(
    (a, b) => b.count - a.count || a.label.localeCompare(b.label),
  );
  return ranked[0]?.label ?? null;
}

function averageRating(photos: GalleryPhoto[]): number {
  const ratings = photos
    .map((photo) => photo.rating)
    .filter((rating): rating is number => typeof rating === 'number' && Number.isFinite(rating));

  if (ratings.length === 0) return 0;
  return ratings.reduce((total, rating) => total + rating, 0) / ratings.length;
}

function overlapRatio(a: GalleryPhoto[], b: GalleryPhoto[]): number {
  const idsA = new Set(a.map((photo) => photo.id));
  const idsB = new Set(b.map((photo) => photo.id));
  if (idsA.size === 0 || idsB.size === 0) return 0;

  let intersection = 0;
  for (const id of idsA) {
    if (idsB.has(id)) intersection += 1;
  }

  return intersection / (idsA.size + idsB.size - intersection);
}

function dedupePhotos(photos: GalleryPhoto[]): GalleryPhoto[] {
  const seen = new Set<string>();
  return photos.filter((photo) => {
    if (seen.has(photo.id)) return false;
    seen.add(photo.id);
    return true;
  });
}

function timeCollections(photos: GalleryPhoto[]): SmartCollection[] {
  const dated = photos
    .map((photo) => ({ photo, date: parseDate(photo.takenAt) }))
    .filter((item): item is { photo: GalleryPhoto; date: Date } => item.date !== null)
    .sort((a, b) => a.date.getTime() - b.date.getTime());

  const runs: Array<{ photo: GalleryPhoto; date: Date }>[] = [];
  let current: Array<{ photo: GalleryPhoto; date: Date }> = [];

  const flush = () => {
    if (current.length > 0) runs.push(current);
    current = [];
  };

  for (const item of dated) {
    const previous = current[current.length - 1];
    if (previous && item.date.getTime() - previous.date.getTime() > TIME_GAP_MS) {
      flush();
    }
    current.push(item);
  }
  flush();

  const newest = dated.length > 0 ? dated[dated.length - 1].date.getTime() : 0;

  return runs
    .filter((run) => run.length >= MIN_TIME_PHOTOS)
    .map((run) => {
      const runPhotos = run.map((item) => item.photo);
      const start = run[0].date;
      const end = run[run.length - 1].date;
      const spanDays = Math.max(
        1,
        Math.round((end.getTime() - start.getTime()) / (24 * 60 * 60 * 1000)) + 1,
      );
      const location = dominantValue(runPhotos.map((photo) => photo.location));
      const albums = albumNamesOf(runPhotos);
      const albumContext = !location && albums.length === 1 ? albums[0] : null;
      const recency = Math.max(0, 1 - (newest - end.getTime()) / (10 * 365 * 24 * 60 * 60 * 1000));

      return {
        id: `time:${start.toISOString().slice(0, 10)}:${stableHash(
          `${location ?? albumContext ?? 'archive'}`.toLowerCase(),
        )}`,
        kind: 'time' as const,
        title: location
          ? `${titleCase(location)}, ${monthYear(start)}`
          : albumContext
            ? `${monthYear(start)} · ${albumContext}`
            : monthYear(start),
        reason: `${run.length} photographs taken within ${spanDays} ${spanDays === 1 ? 'day' : 'days'}${albums.length > 1 ? ` across ${albums.length} albums` : ''}.`,
        score: 2 + Math.min(6, run.length) * 0.8 + recency * 1.5 + (location ? 0.5 : 0),
        photos: runPhotos,
        cover: runPhotos[0],
        albumNames: albums,
        tags: sharedTags(runPhotos),
        relatedAlbums: [],
      };
    })
    .sort((a, b) => b.score - a.score || a.title.localeCompare(b.title))
    .slice(0, MAX_TIME_RUNS);
}

function themeCollections(photos: GalleryPhoto[]): SmartCollection[] {
  const tagMap = new Map<string, { label: string; photos: GalleryPhoto[] }>();

  for (const photo of photos) {
    const seen = new Set<string>();
    for (const tag of photo.tags) {
      const key = normalizeTag(tag);
      if (key.length < 3 || GENERIC_TAGS.has(key) || seen.has(key)) continue;
      seen.add(key);
      const entry = tagMap.get(key) ?? { label: tag.trim(), photos: [] };
      entry.photos.push(photo);
      tagMap.set(key, entry);
    }
  }

  const libraryThreshold = Math.max(
    MIN_COLLECTION_PHOTOS,
    Math.ceil(photos.length * GENERIC_TAG_SHARE),
  );

  return [...tagMap.entries()]
    .filter(
      ([, entry]) =>
        entry.photos.length >= MIN_COLLECTION_PHOTOS && entry.photos.length < libraryThreshold,
    )
    .map(([key, entry]) => {
      const albums = albumNamesOf(entry.photos);
      return {
        id: `theme:${key}`,
        kind: 'theme' as const,
        title: titleCase(entry.label),
        reason: `Saved tag on ${entry.photos.length} photographs across ${albums.length} ${albums.length === 1 ? 'album' : 'albums'}.`,
        score: 2 + Math.min(6, entry.photos.length) * 0.6 + averageRating(entry.photos) / 10,
        photos: entry.photos,
        cover: entry.photos[0],
        albumNames: albums,
        tags: [entry.label],
        relatedAlbums: [],
      };
    })
    .sort((a, b) => b.score - a.score || b.title.localeCompare(a.title))
    .slice(0, MAX_THEMES);
}

function similarityCollections(
  groups: SimilarityGroup[],
  poolById: Map<string, GalleryPhoto>,
  vectors: Map<string, Map<string, number>>,
): SmartCollection[] {
  const collections: SmartCollection[] = [];

  for (const group of groups) {
    const ids = uniqueValues([group.seedId, ...group.photoIds]);
    const photos = ids
      .map((id) => poolById.get(id))
      .filter((photo): photo is GalleryPhoto => Boolean(photo));

    if (photos.length < MIN_COLLECTION_PHOTOS) continue;

    const seed = poolById.get(group.seedId) ?? photos[0];
    const seedVector = vectors.get(seed.id);
    const neighbours = photos.filter((photo) => photo.id !== seed.id);
    const cohesion =
      seedVector && neighbours.length > 0
        ? neighbours.reduce(
            (total, photo) =>
              total + cosineSimilarity(seedVector, vectors.get(photo.id) ?? new Map()),
            0,
          ) / neighbours.length
        : 0;
    const tags = sharedTags(photos);
    const dominantAlbum = dominantValue(photos.map((photo) => photo.albumName));
    const label = tags.length > 0 ? tags.slice(0, 2).map(titleCase).join(' · ') : dominantAlbum;
    const albums = albumNamesOf(photos);

    collections.push({
      id: `similar:${group.seedId}`,
      kind: 'similar',
      title: label ? titleCase(label) : 'Similar frames',
      reason: `Frames that sit closest in the visual index${albums.length > 1 ? `, spanning ${albums.length} albums` : ''}.`,
      score: 2.4 + Math.min(7, photos.length) * 0.75 + cohesion + averageRating(photos) / 12,
      photos,
      cover: seed,
      albumNames: albums,
      tags,
      relatedAlbums: [],
    });
  }

  return collections.sort((a, b) => b.score - a.score || a.title.localeCompare(b.title));
}

/**
 * Albums outside the collection that share saved tags or were photographed near
 * the collection's dates. Advisory only; the album model is untouched.
 */
export function rankRelatedAlbums(
  collection: SmartCollection,
  albums: GalleryAlbum[],
  photos: GalleryPhoto[],
  limit = 2,
): GalleryAlbum[] {
  const collectionAlbumIds = new Set(
    collection.photos.map((photo) => photo.albumId).filter((id): id is string => Boolean(id)),
  );
  const collectionTags = new Set(collection.tags.map(normalizeTag));
  const collectionDates = collection.photos
    .map((photo) => parseDate(photo.takenAt))
    .filter((date): date is Date => date !== null)
    .map((date) => date.getTime());

  if (collectionTags.size === 0) return [];

  const hasDates = collectionDates.length > 0;
  const from = hasDates ? Math.min(...collectionDates) - RELATED_ALBUM_WINDOW_MS : 0;
  const to = hasDates ? Math.max(...collectionDates) + RELATED_ALBUM_WINDOW_MS : 0;

  return albums
    .filter((album) => !collectionAlbumIds.has(album.id))
    .map((album) => {
      const albumPhotos = photos.filter((photo) => photo.albumId === album.id);
      const shared = new Set(
        albumPhotos
          .flatMap((photo) => photo.tags.map(normalizeTag))
          .filter((tag) => collectionTags.has(tag)),
      );
      const nearby = hasDates
        ? albumPhotos.filter((photo) => {
            const date = parseDate(photo.takenAt);
            return date !== null && date.getTime() >= from && date.getTime() <= to;
          }).length
        : 0;

      return { album, shared: shared.size, score: shared.size * 2 + nearby * 0.5 };
    })
    .filter((entry) => entry.shared > 0)
    .sort((a, b) => b.score - a.score || a.album.name.localeCompare(b.album.name))
    .slice(0, limit)
    .map((entry) => entry.album);
}

function pickDiverse(candidates: SmartCollection[], limit: number): SmartCollection[] {
  const chosen: SmartCollection[] = [];
  const remaining = [...candidates];

  const take = (collection: SmartCollection) => {
    if (chosen.some((item) => item.id === collection.id)) return false;
    if (chosen.some((item) => overlapRatio(item.photos, collection.photos) >= OVERLAP_LIMIT)) {
      return false;
    }
    chosen.push(collection);
    return true;
  };

  for (const kind of ['similar', 'time', 'theme'] as const) {
    let taken = 0;
    for (const candidate of remaining.filter((item) => item.kind === kind)) {
      if (taken >= MAX_PER_KIND || chosen.length >= limit) break;
      if (take(candidate)) taken += 1;
    }
  }

  for (const candidate of remaining) {
    if (chosen.length >= limit) break;
    take(candidate);
  }

  return chosen;
}

/**
 * Builds the advisory home-page groupings. Pure and deterministic: every input
 * is persisted metadata or a list of ids from the embedding index.
 */
export function buildSmartCollections({
  albums,
  photos,
  similarityGroups = [],
  limit = DEFAULT_LIMIT,
}: BuildSmartCollectionsInput): SmartCollection[] {
  const uniquePhotos = dedupePhotos(photos);
  if (uniquePhotos.length === 0) return [];

  const poolById = new Map(uniquePhotos.map((photo) => [photo.id, photo]));
  const vectors = new Map(uniquePhotos.map((photo) => [photo.id, buildPhotoVector(photo)]));
  const candidates = [
    ...similarityCollections(similarityGroups, poolById, vectors),
    ...timeCollections(uniquePhotos),
    ...themeCollections(uniquePhotos),
  ].sort((a, b) => b.score - a.score || a.title.localeCompare(b.title));

  return pickDiverse(candidates, Math.max(1, limit)).map((collection) => ({
    ...collection,
    relatedAlbums: rankRelatedAlbums(collection, albums, uniquePhotos),
  }));
}
