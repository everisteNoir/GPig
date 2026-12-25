import { describe, expect, it } from 'vitest';
import { BODY_KEYS, DEFAULT_BODY, parseBody, toShape, type BodySettings } from './bodySettings';
import { BREEDS } from './breeds';
import { DEFAULT_SHAPE, shapePoint, shapePositions, weldedNormals, weldIds, type BodyShape } from './bodyShape';
import { LANDMARKS } from './guineaPigConfig';
import { readTestModel } from './testModel';

const { positions, index } = readTestModel();
const weld = weldIds(positions);
const ORIGINAL: BodyShape = DEFAULT_SHAPE;
const LONG: BodyShape = { ...DEFAULT_SHAPE, length: 0.7 };

/** The default sliders, each slider at both ends on its own, and everything at both ends. */
const extremes: BodySettings[] = [
  DEFAULT_BODY,
  ...BODY_KEYS.flatMap((key) => [0, 100].map((value) => ({ ...DEFAULT_BODY, [key]: value }))),
  ...[0, 100].map((value) => Object.fromEntries(BODY_KEYS.map((key) => [key, value])) as BodySettings),
];

describe('body shape', () => {
  it('leaves the model untouched when every amount is zero', () => {
    const shaped = shapePositions(positions, ORIGINAL);
    shaped.forEach((value, i) => expect(value).toBeCloseTo(positions[i], 6));
  });

  it('moves each hind paw as one rigid piece', () => {
    for (const [x, y, z] of LANDMARKS.hindPaws) {
      const centre = shapePoint([x, y, z], DEFAULT_SHAPE);
      const toe = shapePoint([x, y, z + 0.1], DEFAULT_SHAPE);
      expect(toe[2] - centre[2]).toBeCloseTo(0.1, 6);
    }
  });

  it('makes the body longer without turning any triangle inside out', () => {
    const shaped = shapePositions(positions, LONG);
    const depth = (p: Float32Array) => {
      const z = p.filter((_, i) => i % 3 === 2);
      return Math.max(...z) - Math.min(...z);
    };
    expect(depth(shaped)).toBeGreaterThan(depth(positions) + LONG.length * 0.9);

    const before = weldedNormals(weld, positions, index);
    const after = weldedNormals(weld, shaped, index);
    for (let i = 0; i < before.length; i += 3) {
      expect(before[i] * after[i] + before[i + 1] * after[i + 1] + before[i + 2] * after[i + 2]).toBeGreaterThan(0.3);
    }
  });
});

describe('the silly face', () => {
  it('has no folds, whatever body it is on', () => {
    const before = weldedNormals(weld, positions, index);
    for (const body of [BREEDS.apolo.body, ...extremes]) {
      const after = weldedNormals(weld, shapePositions(positions, toShape(body, 1)), index);
      for (let i = 0; i < before.length; i += 3) {
        expect(before[i] * after[i] + before[i + 1] * after[i + 1] + before[i + 2] * after[i + 2]).toBeGreaterThan(0.2);
      }
    }
  });

  it('has eyes further apart and a shorter muzzle, and leaves the feet alone', () => {
    const [plain, silly] = [toShape(DEFAULT_BODY), toShape(DEFAULT_BODY, 1)];
    expect(shapePoint(LANDMARKS.eyes[0], silly)[0]).toBeGreaterThan(shapePoint(LANDMARKS.eyes[0], plain)[0] + 0.05);
    expect(shapePoint(LANDMARKS.nose, silly)[2]).toBeLessThan(shapePoint(LANDMARKS.nose, plain)[2] - 0.05);
    for (const paw of [...LANDMARKS.hindPaws, ...LANDMARKS.frontPaws]) shapePoint(paw, silly).forEach((value, axis) => expect(value).toBeCloseTo(shapePoint(paw, plain)[axis], 1));
  });
});

describe('body sliders', () => {
  const width = (p: Float32Array) => Math.max(...p.filter((_, i) => i % 3 === 0));

  it('widen the torso from slim to round without touching the face', () => {
    const slim = toShape({ ...DEFAULT_BODY, fullness: 0 });
    const round = toShape({ ...DEFAULT_BODY, fullness: 100 });
    expect(width(shapePositions(positions, round))).toBeGreaterThan(width(shapePositions(positions, slim)) * 1.15);
    for (const point of [...LANDMARKS.eyes, LANDMARKS.nose, ...LANDMARKS.earCenters]) {
      const slimPoint = shapePoint(point, slim);
      shapePoint(point, round).forEach((value, axis) => expect(value).toBeCloseTo(slimPoint[axis], 1));
    }
    for (const eye of LANDMARKS.eyes) expect(shapePoint(eye, round)).toEqual(shapePoint(eye, slim));
  });

  it('never push the animal through the floor or fold the surface', () => {
    const before = weldedNormals(weld, shapePositions(positions, DEFAULT_SHAPE), index);
    for (const body of extremes) {
      const shaped = shapePositions(positions, toShape(body));
      const lowest = Math.min(...shaped.filter((_, i) => i % 3 === 1));
      expect(lowest).toBeGreaterThan(LANDMARKS.groundY - 0.01);

      const after = weldedNormals(weld, shaped, index);
      let worst = 1;
      for (let i = 0; i < before.length; i += 3) {
        worst = Math.min(worst, before[i] * after[i] + before[i + 1] * after[i + 1] + before[i + 2] * after[i + 2]);
      }
      expect(worst, JSON.stringify(body)).toBeGreaterThan(0.2);
    }
  });

  it('ignore damaged saved values', () => {
    expect(parseBody(null)).toEqual(DEFAULT_BODY);
    expect(parseBody('nonsense')).toEqual(DEFAULT_BODY);
    expect(parseBody('{"fullness":"fat","width":400,"neck":-3}')).toEqual({ ...DEFAULT_BODY, width: 100, neck: 0 });
  });
});
