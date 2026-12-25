import { LANDMARKS, type Point } from './guineaPigConfig';
import { near, smoothstep } from './math';

export interface BodyShape {
  /** Extra torso length, in model units. 0 is the length the model was made with. */
  length: number;
  // The rest run from -1 (slimmer) to 1 (rounder); 0 leaves that part alone.
  fullness: number;
  belly: number;
  width: number;
  height: number;
  cheeks: number;
  neck: number;
}

export const DEFAULT_SHAPE: BodyShape = {
  length: 0, fullness: 0, belly: 0, width: 0, height: 0, cheeks: 0, neck: 0,
};

// The stretch is spread between the rump and the neck; everything ahead of NECK_Z keeps its shape.
const RUMP_Z = -0.75;
const NECK_Z = 0.36;
const AXIS_Y = -0.1;
const HEIGHT_LOSS_PER_LENGTH = 0.22;

const stretchWeight = (z: number) => 1 - smoothstep(RUMP_Z, NECK_Z, z);

/**
 * How far the torso, cheeks and neck swell or shrink at a point. Every mask fades
 * to nothing before the eyes, nose and ears, and the soles never leave the floor.
 */
function bulkOffset(x: number, y: number, z: number, shape: BodyShape): Point {
  const torso = 1 - smoothstep(-0.35, 0.55, z);
  const aboveSole = smoothstep(-0.7, -0.3, y);
  const belly = torso * (1 - smoothstep(-0.25, 0.35, y));
  let neck = smoothstep(-0.05, 0.25, z) * (1 - smoothstep(0.3, 0.62, z)) * smoothstep(-0.65, -0.35, y);
  for (const ear of LANDMARKS.earCenters) neck *= 1 - near(x, y, z, ear, 0.12, 0.26);

  const around = 0.14 * shape.fullness * torso;
  const sideways = around + 0.14 * shape.width * torso + 0.16 * shape.belly * belly + 0.12 * shape.neck * neck;
  let dx = x * sideways;
  const dy =
    (y - AXIS_Y) * (around * 0.9 + 0.1 * shape.neck * neck) * aboveSole +
    (y - LANDMARKS.groundY) * 0.14 * shape.height * torso;

  const cheekSwell = 0.16 * shape.cheeks + 0.06 * shape.fullness;
  for (const cheek of LANDMARKS.cheeks) dx += x * cheekSwell * near(x, y, z, cheek, 0.05, 0.34);
  return [dx, dy, 0];
}

/** Deforms one point of the original model. Always call with original coordinates. */
export function shapePoint([x, y, z]: Point, shape: BodyShape): Point {
  let paw = 0;
  let pawCentre: Point = [x, y, z];
  for (const center of LANDMARKS.hindPaws) {
    const mask = near(x, y, z, center, 0.17, 0.36);
    if (mask > paw) {
      paw = mask;
      pawCentre = center;
    }
  }

  // The hind paws move as whole pieces, sideways with the body but staying on the floor.
  let [dx, dy] = bulkOffset(x, y, z, shape);
  if (paw > 0) {
    const [rigidX] = bulkOffset(pawCentre[0], pawCentre[1], pawCentre[2], shape);
    dx += (rigidX - dx) * paw;
    dy *= 1 - paw;
  }

  // A long body is a little lower than a ball.
  dy -= HEIGHT_LOSS_PER_LENGTH * shape.length * (1 - smoothstep(0, NECK_Z, z)) * smoothstep(0, 0.75, y);

  const weight = stretchWeight(z) * (1 - paw) + stretchWeight(pawCentre[2]) * paw;
  // Re-centre so the longer animal still stands in the middle of the floor.
  return [x + dx, y + dy, z - shape.length * weight + shape.length / 2];
}

export function shapePositions(base: ArrayLike<number>, shape: BodyShape): Float32Array {
  const result = new Float32Array(base.length);
  for (let i = 0; i < base.length; i += 3) {
    result.set(shapePoint([base[i], base[i + 1], base[i + 2]], shape), i);
  }
  return result;
}

/** Numbers each distinct position, so vertices split by a UV seam share an id. */
export function weldIds(base: ArrayLike<number>): Uint32Array {
  const ids = new Map<string, number>();
  const weld = new Uint32Array(base.length / 3);
  for (let v = 0; v < weld.length; v++) {
    const key = `${base[v * 3]},${base[v * 3 + 1]},${base[v * 3 + 2]}`;
    let id = ids.get(key);
    if (id === undefined) ids.set(key, (id = ids.size));
    weld[v] = id;
  }
  return weld;
}

/** Smooth normals that ignore UV seams, so the deformed surface shows no creases. */
export function weldedNormals(weld: Uint32Array, positions: Float32Array, index: ArrayLike<number>): Float32Array {
  const sums = new Float32Array(weld.length * 3);
  for (let t = 0; t < index.length; t += 3) {
    const [a, b, c] = [index[t] * 3, index[t + 1] * 3, index[t + 2] * 3];
    const ux = positions[b] - positions[a];
    const uy = positions[b + 1] - positions[a + 1];
    const uz = positions[b + 2] - positions[a + 2];
    const vx = positions[c] - positions[a];
    const vy = positions[c + 1] - positions[a + 1];
    const vz = positions[c + 2] - positions[a + 2];
    const x = uy * vz - uz * vy;
    const y = uz * vx - ux * vz;
    const z = ux * vy - uy * vx;
    for (let corner = 0; corner < 3; corner++) {
      const id = weld[index[t + corner]] * 3;
      sums[id] += x;
      sums[id + 1] += y;
      sums[id + 2] += z;
    }
  }

  const normals = new Float32Array(positions.length);
  for (let v = 0; v < weld.length; v++) {
    const id = weld[v] * 3;
    const length = Math.hypot(sums[id], sums[id + 1], sums[id + 2]) || 1;
    for (let axis = 0; axis < 3; axis++) normals[v * 3 + axis] = sums[id + axis] / length;
  }
  return normals;
}
