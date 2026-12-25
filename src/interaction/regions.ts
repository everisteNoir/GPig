import { LANDMARKS, type Point } from '../character/guineaPigConfig';

export const REGIONS = ['head', 'cheek', 'nose', 'back', 'belly'] as const;
export type Region = (typeof REGIONS)[number];

/** Which part of the animal a point of the original model belongs to. */
export function regionAt([x, y, z]: Point): Region {
  const within = (centre: Point, radius: number) => Math.hypot(x - centre[0], y - centre[1], z - centre[2]) < radius;
  if (within(LANDMARKS.nose, 0.2)) return 'nose';
  if (LANDMARKS.earCenters.some((ear) => within(ear, 0.2))) return 'head';
  if (LANDMARKS.cheeks.some((cheek) => within(cheek, 0.3))) return 'cheek';
  // The paws and the low flanks count as belly; the chin does not.
  if (y < -0.55 || (y < -0.3 && z < 0.7)) return 'belly';
  return z + 0.25 * y > 0.6 ? 'head' : 'back';
}
