import { DEFAULT_BODY, type BodySettings } from './bodySettings';
import { DEFAULT_COAT, type CoatSettings } from './coatSettings';

/** What makes one guinea pig look and sound different from another. They are all made from the same model. */
export interface Breed {
  /** 0 is the face of the model, 1 the broad, flat and slightly silly one: see `sillyFace` in bodyShape.ts. */
  face: number;
  /** How tousled its fur is, from 0 to 1. */
  fluff: number;
  /** How far its ears hang down at rest, in radians. */
  droop: number;
  /** How high its voice is; 1 is as recorded. */
  voice: number;
  /** How it looks until the user changes that. */
  coat: CoatSettings;
  body: BodySettings;
}

export const BREEDS = {
  u: { face: 0, fluff: 0, droop: 0, voice: 1, coat: DEFAULT_COAT, body: DEFAULT_BODY },
  // After Apo, a guinea pig from Thailand, with a face like a surprised loaf of bread.
  apolo: {
    face: 1, fluff: 1, droop: 0.3, voice: 0.86,
    coat: { ...DEFAULT_COAT, pattern: 'honey', colors: ['#f8e8c4', '#dfae70', '#3b3430'], furDensity: 'high' },
    body: { ...DEFAULT_BODY, fullness: 75, belly: 80, width: 65, cheeks: 60, neck: 90 },
  },
} as const satisfies Record<string, Breed>;
export type BreedName = keyof typeof BREEDS;
export const BREED_NAMES = Object.keys(BREEDS) as BreedName[];
