import type { FurQuality } from '../character/fur';

/** What each level costs. `pixels` caps how finely the picture is drawn, per CSS pixel; `grass` is how much of it grows. */
export const LEVELS = {
  high: { fur: 'high', pixels: 1.5, grass: 1 },
  medium: { fur: 'low', pixels: 1, grass: 1 },
  low: { fur: 'low', pixels: 0.8, grass: 0.6 },
  lowest: { fur: 'off', pixels: 1, grass: 0 },
} as const satisfies Record<string, { fur: FurQuality; pixels: number; grass: number }>;
export type Level = keyof typeof LEVELS;
export type Quality = Level | 'auto';

/** Below this many frames per second, movement looks jerky. */
const SMOOTH = 38;
const WINDOW = 1500;

/**
 * For 'auto': starts at medium and goes down a level when frames keep coming
 * slowly. It never goes back up, or it would swing between two levels.
 */
export function createAutoLevel() {
  let level: Level = 'medium';
  let frames = 0;
  let time = 0;
  let slow = 0;
  let settling = true;

  return {
    get level() {
      return level;
    },
    /** Call every frame with the milliseconds since the last one. Returns true when the level has just changed. */
    watch(elapsed: number): boolean {
      // A long gap means the page was hidden, not that it is slow.
      if (level === 'lowest' || elapsed > 500) return false;
      frames++;
      time += elapsed;
      if (time < WINDOW) return false;
      const fps = (frames * 1000) / time;
      [frames, time] = [0, 0];
      // Loading and changing level cost some frames of their own.
      if (settling) {
        settling = false;
        return false;
      }
      slow = fps < SMOOTH ? slow + 1 : 0;
      if (slow < 2) return false;
      [level, slow, settling] = [level === 'medium' ? 'low' : 'lowest', 0, true];
      return true;
    },
  };
}
