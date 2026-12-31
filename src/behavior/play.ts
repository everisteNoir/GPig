import { smoothstep } from '../character/math';
import type { Action, Frame } from './behavior';
import type { Rolling } from './ball';
import type { Spot } from './pen';

/** What the user plays with them: a stalk of grass that is held out by one end, or a ball. */
export type Toy = Stalk | Ball;
export interface Stalk {
  kind: 'stalk';
  /** Where the tip is, and how much of the stalk is left, from 0 to 1. */
  at: { x: number; y: number; z: number };
  left: number;
}
export interface Ball {
  kind: 'ball';
  at: Rolling;
}
/** A tuft of grass that both of them want, and how much of it still stands. */
export type Prize = Spot & { left: number };

const wave = (t: number, perSecond: number) => Math.sin(t * perSecond * Math.PI * 2);
const between = (t: number, from: number, to: number, soft: number) => smoothstep(from, from + soft, t) * (1 - smoothstep(to - soft, to, t));

/**
 * Seconds into a tug of war, counted from when both of them are there. They gobble the tuft up from
 * both sides until each holds one end of the last long blade, `stare`, and pull. At `snap` one of them
 * loses its grip and has `rolled` over backwards. Whoever `won` makes off with it, the other sees stars.
 */
export const TUG = {
  stare: 1.7, pull: 2.5, snap: 5.6, rolled: 6.3, won: 6.5, over: 7.9,
  /** How far from the middle of the tuft they stand, how long one waits for the other, and seconds per bite. */
  reach: 1.55, wait: 14, bite: 0.42,
  /** How far the loser rolls. */
  thrown: 1.2,
};
/** The heaves in between: when each begins, and which way it goes. */
const HEAVES = [[TUG.pull, -1], [3.05, 1], [3.6, -1], [4.15, 1], [4.65, -1], [5.1, 1]];

/** How far the winner has pulled the other one towards it, `t` seconds in. */
export const pulled = (t: number) =>
  HEAVES.reduce((sum, [at, way], i) => sum + (way - (i ? HEAVES[i - 1][1] : 0)) * smoothstep(at, at + 0.4, t), 0) * 0.27 + 0.025 * between(t, TUG.pull, TUG.snap, 0.3) * wave(t, 8);

/** A tug of war over a blade of grass. `side` 1 is going to win. Before 0 it is still alone with the tuft. */
export function tugging({ t, side }: Action): Frame {
  const { stare, pull, snap, rolled, over } = TUG;
  const gobbling = 1 - smoothstep(stare - 0.2, stare, t);
  const staring = between(t, stare - 0.1, pull + 0.2, 0.2);
  const pulling = between(t, pull, snap + 0.08, 0.15);
  // It strains the hardest when it is its own turn.
  const strain = pulling * (0.6 + 0.4 * wave(t, 0.95) * side);
  const f = Math.min(1, Math.max(0, (t - snap) / (rolled - snap)));
  const roll = side < 0 ? smoothstep(0, 1, f) : 0;
  const dizzy = side < 0 ? between(t, rolled, over, 0.4) : 0;
  const proud = side > 0 ? smoothstep(snap + 0.25, snap + 0.5, t) : 0;
  const jolt = side > 0 ? Math.exp(-7 * Math.max(0, t - snap)) * smoothstep(snap, snap + 0.06, t) : 0;
  return {
    // They back off as far as the blade is long.
    lunge: -side * pulled(t) * (1 - smoothstep(snap, snap + 0.35, t)) - 0.4 * jolt - 0.42 * between(t, stare - 0.1, snap + 0.35, 0.45),
    rear: -0.2 * gobbling + 0.25 * jolt,
    stand: 0.25 * gobbling + 0.45 * staring + 0.3 * pulling + 0.6 * proud - 0.1 * dizzy,
    long: 0.2 * staring + 0.35 * pulling,
    squash: 0.35 * strain,
    stretch: 0.3 * pulling,
    // It leans back with all its weight, and shakes its head like a terrier.
    pitch: 0.13 * pulling + 0.08 * strain,
    headPitch: (0.26 + 0.06 * wave(t, 1 / TUG.bite)) * gobbling - 0.06 * staring - 0.05 * pulling - 0.2 * proud,
    headYaw: 0.2 * strain * wave(t, 3.1) + 0.16 * dizzy * wave(t + 0.25, 0.9),
    headRoll: 0.1 * gobbling * wave(t, 1.2) + 0.12 * strain * wave(t + 0.1, 3.1) + 0.24 * dizzy * wave(t, 0.9),
    wiggle: 0.08 * strain * wave(t, 3.1) + 0.09 * dizzy * wave(t, 0.9),
    // Its feet scrabble for a hold.
    gaitSin: 0.45 * strain * wave(t, 3.6),
    gaitCos: 0.45 * strain * Math.cos(t * 3.6 * Math.PI * 2),
    chew: gobbling * wave(t, 6),
    gape: 0.1 * (staring + pulling),
    flip: Math.PI * 2 * roll,
    hop: (roll < 0.5 ? 1.1 * Math.sin(Math.PI * 2 * roll) ** 0.7 : 0.56 * Math.sin(Math.PI * 2 * Math.min(1, roll) - Math.PI) ** 0.6) + 0.15 * jolt,
    earLeft: -0.35 * staring + 0.35 * pulling,
    earRight: -0.35 * staring + 0.35 * pulling,
    blink: 0.5 * strain + 0.45 * dizzy,
  };
}
/** How far the picture zooms in on that. */
export const tugPunch = (t: number) => 0.1 * between(t, TUG.stare, TUG.snap, 0.5) + (t > TUG.snap ? 0.1 * Math.exp(-9 * (t - TUG.snap)) : 0);

/** Its mouth, measured on the model: how high it gets to, how far it has to stand up for that, and how far in front of its middle it is then. */
const REACH = [[0.12, -0.2, 1.36], [0.72, 0, 1.49], [1.44, 0.3, 1.3], [1.68, 0.6, 1], [1.86, 0.9, 0.64], [2.1, 1.18, 0.32], [2.55, 1.25, 0.14]];
/** As high as it can reach. Beyond that it jumps for it. */
export const HIGHEST = 2.35;

/** How to get its mouth to a height: how far to stand up, and how far off to stand. */
export function reachFor(y: number): { rear: number; away: number } {
  const next = Math.max(1, REACH.findIndex(([high]) => high > y));
  const [[low, rear, away], [high, up, near]] = y >= 2.55 ? REACH.slice(-2) : [REACH[next - 1], REACH[next]];
  const f = Math.min(1, Math.max(0, (y - low) / (high - low)));
  return { rear: rear + (up - rear) * f, away: away + (near - away) * f };
}

/** After a stalk of grass whose tip is at the height `y`. `near` is 1 once it is within reach, and `holding` once it has got hold of it. */
export function reaching(t: number, y: number, near: number, holding: boolean): Frame {
  const { rear } = reachFor(y);
  const up = smoothstep(0.3, 1.1, rear);
  const wanting = near * (holding ? 0 : 1);
  return {
    rear: rear * near,
    stand: 0.35,
    headPitch: near * (rear < 0 ? -1.7 * rear : -0.2 * smoothstep(0, 0.3, rear) - 0.2 * smoothstep(1.9, HIGHEST, y)),
    hop: y > HIGHEST ? 0.28 * wanting * Math.abs(wave(t, 1.1)) : 0,
    // It begs with both paws, and cannot stop sniffing.
    pawLift: up * near * (0.45 + 0.35 * wave(t, 1.7)),
    pawLiftRight: up * near * (0.45 - 0.35 * wave(t, 1.7)),
    nose: wanting * wave(t, 7),
    gape: 0.22 * wanting * Math.max(0, wave(t, 1.3)),
    chew: holding ? wave(t, 4.6) : 0,
    earLeft: -0.25 * wanting,
    earRight: -0.25 * wanting,
    blink: holding ? 0.3 : 0,
  };
}

/** Seconds into a nudge: its nose goes under the ball and flicks it away. */
export const NUDGE = { hit: 0.2, length: 0.6 };
/** With a ball: it is all eyes, and `struck` seconds ago it began to nudge it, which was `off` too far away. Or it waits for its turn and can hardly stand still. */
export function nudging(t: number, struck: number, waiting: boolean, off: number): Frame {
  const { hit, length } = NUDGE;
  const [dip, flick] = [between(struck, 0, hit + 0.06, 0.12), between(struck, hit - 0.04, length, 0.14)];
  const eager = waiting ? Math.abs(wave(t, 1.6)) : 0;
  return {
    stand: 0.4 + 0.2 * eager,
    headPitch: 0.3 * dip - 0.4 * flick,
    stretch: 0.5 * flick,
    lunge: Math.min(0.7, Math.max(0, off)) * Math.max(dip, struck < hit + 0.1 ? flick : 0),
    hop: 0.07 * flick + 0.05 * eager,
    wiggle: waiting ? 0.05 * wave(t, 1.6) : 0,
    earLeft: -0.2 - 0.2 * flick,
    earRight: -0.2 - 0.2 * flick,
    nose: 0.5 * wave(t, 6),
  };
}

/** With `count` oranges on its head, the last of which landed `landed` seconds ago. Nothing is the matter. It only gets a little harder every time. */
export function balancing(t: number, count: number, landed: number): Frame {
  const thud = Math.exp(-5 * landed) * smoothstep(0, 0.12, landed);
  const effort = Math.min(1, count / 8);
  return {
    stand: 0.1 - 0.25 * thud,
    squash: 0.15 + 0.9 * thud,
    headPitch: 0.07 * thud + 0.02 * wave(t, 0.23),
    headRoll: (0.02 + 0.07 * effort ** 2) * wave(t, 0.4 + 0.5 * effort),
    wiggle: 0.03 * effort ** 2 * wave(t, 0.9),
    blink: 0.42 + 0.35 * thud,
    chew: 0.3 * Math.max(0, wave(t, 0.31)) * wave(t, 2.6),
  };
}

/** How fast a train goes, 1 being a run, how far apart its carriages are, and how often the engine whistles. */
export const TRAIN = { speed: 0.46, gap: 3.25, toot: 4.2 };
/** Chugging along nose to tail. `side` 1 is the engine. */
export const chugging = ({ t, side }: Action): Frame => ({
  squash: 0.22 * wave(t, 3.2),
  headPitch: side > 0 ? -0.12 : 0.05,
  // The whistle goes with an open mouth.
  gape: side > 0 ? 0.45 * between(t % TRAIN.toot, 0.02, 0.75, 0.12) : 0,
  earLeft: 0.1,
  earRight: 0.1,
});
