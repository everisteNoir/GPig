import { describe, expect, it } from 'vitest';
import { REST_POSE, type Pose } from './rig';
import { createSprings } from './springs';

/** Feeds the springs one pose for a while and collects what comes out. */
function play(springs: ReturnType<typeof createSprings>, pose: Partial<Pose>, seconds: number, dt = 1 / 60) {
  return Array.from({ length: Math.round(seconds / dt) }, () => {
    const out = { ...REST_POSE, ...pose };
    const belly = springs(dt, out, 0);
    return { pose: out, belly };
  });
}

describe('springs', () => {
  it('leaves a still animal alone', () => {
    for (const { pose, belly } of play(createSprings(), { headYaw: 0.2, stand: 0.5 }, 1)) {
      expect(pose.headYaw).toBeCloseTo(0.2);
      expect(pose.stand).toBeCloseTo(0.5);
      expect(Math.abs(belly.up)).toBeLessThan(1e-6);
    }
  });

  it('swings past where it is going, then settles there', () => {
    const springs = createSprings();
    play(springs, {}, 0.2);
    const yaw = play(springs, { headYaw: 0.4 }, 2).map(({ pose }) => pose.headYaw);
    expect(Math.max(...yaw)).toBeGreaterThan(0.42);
    expect(Math.max(...yaw)).toBeLessThan(0.6);
    expect(yaw.at(-1)).toBeCloseTo(0.4, 3);
  });

  it('stretches in a jump, squashes on landing and wobbles for a moment', () => {
    const springs = createSprings();
    play(springs, {}, 0.2);
    const air = Array.from({ length: 30 }, (_, i) => play(springs, { hop: 3 * (i / 30) * (1 - i / 30) }, 1 / 60)[0]);
    const after = play(springs, {}, 2);
    expect(Math.min(...air.map(({ pose }) => pose.squash))).toBeLessThan(-0.3);
    expect(Math.max(...after.map(({ pose }) => pose.squash))).toBeGreaterThan(0.15);
    expect(Math.max(...after.map(({ belly }) => Math.abs(belly.up)))).toBeGreaterThan(0.03);
    expect(Math.abs(after.at(-1)!.belly.up)).toBeLessThan(0.002);
  });

  it('stays steady when frames are slow', () => {
    const springs = createSprings();
    play(springs, {}, 0.2, 0.1);
    const frames = play(springs, { headPitch: 0.3, squash: 1, earLeft: 0.5 }, 5, 0.1);
    expect(Math.max(...frames.map(({ pose }) => Math.abs(pose.earLeft)))).toBeLessThan(1);
    expect(frames.at(-1)!.pose.squash).toBeCloseTo(1, 2);
  });
});
