import { smoothstep } from '../character/math';

/**
 * A stretch of a real wheek in `wheek.wav`, where it is a clear whistle. It slides up all the
 * time: this is how high it is, and how loud, every so many seconds from its beginning.
 */
export const WHISTLE = {
  from: 0.154,
  every: 0.02,
  hertz: [
    1222, 1386, 1508, 1584, 1670, 1738, 1776, 1806, 1874, 1988, 2041, 2050, 2109, 2180, 2261,
    2297, 2388, 2455, 2500, 2541, 2634, 2673, 2723, 2747, 2822, 2916, 3003, 3080, 3161,
  ],
  loud: [
    0.12, 0.192, 0.235, 0.175, 0.155, 0.121, 0.127, 0.137, 0.133, 0.138, 0.092, 0.089, 0.08, 0.065, 0.07,
    0.073, 0.084, 0.093, 0.106, 0.115, 0.137, 0.18, 0.208, 0.219, 0.249, 0.272, 0.354, 0.376, 0.33,
  ],
};
/** Pitch 0, a C. */
const MIDDLE = 1046.5;
/** Seconds from one point of the curves to the next. */
const STEP = 0.005;
const END = WHISTLE.from + WHISTLE.every * (WHISTLE.hertz.length - 1);

function at(values: number[], time: number): number {
  const place = Math.min(values.length - 1.001, Math.max(0, (time - WHISTLE.from) / WHISTLE.every));
  const i = Math.floor(place);
  return values[i] + (values[i + 1] - values[i]) * (place - i);
}
/** How many times it swings to and fro altogether: a note cannot have more. */
const SWINGS = WHISTLE.hertz.slice(1).reduce((sum, hertz, i) => sum + ((hertz + WHISTLE.hertz[i]) / 2) * WHISTLE.every, 0);

/**
 * How to play the recording so that the slide stands still on a note, in semitones from
 * the C it sings most easily: where to start, how fast it goes at every moment, and how much
 * louder it has to be there. It keeps the little run-up that makes it a wheek.
 */
export function sung(pitch: number, wished: number): { from: number; length: number; rates: Float32Array; gains: Float32Array } {
  const hertz = MIDDLE * 2 ** (pitch / 12);
  const points = Math.floor(Math.min(wished, (SWINGS / hertz) * 0.97) / STEP) + 1;
  const length = (points - 1) * STEP;
  const [rates, gains] = [new Float32Array(points), new Float32Array(points)];
  // Backwards from the end, which is the loudest and clearest part.
  let place = END;
  for (let i = points - 1; i >= 0; i--) {
    const t = i * STEP;
    const tremble = 1 + 0.01 * Math.sin(t * 6 * Math.PI * 2) * smoothstep(0.3, 0.6, t);
    rates[i] = (hertz * (0.72 + 0.28 * smoothstep(0, 0.07, t)) * tremble) / at(WHISTLE.hertz, place);
    gains[i] = (smoothstep(0, 0.025, t) * (1 - smoothstep(length - 0.06, length, t)) * 0.2) / at(WHISTLE.loud, place);
    if (i > 0) place -= rates[i] * STEP;
  }
  return { from: place, length, rates, gains };
}
