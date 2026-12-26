import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { LANDMARKS, type Point } from './guineaPigConfig';
import { DEFAULT_SHAPE } from './bodyShape';
import { createSoftBody, lumpsOf, LUMPS, MAX_DEPTH, PRESS_DEPTH, softnessOf, type SoftBody } from './softBody';
import { readTestModel } from './testModel';

const spot = new THREE.Vector3(0.7, 0, -0.4);

/** Runs the springs for some seconds and returns the depth of the deepest dent in each frame. */
function run(soft: SoftBody, seconds: number, at: THREE.Vector3 | null) {
  return Array.from({ length: Math.round(seconds * 60) }, () => {
    soft.step(1 / 60, at);
    return soft.dents.reduce((deepest, dent) => (Math.abs(dent.depth) > Math.abs(deepest) ? dent.depth : deepest), 0);
  });
}

describe('soft body', () => {
  it('gives under a hand and comes back to exactly its resting shape', () => {
    const soft = createSoftBody();
    expect(run(soft, 1, spot).at(-1)).toBeCloseTo(PRESS_DEPTH, 3);
    expect(run(soft, 1.5, null).at(-1)).toBe(0);
  });

  it('rebounds once and gently, without wobbling like jelly', () => {
    const soft = createSoftBody();
    run(soft, 1, spot);
    const depths = run(soft, 1.5, null);
    expect(Math.min(...depths)).toBeGreaterThan(-0.2 * PRESS_DEPTH);
    const swings = depths.filter((depth, i) => i > 0 && Math.sign(depth) * Math.sign(depths[i - 1]) < 0);
    expect(swings.length).toBeLessThanOrEqual(2);
  });

  it('dents under a tap shorter than a frame', () => {
    const soft = createSoftBody();
    soft.step(1 / 60, spot);
    expect(Math.max(...run(soft, 0.5, null))).toBeGreaterThan(PRESS_DEPTH / 2);
  });

  it('never goes deeper than the limit, even on slow frames', () => {
    const soft = createSoftBody();
    for (let frame = 0; frame < 200; frame++) {
      soft.step(0.1, frame % 3 ? spot : null);
      for (const dent of soft.dents) expect(Math.abs(dent.depth)).toBeLessThanOrEqual(MAX_DEPTH);
    }
  });

  it('lets the old dent recover when the hand lands somewhere else', () => {
    const soft = createSoftBody();
    run(soft, 1, spot);
    const first = soft.dents.find((dent) => dent.depth > 0.05)!;
    run(soft, 1.5, new THREE.Vector3(-0.7, 0, -0.4));
    expect(first.depth).toBe(0);
    expect(first.at.x).toBeCloseTo(0.7);
    expect(soft.dents.filter((dent) => dent.depth > 0.05)).toHaveLength(1);
  });

  describe('fat', () => {
    /** How far the belly swings while the animal is moved, one entry a frame. */
    function carry(soft: SoftBody, seconds: number, where: (t: number) => [number, number, number], dt = 1 / 60) {
      const bones = { hips: new THREE.Bone(), head: new THREE.Bone() };
      return Array.from({ length: Math.round(seconds / dt) }, (_, i) => {
        for (const bone of Object.values(bones)) bone.position.set(...where(i * dt));
        return soft.jiggle(dt, bones);
      });
    }
    const jump = (t: number): [number, number, number] => [0, t > 0.2 && t < 0.65 ? 9 * (t - 0.2) * (0.65 - t) : 0, 0];

    it('hangs still on an animal that stands or glides along', () => {
      expect(Math.max(...carry(createSoftBody(), 2, () => [0, 0, 0]).map(Math.abs))).toBeLessThan(1e-6);
      expect(Math.abs(carry(createSoftBody(), 6, (t) => [0, t, 0]).at(-1)!)).toBeLessThan(0.003);
    });

    it('is thrown about by a jump, bounces a few times and settles', () => {
      const up = carry(createSoftBody(), 3.5, jump);
      const after = up.slice(40);
      expect(Math.min(...after)).toBeLessThan(-0.07);
      expect(after.filter((value, i) => i > 0 && Math.sign(value) !== Math.sign(after[i - 1]) && Math.abs(value - after[i - 1]) > 0.004).length).toBeGreaterThan(3);
      expect(Math.abs(up.at(-1)!)).toBeLessThan(0.004);
    });

    it('jiggles more the fatter it is, but only so far, even on slow frames', () => {
      const swing = (fullness: number, dt?: number) => {
        const soft = createSoftBody();
        soft.fatten({ ...DEFAULT_SHAPE, fullness, belly: fullness });
        return Math.max(...carry(soft, 3, jump, dt).map(Math.abs));
      };
      expect(swing(0.6)).toBeGreaterThan(1.2 * swing(0));
      expect(swing(-1)).toBeLessThan(0.6 * swing(0));
      expect(swing(1, 0.1)).toBeLessThan(2 * LUMPS[0].most);
    });

    it('does not fly after an animal that is put somewhere else', () => {
      expect(Math.max(...carry(createSoftBody(), 1, (t) => (t < 0.5 ? [0, 0, 0] : [9, 0, 9])).map(Math.abs))).toBeLessThan(1e-6);
    });
  });

  it('is soft on the torso and firm on the face, ears and feet', () => {
    const { positions, bones, weights } = readTestModel();
    const softness = softnessOf(positions);
    let jiggly = 0;
    const lumps = lumpsOf(positions, bones, weights);
    const nearest = ([x, y, z]: Point) => {
      let best = 0;
      let bestDistance = Infinity;
      for (let v = 0; v < softness.length; v++) {
        const distance = Math.hypot(positions[v * 3] - x, positions[v * 3 + 1] - y, positions[v * 3 + 2] - z);
        if (distance < bestDistance) [best, bestDistance] = [v, distance];
      }
      jiggly = Math.max(...lumps.slice(best * 3, best * 3 + 3));
      return softness[best];
    };
    for (const point of [LANDMARKS.nose, ...LANDMARKS.eyes, ...LANDMARKS.earCenters, ...LANDMARKS.frontPaws, ...LANDMARKS.hindPaws]) {
      expect(nearest(point)).toBeLessThan(0.05);
      expect(jiggly).toBeLessThan(0.05);
    }
    for (const point of [[0.4, -0.55, -0.3], [0.3, 0.1, -1.2], [0, -0.55, 0.75]] as Point[]) {
      nearest(point);
      expect(jiggly).toBeGreaterThan(0.5);
    }
    expect(nearest([0.8, -0.2, -0.3])).toBeGreaterThan(0.8);
    expect(nearest([0, 0.7, -0.3])).toBeGreaterThan(0.7);
  });
});
