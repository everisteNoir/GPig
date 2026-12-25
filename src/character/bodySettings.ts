import { DEFAULT_SHAPE, type BodyShape } from './bodyShape';

/** The sliders, in the order they are shown. */
export const BODY_SLIDERS = {
  fullness: 'Body fullness',
  length: 'Body length',
  belly: 'Belly fullness',
  width: 'Body width',
  height: 'Body height',
  cheeks: 'Cheek fullness',
  neck: 'Neck fullness',
} as const;

export type BodyKey = keyof typeof BODY_SLIDERS;
/** Slider positions from 0 to 100; 50 is the default guinea pig. */
export type BodySettings = Record<BodyKey, number>;

export const BODY_KEYS = Object.keys(BODY_SLIDERS) as BodyKey[];
export const DEFAULT_BODY = Object.fromEntries(BODY_KEYS.map((key) => [key, 50])) as BodySettings;

// Extra length gained or lost at either end of the length slider.
const LENGTH_RANGE = 0.4;

export function toShape(body: BodySettings, face = 0): BodyShape {
  const signed = (key: BodyKey) => (body[key] - 50) / 50;
  return {
    ...DEFAULT_SHAPE,
    length: DEFAULT_SHAPE.length + signed('length') * LENGTH_RANGE,
    fullness: signed('fullness'),
    belly: signed('belly'),
    width: signed('width'),
    height: signed('height'),
    cheeks: signed('cheeks'),
    neck: signed('neck'),
    face,
  };
}

/** Reads saved sliders, falling back to `standard` for anything missing or invalid. */
export function parseBody(json: string | null, standard: BodySettings = DEFAULT_BODY): BodySettings {
  let saved: Partial<Record<BodyKey, unknown>> = {};
  try {
    saved = JSON.parse(json ?? '{}') ?? {};
  } catch {
    // Unreadable storage is the same as no storage.
  }
  return Object.fromEntries(
    BODY_KEYS.map((key) => {
      const value = saved[key];
      return [key, Number.isFinite(value) ? Math.min(100, Math.max(0, value as number)) : standard[key]];
    }),
  ) as BodySettings;
}
