export const PATTERNS = ['original', 'solid', 'bicolor', 'tricolor', 'dutch', 'patches', 'spotted', 'custom', 'honey'] as const;
export type Pattern = (typeof PATTERNS)[number];

export const PATTERN_NAMES: Record<Pattern, string> = {
  original: 'Original',
  solid: 'Solid',
  bicolor: 'Bicolor',
  tricolor: 'Tricolor',
  dutch: 'Dutch',
  patches: 'Patches',
  spotted: 'Spotted',
  custom: 'My image',
  honey: 'Honey',
};

/** What each colour slot paints, per pattern. An empty list means no colours to choose. */
export const COLOR_SLOTS: Record<Pattern, string[]> = {
  original: [],
  solid: ['Coat'],
  bicolor: ['Front', 'Rear'],
  tricolor: ['Base', 'Patch 1', 'Patch 2'],
  dutch: ['Blaze and belt', 'Mask and saddle'],
  patches: ['Base', 'Patches'],
  spotted: ['Base', 'Spots'],
  custom: [],
  honey: ['Coat', 'Face'],
};

export const SWATCHES = [
  { name: 'White', hex: '#f4efe6' },
  { name: 'Cream', hex: '#e8cc9a' },
  { name: 'Orange', hex: '#c4701d' },
  { name: 'Brown', hex: '#6e4224' },
  { name: 'Black', hex: '#3b3430' },
  { name: 'Grey', hex: '#8b8783' },
];

export const FUR_LENGTHS = { short: 0.03, medium: 0.055, long: 0.095 } as const;
export const FUR_DENSITIES = { low: 0.6, medium: 0.85, high: 1.05 } as const;

export interface CoatSettings {
  pattern: Pattern;
  colors: [string, string, string];
  /** Moves the markings around for the patterns that are made of blotches. */
  seed: number;
  furLength: keyof typeof FUR_LENGTHS;
  furDensity: keyof typeof FUR_DENSITIES;
}

export const DEFAULT_COAT: CoatSettings = {
  pattern: 'original',
  colors: ['#f4efe6', '#c4701d', '#3b3430'],
  seed: 1,
  furLength: 'medium',
  furDensity: 'medium',
};

const isKey = <T extends object>(table: T, key: unknown): key is keyof T => typeof key === 'string' && Object.hasOwn(table, key);
const isColor = (value: unknown): value is string => typeof value === 'string' && /^#[0-9a-f]{6}$/i.test(value);

/** Reads saved settings, falling back to `standard` for anything missing or invalid. */
export function parseCoat(json: string | null, standard: CoatSettings = DEFAULT_COAT): CoatSettings {
  let saved: Partial<Record<keyof CoatSettings, unknown>> = {};
  try {
    saved = JSON.parse(json ?? '{}') ?? {};
  } catch {
    // Unreadable storage is the same as no storage.
  }
  const colors = Array.isArray(saved.colors) ? saved.colors : [];
  return {
    pattern: PATTERNS.includes(saved.pattern as Pattern) ? (saved.pattern as Pattern) : standard.pattern,
    colors: standard.colors.map((fallback, i) => (isColor(colors[i]) ? colors[i] : fallback)) as CoatSettings['colors'],
    seed: Number.isFinite(saved.seed) ? (saved.seed as number) : standard.seed,
    furLength: isKey(FUR_LENGTHS, saved.furLength) ? saved.furLength : standard.furLength,
    furDensity: isKey(FUR_DENSITIES, saved.furDensity) ? saved.furDensity : standard.furDensity,
  };
}

// Colour sets that occur on real guinea pigs, so a random coat stays believable.
const PALETTES: CoatSettings['colors'][] = [
  ['#f4efe6', '#c4701d', '#3b3430'],
  ['#f4efe6', '#6e4224', '#c4701d'],
  ['#f4efe6', '#3b3430', '#8b8783'],
  ['#e8cc9a', '#6e4224', '#f4efe6'],
  ['#c4701d', '#f4efe6', '#6e4224'],
  ['#3b3430', '#f4efe6', '#c4701d'],
  ['#8b8783', '#f4efe6', '#3b3430'],
  ['#6e4224', '#e8cc9a', '#3b3430'],
];
const RANDOM_PATTERNS: Pattern[] = ['solid', 'bicolor', 'tricolor', 'dutch', 'patches', 'spotted', 'honey'];

export function randomCoat(current: CoatSettings, random: () => number = Math.random): CoatSettings {
  const pick = <T>(list: T[]) => list[Math.floor(random() * list.length)];
  return {
    ...current,
    pattern: pick(RANDOM_PATTERNS),
    colors: [...pick(PALETTES)],
    seed: 1 + Math.floor(random() * 997),
  };
}
