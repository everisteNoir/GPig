import { smoothstep } from '../character/math';
import type { Action, Frame } from './behavior';
import { RECITALS } from './songs';

/** Seconds from one note of the tune to the next. The moves and the music (`tunes.ts`) share these. */
export const BEAT = { uia: 0.16, chipi: 0.24, happy: 0.3, sad: 0.42, bop: 0.34, chill: 0.45 };
/** A bar is one spin. After a few single ones it lets go, and ends up dizzy. */
const BAR = 4 * BEAT.uia;
export const UIA = { bar: BAR, single: 4 * BAR, fast: 6 * BAR, turns: 9, dizzy: 1.5 };
/** When its head tips over one way, and then the other. */
export const HUH = [0.35, 1.6];
/** When it leaves the floor for its flip, and when it is back. */
export const FLIP = { up: 0.65, down: 1.35 };

const wave = (t: number, perSecond: number) => Math.sin(t * perSecond * Math.PI * 2);
const between = (t: number, from: number, to: number, soft = 0.15) => smoothstep(from, from + soft, t) * (1 - smoothstep(to - soft, to, t));

/**
 * Dances that made animals famous on the internet, done by a guinea pig. They are done
 * facing the viewer. `offbeat` is how many seconds later a partner begins, so that each
 * dances on its own; `punch` is how far the picture zooms in at a moment, where it does.
 * Songs come last: `songs.ts`.
 */
export const MEMES = {
  // Spins on the spot, one turn to every "u i i a", then faster than it can bear.
  uia: {
    title: 'UIA spin',
    offbeat: BAR / 2,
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
    offbeat: 4 * BEAT.chipi,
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
    offbeat: BEAT.happy / 2,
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
    offbeat: 0.45,
    length: 3.1,
    move({ t, side }) {
      const [first, second] = HUH;
      const tipped = between(t, first, second + 0.2, 0.2) - between(t, second, 2.9, 0.2);
      return { headRoll: 0.55 * side * tipped, headPitch: -0.14, headYaw: 0.12 * side * tipped, stand: 0.45, long: 0.2, earLeft: -0.3, earRight: -0.3, blink: between(t, 1.05, 1.25, 0.09) };
    },
    punch: (t) => 0.12 * between(t, HUH[0], 2.9) + 0.08 * between(t, HUH[1], 2.9),
  },
  // Sinks down, looks up at you and sniffles, to a very small violin.
  sad: {
    title: 'Sad hamster',
    length: 18 * BEAT.sad,
    offbeat: 0.8,
    move({ t, length, side }) {
      const low = between(t, 0.1, length - 0.1, 0.9);
      const looking = between(t, 1.4, length - 0.4, 0.8);
      const sob = Math.max(0, wave(t, 0.45)) ** 3 * looking;
      return {
        stand: -0.3 * low,
        squash: 0.35 * low - 0.3 * sob,
        headPitch: 0.24 * low - 0.36 * looking + 0.05 * sob * wave(t, 6),
        headRoll: 0.17 * side * looking + 0.03 * wave(t, 0.2) * low,
        earLeft: 0.45 * low,
        earRight: 0.45 * low,
        nose: sob * wave(t, 7),
        breath: 0.9 * sob,
        chew: 0.25 * looking * wave(t, 7),
        blink: 0.55 * low * (1 - looking) + between(t, 4.2, 4.6, 0.15),
      };
    },
    // Closer and closer.
    punch: (t) => 0.28 * smoothstep(1.2, 6.4, t) * (1 - smoothstep(7, 18 * BEAT.sad, t)),
  },
  // One way, the other way, and twice each way, with its neck out and stamping its feet.
  bop: {
    title: 'Dragon bop',
    length: 24 * BEAT.bop,
    offbeat: 2 * BEAT.bop,
    move({ t, length, side }) {
      const beat = t / BEAT.bop;
      const [now, last] = [[1, -1, 1, 1, -1, 1, -1, -1][Math.floor(beat) % 8], [-1, 1, -1, 1, 1, -1, 1, -1][Math.floor(beat) % 8]];
      const on = between(t, 0, length, 0.4);
      const sway = side * (last + (now - last) * smoothstep(0, 0.55, beat % 1)) * on;
      const dip = Math.sin(Math.PI * (beat % 1)) * on;
      return {
        stand: 0.55 * on,
        long: 0.3 * on,
        stretch: 0.35 * dip,
        squash: 0.35 * on - 0.7 * dip,
        bend: 0.2 * sway,
        wiggle: -0.12 * sway,
        headYaw: 0.3 * sway,
        headRoll: -0.32 * sway,
        headPitch: 0.16 * dip - 0.12 * on,
        pawLift: 0.9 * Math.max(0, -sway) * dip,
        pawLiftRight: 0.9 * Math.max(0, sway) * dip,
        earLeft: 0.3 * sway - 0.15 * on,
        earRight: -0.3 * sway - 0.15 * on,
      };
    },
  },
  // Wiggles its behind, goes right over backwards, and is very pleased with itself.
  flip: {
    title: 'Do a flip!',
    length: 3,
    offbeat: 0.55,
    move({ t, length }) {
      const { up, down } = FLIP;
      const flown = Math.min(1, Math.max(0, (t - up) / (down - up)));
      const air = 4 * flown * (1 - flown);
      const crouch = between(t, 0, up + 0.05, 0.12);
      const proud = between(t, down + 0.25, length, 0.35);
      return {
        flip: Math.PI * 2 * smoothstep(0.06, 0.94, flown),
        hop: 1.3 * air,
        fly: smoothstep(0, 0.25, flown) * (1 - smoothstep(0.75, 1, flown)),
        stand: 0.5 * air - 0.25 * crouch + 0.3 * proud,
        squash: 0.8 * crouch + 1.1 * between(t, down, down + 0.4, 0.12),
        wiggle: 0.12 * crouch * wave(t, 4),
        rear: 1.1 * proud,
        headPitch: -0.1 * crouch - 0.1 * proud,
        pawLift: 0.9 * proud,
        pawLiftRight: 0.9 * proud,
        earLeft: -0.3 * air,
        earRight: -0.3 * air,
        blink: 0.7 * proud,
      };
    },
    // It needs a lot of room above its head.
    punch: (t) => -0.24 * between(t, 0.1, 2.2, 0.5),
  },
  // Sits there, paws down, and nods along. Nothing is the matter.
  chill: {
    title: 'Chill guy',
    length: 20 * BEAT.chill,
    offbeat: 2 * BEAT.chill,
    move({ t, side }) {
      const nod = 0.5 - 0.5 * Math.cos((t / BEAT.chill) * Math.PI * 2);
      return {
        rear: 1.1,
        stand: 0.2,
        squash: 0.25 + 0.12 * nod,
        headPitch: 0.2 * nod - 0.08,
        headRoll: 0.12 * side + 0.05 * wave(t, 0.25 / BEAT.chill),
        headYaw: 0.16 * side * wave(t, 0.0625 / BEAT.chill),
        pawLift: 0.12,
        pawLiftRight: 0.12,
        earLeft: 0.15 + 0.1 * nod,
        earRight: 0.15 + 0.1 * nod,
        blink: 0.55,
      };
    },
  },
  ...RECITALS,
} as const satisfies Record<string, { title: string; length: number; offbeat: number; move(action: Action): Frame; punch?(t: number): number }>;
export type Meme = keyof typeof MEMES;
export const MEME_NAMES = Object.keys(MEMES) as Meme[];
/** How far the picture zooms in, `t` seconds into a dance. */
export const punchOf = (name: Meme, t: number) => (MEMES[name] as { punch?(t: number): number }).punch?.(t) ?? 0;
export const isMeme = (name: string): name is Meme => Object.hasOwn(MEMES, name);
