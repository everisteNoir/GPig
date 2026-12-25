import { smoothstep } from '../character/math';
import type { Action, Frame } from './behavior';

/** Seconds from one note of the tune to the next. The moves and the music (`tunes.ts`) share these. */
export const BEAT = { uia: 0.16, chipi: 0.24, happy: 0.3 };
/** A bar is one spin. After a few single ones it lets go, and ends up dizzy. */
const BAR = 4 * BEAT.uia;
export const UIA = { bar: BAR, single: 4 * BAR, fast: 6 * BAR, turns: 9, dizzy: 1.5 };
/** When its head tips over one way, and then the other. */
export const HUH = [0.35, 1.6];
/** The three steps of the dramatic look. */
export const DUN = [1.25, 1.6, 1.95];

const wave = (t: number, perSecond: number) => Math.sin(t * perSecond * Math.PI * 2);
const between = (t: number, from: number, to: number, soft = 0.15) => smoothstep(from, from + soft, t) * (1 - smoothstep(to - soft, to, t));

/**
 * Dances that made animals famous on the internet, done by a guinea pig. They are done
 * facing the viewer. `punch` is how far the picture zooms in at a moment, where it does.
 */
export const MEMES = {
  // Spins on the spot, one turn to every "u i i a", then faster than it can bear.
  uia: {
    title: 'UIA spin',
    length: UIA.single + UIA.fast + UIA.dizzy,
    move({ t, side }) {
      const bar = Math.floor(t / BAR);
      const free = Math.min(1, Math.max(0, (t - UIA.single) / UIA.fast));
      const turned = t < UIA.single ? bar + smoothstep(0, 0.8, t / BAR - bar) : 4 + UIA.turns * smoothstep(0, 1, free);
      const spinning = t < UIA.single ? 1 - smoothstep(0.7, 0.95, t / BAR - bar) : 1 - smoothstep(0.85, 1, free);
      const dizzy = between(t, UIA.single + UIA.fast - 0.5, UIA.single + UIA.fast + UIA.dizzy, 0.5);
      const up = smoothstep(0, 0.2, t) * (1 - dizzy);
      return {
        turn: side * Math.PI * 2 * turned,
        stand: 0.85 * up,
        squash: -0.35 * spinning * up,
        hop: 0.09 * Math.max(0, Math.sin(Math.PI * Math.min(1, (t / BAR - bar) / 0.8))) * up,
        // Its feet have to keep up.
        gaitSin: 0.35 * spinning * up * wave(t, 5),
        gaitCos: 0.35 * spinning * up * Math.cos(t * 5 * Math.PI * 2),
        headPitch: -0.12 * up,
        earLeft: -0.35 * spinning * up,
        earRight: -0.35 * spinning * up,
        headRoll: 0.24 * dizzy * wave(t, 0.9),
        headYaw: 0.16 * dizzy * wave(t + 0.25, 0.9),
        wiggle: 0.09 * dizzy * wave(t, 0.9),
      };
    },
  },
  // Side to side on all fours, then the same standing up with its paws in the air.
  chipi: {
    title: 'Chipi dance',
    length: 32 * BEAT.chipi,
    move({ t, side }) {
      const sway = side * wave(t, 0.5 / BEAT.chipi);
      const bounce = Math.abs(wave(t, 0.5 / BEAT.chipi));
      const upright = between(t, 16 * BEAT.chipi, 30 * BEAT.chipi, 0.5);
      return {
        rear: 1.18 * upright,
        stand: 0.6 - 0.3 * upright,
        squash: 0.35 - 0.7 * bounce,
        wiggle: 0.13 * sway * (1 - upright),
        turn: 0.28 * side * wave(t, 0.125 / BEAT.chipi) + 0.16 * sway * upright,
        headRoll: 0.26 * sway,
        headPitch: -0.06,
        pawLift: 0.8 * Math.max(0, sway) + 0.5 * upright,
        pawLiftRight: 0.8 * Math.max(0, -sway) + 0.5 * upright,
        earLeft: 0.25 * sway,
        earRight: -0.25 * sway,
      };
    },
  },
  // Up on its haunches and jumping for joy, over and over.
  happy: {
    title: 'Happy bounce',
    length: 20 * BEAT.happy,
    move({ t, length }) {
      const up = Math.abs(wave(t, 0.5 / BEAT.happy)) * between(t, 0.3, length - 0.3, 0.3);
      return {
        rear: 1.12,
        stand: 0.3 + 0.5 * up,
        squash: 0.6 - 1.2 * up,
        hop: 0.3 * up,
        headPitch: -0.1 - 0.12 * up,
        headRoll: 0.12 * wave(t, 0.25 / BEAT.happy),
        pawLift: 0.5 + 0.5 * wave(t, 1 / BEAT.happy),
        pawLiftRight: 0.5 - 0.5 * wave(t, 1 / BEAT.happy),
        earLeft: -0.3 * up,
        earRight: -0.3 * up,
        blink: 0.75,
      };
    },
    // It needs room above its head.
    punch: (t) => -0.2 * between(t, 0, 20 * BEAT.happy, 0.6),
  },
  // Its head tips over, as if it had not quite caught that.
  huh: {
    title: 'Huh?',
    length: 3.1,
    move({ t, side }) {
      const [first, second] = HUH;
      const tipped = between(t, first, second + 0.2, 0.2) - between(t, second, 2.9, 0.2);
      return { headRoll: 0.55 * side * tipped, headPitch: -0.14, headYaw: 0.12 * side * tipped, stand: 0.45, long: 0.2, earLeft: -0.3, earRight: -0.3, blink: between(t, 1.05, 1.25, 0.09) };
    },
    punch: (t) => 0.12 * between(t, HUH[0], 2.9) + 0.08 * between(t, HUH[1], 2.9),
  },
  // Shuffles round to look the other way. Then whips about and stares.
  drama: {
    title: 'Dramatic look',
    length: 4.4,
    move({ t, side }) {
      const away = smoothstep(0.1, 0.95, t) * (1 - smoothstep(DUN[0], DUN[0] + 0.2, t));
      const shuffling = between(t, 0.1, 1, 0.2);
      const staring = smoothstep(DUN[0], DUN[0] + 0.2, t);
      return {
        turn: side * Math.PI * 0.85 * away,
        gaitSin: 0.3 * shuffling * wave(t, 2.5),
        gaitCos: 0.3 * shuffling * Math.cos(t * 2.5 * Math.PI * 2),
        stand: 0.3 + 0.25 * staring,
        long: 0.25 * staring,
        headPitch: -0.12 * staring,
        earLeft: -0.4 * staring,
        earRight: -0.4 * staring,
      };
    },
    punch: (t) => DUN.reduce((sum, at) => sum + 0.1 * smoothstep(at, at + 0.07, t), 0) * (1 - smoothstep(4, 4.4, t)),
  },
} as const satisfies Record<string, { title: string; length: number; move(action: Action): Frame; punch?(t: number): number }>;
export type Meme = keyof typeof MEMES;
export const MEME_NAMES = Object.keys(MEMES) as Meme[];
/** How far the picture zooms in, `t` seconds into a dance. */
export const punchOf = (name: Meme, t: number) => (MEMES[name] as { punch?(t: number): number }).punch?.(t) ?? 0;
export const isMeme = (name: string): name is Meme => Object.hasOwn(MEMES, name);
