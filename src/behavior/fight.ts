import { smoothstep } from '../character/math';
import type { Action, Frame } from './behavior';
import { punchOf, type Meme } from './memes';
import { tugPunch } from './play';

/**
 * Seconds into a squabble: they butt heads, one and then the other; then there is only a cloud
 * of dust; and when that is `over` they sit there and see stars. The noises follow these times too.
 */
export const FIGHT = {
  butts: [1.1, 1.75],
  cloud: 2.3,
  blows: [2.45, 2.7, 3.05, 3.25, 3.6, 3.85, 4.2, 4.5],
  over: 4.7,
  length: 6.4,
};
/** Something with a noise and a camera of its own. */
export type Show = Meme | 'fight' | 'tug' | 'train';

const wave = (t: number, perSecond: number) => Math.sin(t * perSecond * Math.PI * 2);
const between = (t: number, from: number, to: number, soft: number) => smoothstep(from, from + soft, t) * (1 - smoothstep(to - soft, to, t));

/** A squabble as in a cartoon. The two of them have opposite sides, and `side` 1 strikes first. */
export function fighting({ t, side }: Action): Frame {
  const { butts, cloud, over, length } = FIGHT;
  const inside = between(t, cloud - 0.2, over + 0.15, 0.3);
  const glaring = between(t, 0, cloud, 0.3);
  const dizzy = between(t, over, length, 0.4);
  let [lunge, thrown] = [0, 0];
  butts.forEach((at, i) => {
    if ((side > 0) === (i === 0)) lunge += 0.3 * between(t, at - 0.1, at + 0.3, 0.1) - 0.3 * between(t, at - 0.55, at - 0.02, 0.2);
    else thrown += smoothstep(at, at + 0.08, t) * (1 - smoothstep(at + 0.15, at + 0.5, t));
  });
  return {
    lunge: lunge - 0.35 * thrown + (1.1 + 0.12 * wave(t, 3.1 + side * 0.4)) * inside,
    turn: side * Math.PI * 2 * 4 * smoothstep(0, 1, Math.min(1, Math.max(0, (t - cloud) / (over - cloud)))),
    hop: 0.28 * inside * Math.abs(wave(t + side * 0.1, 1.9)) + 0.1 * thrown,
    stand: 0.45 * glaring + 0.8 * inside,
    long: 0.3 * glaring,
    squash: 0.5 * thrown,
    headPitch: 0.12 * glaring - 0.3 * thrown - 0.6 * Math.max(0, lunge),
    headRoll: side * 0.3 * thrown + 0.4 * inside * wave(t, 3.3) + 0.24 * dizzy * wave(t, 0.9),
    headYaw: 0.16 * dizzy * wave(t + 0.25, 0.9),
    wiggle: 0.05 * glaring * wave(t, 2.2) + 0.09 * dizzy * wave(t, 0.9),
    // Kicking about.
    gaitSin: 0.6 * inside * wave(t, 5),
    gaitCos: 0.6 * inside * Math.cos(t * 5 * Math.PI * 2),
    // Its teeth chatter.
    chew: 0.6 * glaring * Math.max(0, wave(t, 9)),
    earLeft: -0.35 * glaring + 0.4 * thrown,
    earRight: -0.35 * glaring + 0.4 * thrown,
    blink: thrown + 0.45 * dizzy,
  };
}

/** How far the picture zooms in, `t` seconds into a show: it shakes with every blow. */
export function zoomOf(show: Show, t: number): number {
  if (show === 'tug') return tugPunch(t);
  if (show === 'train') return 0;
  return show === 'fight' ? [...FIGHT.butts, ...FIGHT.blows].reduce((sum, at) => sum + (t > at ? 0.07 * Math.exp(-14 * (t - at)) : 0), 0) : punchOf(show, t);
}
