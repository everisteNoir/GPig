import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { DEFAULT_SHAPE, shapePositions } from './bodyShape';
import { LIP_HALF, lipLine } from './guineaPigConfig';
import { BONE_NAMES, REST_POSE, SIT_DEPTH, STAND_RISE, type Pose } from './rig';
import { lowest, posed, readTestModel } from './testModel';

const { positions, index, bones: indices, weights } = readTestModel();
const count = positions.length / 3;
/** The pose the mesh was made in. */
const AS_MADE: Pose = { ...REST_POSE, stand: SIT_DEPTH / STAND_RISE };

/** The vertices that one bone moves almost by itself. */
const ownedBy = (name: (typeof BONE_NAMES)[number]) =>
  Array.from({ length: count }, (_, v) => v).filter((v) => indices[v * 4] === BONE_NAMES.indexOf(name) && weights[v * 4] > 0.95);
/** One assertion on the worst of many values: thousands of assertions are slow. */
const worst = (values: number[]) => values.reduce((high, value) => Math.max(high, Math.abs(value)), 0);

describe('model', () => {
  it('is one sensibly sized animal', () => {
    const range = (axis: number) => {
      const values = positions.filter((_, i) => i % 3 === axis);
      return values.reduce((high, x) => Math.max(high, x), -9) - values.reduce((low, x) => Math.min(low, x), 9);
    };
    expect(range(2) / range(1)).toBeGreaterThan(1.7); // long, even standing
    expect(range(0)).toBeLessThan(range(1) * 1.2); // not flat or wide
    expect(count).toBeLessThan(25000);
    expect(index.length % 3).toBe(0);
  });

  it('has toes on all four feet', () => {
    for (const paw of ['frontPawLeft', 'frontPawRight', 'hindPawLeft', 'hindPawRight'] as const) {
      expect(ownedBy(paw).length, paw).toBeGreaterThan(40);
    }
  });
});

describe('rig', () => {
  it('gives every vertex weights that add up to one', () => {
    const sums = Array.from({ length: count }, (_, v) => weights[v * 4] + weights[v * 4 + 1] + weights[v * 4 + 2] + weights[v * 4 + 3]);
    expect(worst(sums.map((sum) => sum - 1))).toBeLessThan(1e-5);
  });

  it('matches the mesh as it was made, on any body shape', () => {
    for (const shape of [DEFAULT_SHAPE, { ...DEFAULT_SHAPE, length: 0.4, fullness: 1 }]) {
      const rest = shapePositions(positions, shape);
      const moved = posed(AS_MADE, shape).map((point, v) => point.distanceTo(new THREE.Vector3().fromArray(rest, v * 3)));
      expect(worst(moved)).toBeLessThan(1e-4);
    }
  });

  it('sits low at rest and rises on its legs with its feet left on the floor', () => {
    const [sitting, standing] = [posed(REST_POSE), posed({ ...REST_POSE, stand: 1 })];
    for (const paw of ['frontPawLeft', 'frontPawRight', 'hindPawLeft', 'hindPawRight'] as const) {
      expect(worst(ownedBy(paw).map((v) => standing[v].y - sitting[v].y)), paw).toBeLessThan(0.02);
    }
    for (const v of ownedBy('hips')) expect(standing[v].y - sitting[v].y).toBeCloseTo(STAND_RISE, 1);
    // Nothing goes far through the floor while sitting.
    expect(lowest(sitting)).toBeGreaterThan(lowest(posed(AS_MADE)) - SIT_DEPTH - 0.01);
  });

  it('gets longer and slimmer when it moves', () => {
    const size = (points: THREE.Vector3[], axis: 'x' | 'z') => points.reduce((high, p) => Math.max(high, p[axis]), -9) - points.reduce((low, p) => Math.min(low, p[axis]), 9);
    const [rest, running] = [posed(REST_POSE), posed({ ...REST_POSE, stand: 1, long: 1 })];
    expect(size(running, 'z')).toBeGreaterThan(size(rest, 'z') + 0.45);
    expect(size(running, 'x')).toBeLessThan(size(rest, 'x') * 0.93);
  });

  it('stands on its hind legs without moving its hind feet', () => {
    const [rest, reared] = [posed(REST_POSE), posed({ ...REST_POSE, rear: 1.18, stand: 0.3 })];
    for (const v of ownedBy('frontPawLeft')) expect(reared[v].y - rest[v].y).toBeGreaterThan(0.2);
    for (const v of ownedBy('hindPawLeft')) expect(Math.abs(reared[v].y - rest[v].y)).toBeLessThan(0.02);
    // It would topple if its weight were not over its feet; and it sits on the floor, not in it.
    const feet = ownedBy('hindPawLeft').map((v) => reared[v].z);
    // The middle of the volume, however fine the mesh is here or there.
    let [volume, middle] = [0, 0];
    for (let t = 0; t < index.length; t += 3) {
      const [a, b, c] = [0, 1, 2].map((e) => reared[index[t + e]]);
      const part = a.dot(b.clone().cross(c));
      volume += part;
      middle += (part * (a.z + b.z + c.z)) / 4;
    }
    middle /= volume;
    expect(middle).toBeGreaterThan(Math.min(...feet));
    expect(middle).toBeLessThan(Math.max(...feet));
    expect(lowest(reared)).toBeGreaterThan(lowest(rest) - 0.03);
  });

  it('runs from its back into kicked-out hind legs in one smooth line, seen from the side', () => {
    const bounding = (t: number) => ({ stand: 1, long: 0.5, boundSin: Math.sin(t * Math.PI * 2), boundCos: Math.cos(t * Math.PI * 2) });
    const kicks: Record<string, Partial<Pose>> = {
      'pushing off': bounding(0.48),
      'taking off': bounding(0.55),
      flying: { ...bounding(0.62), fly: 1 },
      'lying flat out': { stand: -0.6, stretch: 0.6, flop: 1 },
    };
    for (const [name, kick] of Object.entries(kicks)) {
      const points = posed({ ...REST_POSE, ...kick });
      const isFoot = points.map((_, v) => BONE_NAMES[indices[v * 4]].includes('Paw'));
      const shank = points.filter((_, v) => BONE_NAMES[indices[v * 4]].startsWith('hindLower'));
      const low = shank.reduce((sum, { y }) => sum + y, 0) / shank.length;
      const top = points.reduce((high, { y, z }) => (z < -1 ? Math.max(high, y) : high), -9);
      // How far back it comes at each height, from the hind leg up to its back.
      const line = Array.from({ length: Math.floor((top - low) / 0.05) }, (_, i) =>
        points.reduce((back, { y, z }, v) => (!isFoot[v] && Math.abs(y - low - i * 0.05) < 0.03 ? Math.min(back, z) : back), 9),
      );
      const hollow = Math.max(...line.map((z, i) => z - Math.min(...line.slice(i))));
      expect(hollow, name).toBeLessThan(0.05);
      const slope = (i: number) => (Math.atan2(0.15, line[i + 3] - line[i]) * 180) / Math.PI;
      const bends = Array.from({ length: line.length - 6 }, (_, i) => slope(i) - slope(i + 3));
      expect(worst(bends), name).toBeLessThan(55);
    }
  });

  it('goes right over in a flip, in one piece, and lands as it was', () => {
    const [standing, over, round] = [0, Math.PI, Math.PI * 2].map((flip) => posed({ ...REST_POSE, stand: 1, fly: 1, flip, hop: 0 }));
    const top = Math.max(...standing.map(({ y }) => y));
    const feet = ownedBy('hindPawLeft');
    for (const v of feet) expect(over[v].y).toBeGreaterThan(top - 0.5);
    expect(lowest(over)).toBeGreaterThan(lowest(standing) - 0.2);
    // Every point is as far from its neighbour as before.
    for (let v = 40; v < count; v += 40) expect(over[v].distanceTo(over[v - 40])).toBeCloseTo(standing[v].distanceTo(standing[v - 40]), 4);
    expect(worst(round.map((point, v) => point.distanceTo(standing[v])))).toBeLessThan(1e-4);
  });

  it('steps in diagonal pairs', () => {
    const [rest, stepping] = [posed(REST_POSE), posed({ ...REST_POSE, gaitSin: 1 })];
    const moved = (name: (typeof BONE_NAMES)[number]) => {
      const owned = ownedBy(name);
      return owned.reduce((sum, v) => sum + stepping[v].z - rest[v].z, 0) / owned.length;
    };
    expect(moved('frontPawLeft')).toBeGreaterThan(0.1);
    expect(moved('hindPawRight')).toBeGreaterThan(0.1);
    expect(moved('frontPawRight')).toBeLessThan(-0.1);
    expect(moved('hindPawLeft')).toBeLessThan(-0.1);
  });

  it('runs in bounds: pushes off with both hind feet, flies out long, lands on the front ones', () => {
    const steps = 24;
    const paws = ['hindPawLeft', 'hindPawRight', 'frontPawLeft', 'frontPawRight'] as const;
    const floor = lowest(posed({ ...REST_POSE, stand: 1 }));
    const feet = paws.map(ownedBy);
    const sample = Array.from({ length: Math.floor(count / 20) }, (_, i) => i * 20);
    const some = new Set([...sample, ...feet.flat()]);
    const frames = Array.from({ length: steps }, (_, i) => {
      const angle = (i / steps) * Math.PI * 2;
      const points = posed({ ...REST_POSE, stand: 1, long: 0.5, boundSin: Math.sin(angle), boundCos: Math.cos(angle) }, DEFAULT_SHAPE, some);
      const z = sample.map((v) => points[v].z);
      return {
        length: z.reduce((high, x) => Math.max(high, x), -9) - z.reduce((low, x) => Math.min(low, x), 9),
        // The toes: the lowest part of each foot.
        toes: feet.map((foot) => foot.reduce((low, v) => (points[v].y < low.y ? points[v] : low), new THREE.Vector3(0, 9, 0))),
      };
    });
    const down = frames.map(({ toes }) => toes.map((toe) => toe.y - floor < 0.035));
    const lengths = frames.map(({ length }) => length);
    expect(Math.max(...lengths) - Math.min(...lengths)).toBeGreaterThan(0.5);
    // The hind feet work together, and there is a moment when nothing touches the floor.
    expect(down.filter(([left, right]) => left !== right).length).toBeLessThanOrEqual(3);
    expect(down.some((feet) => !feet.includes(true))).toBe(true);
    for (const foot of paws.keys()) expect(down.filter((feet) => feet[foot]).length / steps, paws[foot]).toBeGreaterThan(0.25);
    expect(Math.min(...frames.flatMap(({ toes }) => toes.map((toe) => toe.y)))).toBeGreaterThan(floor - 0.04);
  });

  it('opens its mouth between the lips, and leaves no gap there when it is shut', () => {
    // Two vertices in the same place that belong to different lips.
    const seen = new Map<string, number>();
    const pairs: [number, number][] = [];
    for (let v = 0; v < count; v++) {
      const [x, y, z] = positions.slice(v * 3, v * 3 + 3);
      if (z < 1.1 || Math.abs(x) > LIP_HALF || Math.abs(y - lipLine(x)) > 0.004) continue;
      const other = seen.get(String([x, y, z]));
      if (other === undefined) seen.set(String([x, y, z]), v);
      else pairs.push([other, v]);
    }
    expect(pairs.length).toBeGreaterThan(20);
    const lips = new Set(pairs.flat());
    const apart = (pose: Partial<Pose>) => {
      const points = posed({ ...REST_POSE, ...pose }, undefined, lips);
      return Math.max(...pairs.map(([a, b]) => points[a].distanceTo(points[b])));
    };
    expect(apart({})).toBeLessThan(1e-6);
    expect(apart({ headPitch: 0.3, nose: 1, rear: 0.5 })).toBeLessThan(0.02);
    expect(apart({ chew: 1 })).toBeGreaterThan(0.015);
    expect(apart({ gape: 1 })).toBeGreaterThan(0.25);
  });

  it('keeps seams closed in an extreme pose', () => {
    const points = posed({
      breath: 1, headYaw: 0.45, headPitch: 0.3, headRoll: 0.3, earLeft: 0.5, earRight: 0.5, pawLift: 1, wiggle: 0.08, nose: 1,
      pawLiftRight: 1, chew: 1, gape: 1, tongue: 1, hop: 0.45, turn: 0.8, rear: 1.2, stretch: 1, squash: 1, gaitSin: 1, gaitCos: 1, scratch: 1, stand: 1, long: 1,
      boundSin: 1, boundCos: 0, bend: 0.4, pitch: 0.4, fly: 0.5, flop: 1, flip: 1,
    });
    expect(points.every((point) => Number.isFinite(point.x + point.y + point.z))).toBe(true);
    const seen = new Map<string, THREE.Vector3>();
    const gaps: number[] = [];
    points.forEach((point, v) => {
      // Vertices that belong together: same place, moved by the same bones.
      const key = [...positions.subarray(v * 3, v * 3 + 3), ...indices.subarray(v * 4, v * 4 + 4), ...weights.subarray(v * 4, v * 4 + 4)].join();
      const twin = seen.get(key);
      if (twin) gaps.push(point.distanceTo(twin));
      else seen.set(key, point);
    });
    expect(gaps.length).toBeGreaterThan(50);
    expect(worst(gaps)).toBeLessThan(1e-5);
  });
});
