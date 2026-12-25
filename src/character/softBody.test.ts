import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { LANDMARKS, type Point } from './guineaPigConfig';
import { createSoftBody, MAX_DEPTH, PRESS_DEPTH, softnessOf, type SoftBody } from './softBody';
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

  it('is soft on the torso and firm on the face, ears and feet', () => {
    const { positions } = readTestModel();
    const softness = softnessOf(positions);
    const nearest = ([x, y, z]: Point) => {
      let best = 0;
      let bestDistance = Infinity;
      for (let v = 0; v < softness.length; v++) {
        const distance = Math.hypot(positions[v * 3] - x, positions[v * 3 + 1] - y, positions[v * 3 + 2] - z);
        if (distance < bestDistance) [best, bestDistance] = [v, distance];
      }
      return softness[best];
    };
    for (const point of [LANDMARKS.nose, ...LANDMARKS.eyes, ...LANDMARKS.earCenters, ...LANDMARKS.frontPaws, ...LANDMARKS.hindPaws]) {
      expect(nearest(point)).toBeLessThan(0.05);
    }
    expect(nearest([0.8, -0.2, -0.3])).toBeGreaterThan(0.8);
    expect(nearest([0, 0.7, -0.3])).toBeGreaterThan(0.7);
  });
});
