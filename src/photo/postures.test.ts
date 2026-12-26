import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { SPACES } from '../spaces';
import { toShape } from '../character/bodySettings';
import { BREEDS, BREED_NAMES } from '../character/breeds';
import { LANDMARKS } from '../character/guineaPigConfig';
import { REST_POSE } from '../character/rig';
import { lowest, posed, readTestModel } from '../character/testModel';
import { arrange, overlap, sideBySide, spread } from './arrange';
import { POSTURES, type Posture, type Stance } from './postures';

const shapes = BREED_NAMES.map((name) => toShape(BREEDS[name].body, BREEDS[name].face));
const all: [string, Posture][] = Object.entries(POSTURES);
/** One in every four vertices is enough, and quicker. */
const some = new Set(Array.from({ length: readTestModel().positions.length / 12 }, (_, i) => i * 4));
const pose = (stance: Stance, which: number) => posed({ ...REST_POSE, ...stance.pose }, shapes[which], some).filter((_, v) => some.has(v));

/** Its body in the world, as in the app. */
function body(stance: Stance, which: number, { x, z, heading }: { x: number; z: number; heading: number }) {
  const place = new THREE.Matrix4().makeRotationY(heading).setPosition(x, -LANDMARKS.groundY, z);
  return pose(stance, which).map((point) => point.applyMatrix4(place));
}

describe('postures', () => {
  it.each(all)('%s stays above the floor', (_, { stances }) => {
    for (const stance of stances) {
      for (const which of [0, 1]) expect(lowest(pose(stance, which)) - LANDMARKS.groundY).toBeGreaterThan(-0.05);
    }
  });

  it.each(all)('two of them do not run into each other: %s', (_, { stances }) => {
    const both = stances.length === 2 ? stances : sideBySide(stances[0]);
    const measure = (pair: readonly [Stance, Stance]) => {
      const at = arrange(pair, { x: 0, z: 0 }, 0, null);
      const [x, z] = [at[1].x - at[0].x, at[1].z - at[0].z];
      const apart = Math.hypot(x, z);
      return overlap(body(pair[0], 0, at[0]), body(pair[1], 1, at[1]), x / apart, z / apart);
    };
    expect(measure(spread(both, Math.max(0, measure(both))))).toBeLessThan(0.001);
  });
});

describe('overlap', () => {
  const ball = (x: number, z: number) => new THREE.SphereGeometry(1, 60, 40).translate(x, 0, z).attributes.position;
  const points = (x: number, z: number) => {
    const place = ball(x, z);
    return Array.from({ length: place.count }, (_, i) => new THREE.Vector3().fromBufferAttribute(place, i));
  };

  it('tells how far two round things have to move apart', () => {
    expect(overlap(points(0, 0), points(0.5, 0), 1, 0)).toBeCloseTo(1.5, 1);
    expect(overlap(points(0, 0), points(3, 0), 1, 0)).toBeCloseTo(-1, 1);
    expect(overlap(points(0, 0), points(0, 0.8), 0, 1)).toBeCloseTo(1.2, 1);
  });

  it('sees nothing in the way of something that passes beside it', () => {
    expect(overlap(points(0, 0), points(0.5, 3), 1, 0)).toBe(-Infinity);
  });
});

describe('arrange', () => {
  it('puts what is to the right in the picture to the right of the camera', () => {
    const [stand] = arrange([{ turn: 0.3, pose: {}, right: 2 }], { x: 1, z: 1 }, Math.PI / 2, null);
    expect(stand.x).toBeCloseTo(1);
    expect(stand.z).toBeCloseTo(-1);
    expect(stand.heading).toBeCloseTo(Math.PI / 2 + 0.3);
  });

  it('keeps both of them out of the things in a space', () => {
    for (const { pen } of Object.values(SPACES)) {
      for (let view = 0; view < 6; view++) {
        const spots = arrange([{ turn: 0, pose: {}, right: -0.9 }, { turn: 0, pose: {}, right: 0.9 }], pen.home, view, pen);
        for (const spot of spots) {
          const free = pen.freeSpot(spot);
          expect(Math.hypot(free.x - spot.x, free.z - spot.z)).toBeLessThan(0.1);
        }
      }
    }
  });
});
