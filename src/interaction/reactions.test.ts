import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { REST_POSE } from '../character/rig';
import { createReactions, type Touch } from './reactions';
import { REGIONS, type Region } from './regions';

const touch = (region: Region, x = 0.4, at = new THREE.Vector3()): Touch => ({ region, base: [x, 0, 0.5], at });

/** Holds a touch (or none) for some seconds and returns the last frame. */
function run(react: ReturnType<typeof createReactions>, seconds: number, held: Touch | null) {
  let result = react(1 / 60, held);
  for (let t = 1 / 60; t < seconds; t += 1 / 60) result = react(1 / 60, held);
  return result;
}

describe('reactions', () => {
  it('rests when nobody touches', () => {
    const { pose, blink, lean } = run(createReactions(), 1, null);
    for (const value of Object.values(pose)) expect(Math.abs(value)).toBe(0);
    expect(blink).toBe(0);
    expect(lean.length()).toBe(0);
  });

  it('reacts differently to every region', () => {
    const head = run(createReactions(), 1, touch('head'));
    expect(head.blink).toBeGreaterThan(0.95);
    expect(head.pose.headPitch).toBeGreaterThan(0.1);

    const left = run(createReactions(), 1, touch('cheek', 0.45));
    const right = run(createReactions(), 1, touch('cheek', -0.45));
    expect(left.pose.headYaw).toBeGreaterThan(0.2);
    expect(right.pose.headYaw).toBeLessThan(-0.2);

    const sniffing = createReactions();
    const twitches = Array.from({ length: 60 }, () => sniffing(1 / 60, touch('nose')).pose.nose);
    expect(Math.max(...twitches) - Math.min(...twitches)).toBeGreaterThan(1.5);

    const back = run(createReactions(), 1, touch('back'));
    expect(back.blink).toBeGreaterThan(0.5);
    expect(back.blink).toBeLessThan(0.75);

    const squirming = createReactions();
    const wiggles = Array.from({ length: 60 }, () => squirming(1 / 60, touch('belly')).pose.wiggle);
    expect(Math.max(...wiggles)).toBeGreaterThan(0.03);
    expect(Math.min(...wiggles)).toBeLessThan(-0.03);
  });

  it('shows a tap, then settles back to rest', () => {
    const react = createReactions();
    react(1 / 60, touch('head'));
    expect(run(react, 0.5, null).blink).toBeGreaterThan(0.9);
    const later = run(react, 2.5, null);
    for (const key of Object.keys(REST_POSE) as (keyof typeof REST_POSE)[]) expect(later.pose[key]).toBeCloseTo(0, 2);
    expect(later.blink).toBeCloseTo(0, 2);
  });

  it('keeps the head within the tested rig limits while the hand wanders', () => {
    const react = createReactions();
    for (let frame = 0; frame < 1200; frame++) {
      const region = REGIONS[Math.floor(frame / 23) % REGIONS.length];
      const { pose } = react(1 / 60, touch(region, Math.sin(frame / 17)));
      expect(Math.abs(pose.headYaw)).toBeLessThan(0.45);
      expect(Math.abs(pose.headPitch)).toBeLessThan(0.3);
      expect(Math.abs(pose.headRoll)).toBeLessThan(0.3);
      expect(Math.abs(pose.earLeft)).toBeLessThan(0.6);
    }
  });

  it('brushes the fur along a moving hand and lets it settle', () => {
    const react = createReactions();
    let lean = react(1 / 60, touch('back')).lean;
    for (let frame = 1; frame < 30; frame++) lean = react(1 / 60, touch('back', 0.4, new THREE.Vector3(0, 0, -frame * 0.02))).lean;
    expect(lean.z).toBeLessThan(-0.8);
    expect(run(react, 2, null).lean.length()).toBeLessThan(0.01);
  });
});
