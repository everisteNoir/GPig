import * as THREE from 'three';
import type { Point } from '../character/guineaPigConfig';
import { REST_POSE, type Pose } from '../character/rig';
import { REGIONS, type Region } from './regions';

export interface Touch {
  region: Region;
  /** The spot on the original model; tells which way to turn. */
  base: Point;
  /** The same spot on the animal as it is shaped now, in the mesh's own space. */
  at: THREE.Vector3;
}

/** Seconds a reaction goes on after the last touch, so that a quick tap still shows. */
const LINGER = 0.9;
/** How quickly reactions fade in and out, per second. */
const RATE = 7;

/**
 * Turns touches into body language. Each region has its own reaction; they
 * cross-fade as the hand moves and settle back to rest when it leaves.
 */
export function createReactions() {
  const amount: Record<Region, number> = { head: 0, cheek: 0, nose: 0, back: 0, belly: 0 };
  let last: Touch | null = null;
  let left = 0;
  let time = 0;
  // Which way the hand is, from -1 to 1.
  let side = 0;
  let height = 0;
  const direction = new THREE.Vector3();
  const lean = new THREE.Vector3();
  let brushing = 0;
  let previous: THREE.Vector3 | null = null;

  return (dt: number, touch: Touch | null) => {
    time += dt;
    if (touch) [last, left] = [touch, LINGER];
    else left -= dt;
    const active = left > 0 ? last : null;

    const ease = 1 - Math.exp(-RATE * dt);
    for (const region of REGIONS) amount[region] += ((active?.region === region ? 1 : 0) - amount[region]) * ease;
    if (active) {
      side += (THREE.MathUtils.clamp(active.base[0] / 0.45, -1, 1) - side) * ease;
      height += (THREE.MathUtils.clamp((active.base[1] + 0.05) / 0.4, -1, 1) - height) * ease;
    }

    // A moving hand brushes the fur along its path.
    let speed = 0;
    if (touch && previous && dt > 0) {
      const move = touch.at.clone().sub(previous);
      speed = Math.min(1, move.length() / dt / 0.6);
      if (speed > 0) direction.lerp(move.normalize(), 0.2).normalize();
    }
    previous = touch ? touch.at.clone() : null;
    brushing += (speed - brushing) * (1 - Math.exp(-(speed > brushing ? 12 : 4) * dt));
    lean.copy(direction).multiplyScalar(brushing);

    const { head, cheek, nose, back, belly } = amount;
    const wave = (perSecond: number) => Math.sin(time * perSecond * Math.PI * 2);
    const flick = 0.25 * belly * Math.max(0, wave(4));
    const pose: Pose = {
      ...REST_POSE,
      // Lower the head when stroked, sniff when the nose is touched, look down at a touched belly.
      headPitch: 0.17 * head + 0.06 * back - 0.1 * height * cheek + nose * (0.06 * wave(6) - 0.05) + 0.13 * belly,
      headYaw: side * (0.45 * cheek + 0.12 * head + 0.35 * belly),
      // Lean into the hand.
      headRoll: -side * (0.24 * cheek + 0.17 * head),
      earLeft: 0.3 * head + 0.18 * back - 0.2 * nose + flick,
      earRight: 0.3 * head + 0.18 * back - 0.2 * nose + flick,
      breath: back * (0.5 + 0.5 * wave(0.5)) + nose * 0.25 * (0.5 + 0.5 * wave(6)),
      wiggle: 0.07 * belly * wave(5.5) + 0.025 * back * wave(3),
      // Flattens contentedly under a stroke, and half stands up when tickled.
      squash: 0.55 * back + 0.3 * head,
      rear: 0.12 * belly,
      nose: nose * wave(8),
    };
    /** How far the eyes close with pleasure. */
    const blink = Math.min(1, head + 0.72 * cheek + 0.62 * back);
    return { pose, blink, lean };
  };
}
