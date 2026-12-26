// Builds src/assets/guinea-pig/cavia.glb, the model the app shows. Run `npm run build:model`.
//
// The downloaded guinea-pig.glb has a lovely photo-textured face, but the rest of it
// is a loaf without legs. This keeps its head as it is (vertices and texture), models
// a new body, jointed legs and toes from rounded volumes, sews the two together, and
// works out which bones move every vertex.
import { readFileSync, writeFileSync } from 'node:fs';
import * as THREE from 'three';
import { weldedNormals, weldIds } from '../src/character/bodyShape';
import { LANDMARKS, LEG_JOINTS, type Point } from '../src/character/guineaPigConfig';
import { near, smoothstep } from '../src/character/math';
import { BONE_NAMES, legExit, type BoneName } from '../src/character/rig';

const ASSETS = 'src/assets/guinea-pig/';

// ---------------------------------------------------------------- the old head

function readSource() {
  const file = readFileSync(`${ASSETS}guinea-pig.glb`);
  const jsonLength = file.readUInt32LE(12);
  const json = JSON.parse(file.toString('utf8', 20, 20 + jsonLength));
  const binary = file.subarray(28 + jsonLength);
  const view = (i: number) => {
    const { byteOffset = 0, byteLength } = json.bufferViews[i];
    return new Uint8Array(binary.subarray(byteOffset, byteOffset + byteLength)).slice();
  };
  const accessor = (i: number) => view(json.accessors[i].bufferView).buffer;
  const { attributes, indices } = json.meshes[0].primitives[0];
  const colour = json.textures[json.materials[0].pbrMetallicRoughness.baseColorTexture.index].source;
  return {
    positions: new Float32Array(accessor(attributes.POSITION)),
    uvs: new Float32Array(accessor(attributes.TEXCOORD_0)),
    index: new Uint32Array(accessor(indices)),
    picture: view(json.images[colour].bufferView),
  };
}

/** How far the flat face of the download is pulled out into a blunt muzzle. */
const SNOUT = 0.15;
/** Its place in front of the new body. */
const HEAD_FORWARD = 0.3 - SNOUT / 2;
const SOURCE_EYE: Point = [0.28, 0.357, 0.682];
const SOURCE_NOSE: Point = [0, -0.04, 0.93];
const SOURCE_CHEEK: Point = [0.45, -0.05, 0.62];

function muzzle(x: number, y: number, z: number): Point {
  const front = smoothstep(0.45, 0.93, z);
  const core = 1 - smoothstep(0.12, 0.62, Math.hypot(x, y - 0.02));
  return [
    -x * SNOUT * 0.6 * front * smoothstep(-0.55, -0.2, y),
    -SNOUT * 0.55 * front * smoothstep(0.05, 0.55, y),
    SNOUT * (front * core + 0.22 * near(x, y, z, SOURCE_NOSE, 0.07, 0.24)),
  ];
}

/** Moves a point of the download to where it goes on the new model. */
function placeHead(x: number, y: number, z: number): Point {
  const ax = Math.abs(x);
  const pulled = muzzle(x, y, z);
  // Each eye moves as one piece, so that it stays round.
  const eye = near(ax, y, z, SOURCE_EYE, 0.09, 0.24);
  const rigid = muzzle(Math.sign(x) * SOURCE_EYE[0], SOURCE_EYE[1], SOURCE_EYE[2]);
  const [dx, dy, dz] = pulled.map((p, i) => p + (rigid[i] - p) * eye);
  const cheek = 0.084 * near(ax, y, z, SOURCE_CHEEK, 0.05, 0.34);
  // Its nape is a hump; the back runs on level from here.
  const nape = 0.1 * smoothstep(0.1, 0.75, y) * (1 - smoothstep(0, 0.4, z));
  return tuckLip(x * (1 + cheek) + dx, y + dy - nape, z + dz + HEAD_FORWARD);
}

/** The download pouts. A guinea pig's lower lip is small, and hidden behind the upper one. */
function tuckLip(x: number, y: number, z: number): Point {
  const lip = smoothstep(-0.146, -0.156, y) * near(x, y, z, [0, -0.165, 1.29], 0.07, 0.17);
  return [x, y + 0.012 * lip, z - 0.06 * lip];
}

/** Above 0 is head, below is body: behind the ears at the top, under the chin at the bottom. */
const aheadOfCut = (y: number, z: number) => z - (0.35 + 0.5 * smoothstep(-0.05, -0.5, y) + 0.6 * smoothstep(-0.5, -0.7, y));

/** Signed distance to a closed mesh, negative inside. */
function meshDistance(positions: Float32Array, index: ArrayLike<number>) {
  const normals = weldedNormals(weldIds(positions), positions, index);
  const triangles = Array.from({ length: index.length / 3 }, (_, t) => {
    const corners = [0, 1, 2].map((e) => new THREE.Vector3().fromArray(positions, index[t * 3 + e] * 3));
    return new THREE.Triangle(corners[0], corners[1], corners[2]);
  });
  // A ball around each triangle, to rule most of them out quickly.
  const balls = new Float64Array(triangles.length * 4);
  triangles.forEach((triangle, t) => {
    const centre = triangle.getMidpoint(new THREE.Vector3());
    balls.set([...centre, Math.max(...[triangle.a, triangle.b, triangle.c].map((corner) => corner.distanceTo(centre)))], t * 4);
  });
  const [point, closest, best, weights, normal, corner] = Array.from({ length: 6 }, () => new THREE.Vector3());
  let found = 0;
  return (x: number, y: number, z: number) => {
    point.set(x, y, z);
    // The last answer is usually close to this one.
    triangles[found].closestPointToPoint(point, best);
    let distance = point.distanceTo(best);
    for (let t = 0, i = 0; t < triangles.length; t++, i += 4) {
      const [dx, dy, dz, reach] = [x - balls[i], y - balls[i + 1], z - balls[i + 2], distance + balls[i + 3]];
      if (dx * dx + dy * dy + dz * dz >= reach * reach) continue;
      triangles[t].closestPointToPoint(point, closest);
      const d = point.distanceTo(closest);
      if (d >= distance) continue;
      distance = d;
      found = t;
      best.copy(closest);
    }
    triangles[found].getBarycoord(best, weights);
    normal.set(0, 0, 0);
    [weights.x, weights.y, weights.z].forEach((w, e) => normal.addScaledVector(corner.fromArray(normals, index[found * 3 + e] * 3), w));
    return point.sub(best).dot(normal) < 0 ? -distance : distance;
  };
}

// ---------------------------------------------------------------- the new body
// Distances are negative inside a shape.

function ellipsoid(x: number, y: number, z: number, c: Point, r: Point): number {
  const [dx, dy, dz] = [(x - c[0]) / r[0], (y - c[1]) / r[1], (z - c[2]) / r[2]];
  const k0 = Math.hypot(dx, dy, dz);
  const k1 = Math.hypot(dx / r[0], dy / r[1], dz / r[2]);
  return k1 === 0 ? -Math.min(...r) : (k0 * (k0 - 1)) / k1;
}

/** A rod from `a` to `b` with rounded ends of radius `ra` and `rb`. */
function rod(x: number, y: number, z: number, a: Point, b: Point, ra: number, rb: number): number {
  const [abx, aby, abz] = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
  const t = Math.min(1, Math.max(0, ((x - a[0]) * abx + (y - a[1]) * aby + (z - a[2]) * abz) / (abx * abx + aby * aby + abz * abz)));
  return Math.hypot(x - a[0] - abx * t, y - a[1] - aby * t, z - a[2] - abz * t) - (ra + (rb - ra) * t);
}

/** Joins two shapes, rounding the crease between them over `k`. */
function blend(a: number, b: number, k: number): number {
  const h = Math.max(k - Math.abs(a - b), 0) / k;
  return Math.min(a, b) - h * h * k * 0.25;
}

function torso(x: number, y: number, z: number): number {
  // Pear shaped: widest and roundest at the rump.
  let d = ellipsoid(x, y, z, [0, 0, -0.86], [0.76, 0.72, 0.85]);
  d = blend(d, ellipsoid(x, y, z, [0, 0, -0.35], [0.76, 0.71, 0.85]), 0.25);
  return blend(d, ellipsoid(x, y, z, [0, 0, 0.27], [0.72, 0.7, 0.6]), 0.25);
}

/** The three parts of a leg on the +X side: top, lower and foot. */
const LEGS = {
  front: (x: number, y: number, z: number) => {
    const { top, middle, paw } = LEG_JOINTS.front;
    return [
      rod(x, y, z, top, middle, 0.2, 0.12),
      // A slim straight forearm, narrowest at the wrist.
      rod(x, y, z, middle, paw, 0.115, 0.066),
      ellipsoid(x, y, z, [0.43, -0.905, 0.63], [0.1, 0.056, 0.13]),
    ];
  },
  hind: (x: number, y: number, z: number) => {
    const { top, middle, paw } = LEG_JOINTS.hind;
    return [
      // The haunch is a big muscle that bulges out of the rump.
      blend(ellipsoid(x, y, z, [0.46, -0.25, -1.04], [0.35, 0.44, 0.44]), rod(x, y, z, top, middle, 0.24, 0.14), 0.1),
      rod(x, y, z, middle, paw, 0.135, 0.064),
      // A long flat foot: a narrow heel at the back, widening to the ball under the toes.
      blend(rod(x, y, z, [0.57, -0.897, -1.235], [0.57, -0.912, -0.98], 0.062, 0.05), ellipsoid(x, y, z, [0.57, -0.914, -0.98], [0.1, 0.05, 0.14]), 0.05),
    ];
  },
};

/** The size of the grid the skin is traced on, and of its finer parts where the legs and feet are. */
const CELL = 0.04;
const FINE_CELL = 0.026;
const BOUNDS = { min: [-1, -1.05, -1.8], max: [1, 1, 1.3] };
const FINE: [number, number][][] = [[[-0.7, -0.32], [0.32, 0.7]], [[-1.05, -0.66]], [[-1.34, -0.82], [0.44, 0.76]]];

function createBody(head: (x: number, y: number, z: number) => number) {
  /** The trunk without legs: it turns into the old head's own shape towards the cut. */
  function trunk(x: number, y: number, z: number): number {
    const ahead = aheadOfCut(y, z);
    const own = smoothstep(-0.55, -0.05, ahead);
    const plain = torso(x, y, z);
    // The old head is slow to measure: only do it near the skin.
    if (own === 0 || Math.abs(plain) > 0.2) return plain;
    // Anything here is cut away again.
    if (ahead > 0.15) return 1;
    return own === 1 ? head(x, y, z) : plain * (1 - own) + head(x, y, z) * own;
  }

  function surface(x: number, y: number, z: number): number {
    let d = trunk(x, y, z);
    // The hind leg grows out of the rump more softly, so that no step is left when it is stretched out.
    for (const [leg, soft] of [[LEGS.front, 0.08], [LEGS.hind, 0.17]] as const) {
      const [top, lower, foot] = leg(Math.abs(x), y, z);
      d = blend(d, blend(blend(top, lower, soft), foot, 0.06), soft + 0.03);
    }
    return d;
  }
  return { trunk, surface };
}

/**
 * Surface nets: one vertex in every grid cell that the surface passes through,
 * and a quad across every grid edge that goes from inside to outside.
 */
function traceSkin(surface: (x: number, y: number, z: number) => number) {
  const lines = BOUNDS.min.map((low, axis) => {
    const at = [low];
    while (at.at(-1)! < BOUNDS.max[axis]) at.push(at.at(-1)! + (FINE[axis].some(([a, b]) => at.at(-1)! >= a && at.at(-1)! < b) ? FINE_CELL : CELL));
    return at;
  });
  const size = lines.map((at) => at.length);
  const stride = [1, size[0], size[0] * size[1]];
  const values = new Float32Array(size[0] * size[1] * size[2]);
  const eachCell = (end: number, visit: (n: number, i: number, j: number, k: number) => void) => {
    for (let k = 0; k < size[2] - end; k++) {
      for (let j = 0; j < size[1] - end; j++) {
        for (let i = 0; i < size[0] - end; i++) visit(i + j * stride[1] + k * stride[2], i, j, k);
      }
    }
  };
  eachCell(0, (n, i, j, k) => {
    values[n] = surface(lines[0][i], lines[1][j], lines[2][k]);
  });

  const positions: number[] = [];
  const vertexOf = new Int32Array(values.length).fill(-1);
  const corner = Array.from({ length: 8 }, (_, c) => (c & 1) * stride[0] + ((c >> 1) & 1) * stride[1] + ((c >> 2) & 1) * stride[2]);
  eachCell(1, (n, i, j, k) => {
    const sum = [0, 0, 0];
    let crossings = 0;
    for (let c = 0; c < 8; c++) {
      for (let axis = 0; axis < 3; axis++) {
        if (c & (1 << axis)) continue;
        const [a, b] = [values[n + corner[c]], values[n + corner[c | (1 << axis)]]];
        if (a < 0 === b < 0) continue;
        for (let q = 0; q < 3; q++) sum[q] += ((c >> q) & 1) + (q === axis ? a / (a - b) : 0);
        crossings++;
      }
    }
    if (crossings === 0) return;
    vertexOf[n] = positions.length / 3;
    [i, j, k].forEach((cell, q) => positions.push(lines[q][cell] + (sum[q] / crossings) * (lines[q][cell + 1] - lines[q][cell])));
  });

  const index: number[] = [];
  eachCell(1, (n, i, j, k) => {
    if (i === 0 || j === 0 || k === 0) return;
    for (let axis = 0; axis < 3; axis++) {
      const inside = values[n] < 0;
      if (inside === values[n + stride[axis]] < 0) continue;
      const [u, v] = [stride[(axis + 1) % 3], stride[(axis + 2) % 3]];
      const quad = [n - u - v, n - v, n, n - u].map((cell) => vertexOf[cell]);
      if (!inside) quad.reverse();
      index.push(quad[0], quad[1], quad[2], quad[0], quad[2], quad[3]);
    }
  });
  return { positions, index };
}

// ---------------------------------------------------------------- sewing

type Triangles = [number, number, number][];

const toTriangles = (index: ArrayLike<number>): Triangles =>
  Array.from({ length: index.length / 3 }, (_, t) => [index[t * 3], index[t * 3 + 1], index[t * 3 + 2]]);

/** The open edges of a surface, by welded vertex, in the direction its triangles run them. */
function openEdges(triangles: Triangles, weld: ArrayLike<number>) {
  const edges = new Map<string, [number, number]>();
  for (const triangle of triangles) {
    triangle.forEach((a, e) => edges.set(`${weld[a]}:${weld[triangle[(e + 1) % 3]]}`, [a, triangle[(e + 1) % 3]]));
  }
  return [...edges].filter(([key]) => !edges.has(key.split(':').reverse().join(':'))).map(([, edge]) => edge);
}

/** Keeps the biggest piece and trims it until its open edge is a single clean ring. */
function trim(triangles: Triangles, weld: ArrayLike<number>): { triangles: Triangles; ring: number[] } {
  for (let pass = 0; pass < 40; pass++) {
    // The biggest connected piece.
    const parent = new Map<number, number>();
    const find = (v: number): number => {
      let root = v;
      while (parent.has(root) && parent.get(root) !== root) root = parent.get(root)!;
      parent.set(v, root);
      return root;
    };
    for (const [a, b, c] of triangles) for (const other of [b, c]) parent.set(find(weld[other]), find(weld[a]));
    const sizes = new Map<number, number>();
    for (const [a] of triangles) sizes.set(find(weld[a]), (sizes.get(find(weld[a])) ?? 0) + 1);
    const [biggest] = [...sizes].sort((a, b) => b[1] - a[1])[0];
    triangles = triangles.filter(([a]) => find(weld[a]) === biggest);

    const edges = openEdges(triangles, weld);
    const next = new Map(edges.map(([a, b]) => [weld[a], [a, b]]));
    const open = new Set(edges.map(([a, b]) => `${weld[a]}:${weld[b]}`));
    const uses = new Map<number, number>();
    for (const [a] of edges) uses.set(weld[a], (uses.get(weld[a]) ?? 0) + 1);
    // Teeth hang on by one side; pinches are passed twice.
    const kept = triangles.filter((triangle) => {
      const free = triangle.filter((a, e) => open.has(`${weld[a]}:${weld[triangle[(e + 1) % 3]]}`)).length;
      return free < 2 && !triangle.some((v) => (uses.get(weld[v]) ?? 0) > 1);
    });
    if (kept.length < triangles.length) {
      triangles = kept;
      continue;
    }
    const ring: number[] = [];
    let at = weld[edges[0][0]];
    do {
      const [a, b] = next.get(at)!;
      ring.push(a);
      at = weld[b];
    } while (at !== weld[edges[0][0]]);
    if (ring.length !== edges.length) throw new Error(`The cut has more than one ring (${ring.length} of ${edges.length} edges).`);
    return { triangles, ring };
  }
  throw new Error('The cut could not be cleaned up.');
}

/** Fills the gap between two rings that run opposite ways round, choosing the shortest stitches. */
function sew(positions: number[], ringA: number[], ringB: number[]): Triangles {
  const at = (v: number) => new THREE.Vector3().fromArray(positions, v * 3);
  const b = ringB.slice().reverse();
  const start = b.reduce((best, v, i) => (at(v).distanceTo(at(ringA[0])) < at(b[best]).distanceTo(at(ringA[0])) ? i : best), 0);
  const [m, n] = [ringA.length, b.length];
  const [A, B] = [(i: number) => ringA[i % m], (j: number) => b[(start + j) % n]];
  // The shortest total length of all stitches, over every way to advance around both rings.
  const cost = Array.from({ length: m + 1 }, () => new Float64Array(n + 1).fill(Infinity));
  cost[0][0] = 0;
  for (let i = 0; i <= m; i++) {
    for (let j = 0; j <= n; j++) {
      if (i + j === 0) continue;
      const length = at(A(i)).distanceTo(at(B(j)));
      cost[i][j] = length + Math.min(i ? cost[i - 1][j] : Infinity, j ? cost[i][j - 1] : Infinity);
    }
  }
  const stitches: Triangles = [];
  for (let [i, j] = [m, n]; i + j > 0; ) {
    // Triangles run each ring's edge the other way round from the surface it belongs to.
    if (j === 0 || (i > 0 && cost[i - 1][j] <= cost[i][j - 1])) stitches.push([A(i), A(--i), B(j)]);
    else stitches.push([A(i), B(j - 1), B(j--)]);
  }
  return stitches;
}

// ---------------------------------------------------------------- toes

/** A spot on the photo texture with the plain brown of a claw. */
const CLAW_UV = [0.9765, 0.4297] as const;

/** The toes and claws of one side: four in front, three behind. */
function toes(side: 1 | -1) {
  const suffix = side === 1 ? 'Left' : 'Right';
  const up = new THREE.Vector3(0, 1, 0);
  const place = (shape: THREE.BufferGeometry, from: THREE.Vector3, to: THREE.Vector3) => {
    shape.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(up, to.clone().sub(from).normalize()));
    const middle = from.clone().add(to).divideScalar(2);
    shape.translate(middle.x, middle.y, middle.z);
    return { positions: shape.getAttribute('position').array, index: shape.getIndex()!.array };
  };
  return ([['front', 0.43, 0.71, 0.05, 4], ['hind', 0.57, -0.93, 0.055, 3]] as const).flatMap(([name, x, z, spread, count]) =>
    Array.from({ length: count }, (_, i) => {
      const out = i - (count - 1) / 2;
      const bone = `${name}Paw${suffix}` as BoneName;
      // The middle toes are the longest; all fan out a little.
      const reach = 0.075 - 0.022 * Math.abs(out);
      const at = (along: number, y: number) => new THREE.Vector3(side * (x + out * spread * (1 + 3.5 * along)), y, z + along);
      const [root, tip, point] = [at(-0.04, -0.91), at(reach, -0.934), at(reach + 0.085, -0.958)];
      return [
        { bone, claw: false, ...place(new THREE.CapsuleGeometry(0.029, root.distanceTo(tip), 5, 10), root, tip) },
        { bone, claw: true, ...place(new THREE.ConeGeometry(0.016, tip.distanceTo(point), 6, 1), tip, point) },
      ];
    }).flat(),
  );
}

// ---------------------------------------------------------------- bones

type Influence = [BoneName, number];

/** Which bones move a point of the skin, going by the parts of the body it is nearest to. */
function skinBones(x: number, y: number, z: number, trunk: number): Influence[] {
  const side = x >= 0 ? 'Left' : 'Right';
  const ax = Math.abs(x);
  const [front, hind] = [LEGS.front(ax, y, z), LEGS.hind(ax, y, z)];
  // The shoulder and haunch are part of the body: the leg itself only moves what sticks out.
  const flesh = Math.min(trunk, front[0], hind[0]);
  const out = smoothstep(0, 0.08, flesh);
  const nearest = Math.min(flesh, ...front, ...hind);
  const pull = (d: number) => Math.exp(-(d - nearest) / 0.04);

  const influences: Influence[] = [];
  for (const [name, parts] of [['front', front], ['hind', hind]] as const) {
    influences.push([`${name}Lower${side}`, pull(parts[1]) * out]);
    influences.push([`${name}Paw${side}`, pull(parts[2]) * 1.2 * out]);
  }

  let body = pull(flesh);
  const onHead = smoothstep(0.3, 0.8, z + 0.25 * y);
  // The flesh around a leg goes along when it reaches out (see rig.ts). It fades out
  // widely, so that the body tapers into the leg without a crease.
  for (const [name, reach, behind] of [['front', 0.62, 0], ['hind', 1.1, 0.2]] as const) {
    const [px, py, pz] = legExit(name);
    const [left, right] = [1, -1].map((s) => 1 - smoothstep(0, reach, Math.hypot(x - s * px, y - py, z - pz + behind)));
    const both = (left + right - left * right) / (left + right || 1);
    influences.push([`${name}UpperLeft`, body * left * both * (1 - onHead)], [`${name}UpperRight`, body * right * both * (1 - onHead)]);
    body *= 1 - (left + right) * both * (1 - onHead);
  }
  const forward = smoothstep(-0.9, 0.3, z);
  const ear = near(ax, y, z, LANDMARKS.earCenters[0], 0.09, 0.19);
  const nose = near(x, y, z, LANDMARKS.nose, 0.08, 0.2);
  const jaw = near(x, y, z, LANDMARKS.mouth, 0.05, 0.17);
  influences.push(
    [`ear${side}`, body * ear],
    ['head', body * (1 - ear) * onHead * (1 - nose) * (1 - jaw)],
    ['nose', body * (1 - ear) * onHead * nose],
    ['jaw', body * (1 - ear) * onHead * (1 - nose) * jaw],
    ['chest', body * (1 - ear) * (1 - onHead) * forward],
    ['hips', body * (1 - ear) * (1 - onHead) * (1 - forward)],
  );
  return influences;
}

// ---------------------------------------------------------------- everything together

const source = readSource();
const placed = new Float32Array(source.positions.length);
for (let v = 0; v < placed.length; v += 3) {
  placed.set(placeHead(source.positions[v], source.positions[v + 1], source.positions[v + 2]), v);
}
const { trunk, surface } = createBody(meshDistance(placed, source.index));

// Both surfaces are open where they meet, a little apart.
const GAP = 0.02;
const traced = traceSkin(surface);
const bodySide = trim(
  toTriangles(traced.index).filter((t) => t.every((v) => aheadOfCut(traced.positions[v * 3 + 1], traced.positions[v * 3 + 2]) < -GAP)),
  Array.from({ length: traced.positions.length / 3 }, (_, v) => v),
);
const headSide = trim(
  toTriangles(source.index).filter((t) => t.every((v) => aheadOfCut(placed[v * 3 + 1], placed[v * 3 + 2]) > GAP)),
  weldIds(source.positions),
);

const positions: number[] = [];
const uvs: number[] = [];
/** How much of the photo texture shows: none on the new body, fading in over the back of the head. */
const textured: number[] = [];
const triangles: Triangles = [];
function append(part: Triangles, from: ArrayLike<number>, look: (v: number) => [number, number, number]) {
  const moved = new Map<number, number>();
  for (const triangle of part) {
    triangles.push(
      triangle.map((v) => {
        let to = moved.get(v);
        if (to === undefined) {
          moved.set(v, (to = positions.length / 3));
          positions.push(from[v * 3], from[v * 3 + 1], from[v * 3 + 2]);
          const [u, w, shown] = look(v);
          uvs.push(u, w);
          textured.push(shown);
        }
        return to;
      }) as [number, number, number],
    );
  }
  return moved;
}
const bodyAt = append(bodySide.triangles, traced.positions, () => [0, 0, 0]);
const headAt = append(headSide.triangles, placed, (v) => [
  source.uvs[v * 2], source.uvs[v * 2 + 1], smoothstep(0.04, 0.24, aheadOfCut(placed[v * 3 + 1], placed[v * 3 + 2])),
]);
const seam = [...bodySide.ring.map((v) => bodyAt.get(v)!), ...headSide.ring.map((v) => headAt.get(v)!)];
triangles.push(...sew(positions, bodySide.ring.map((v) => bodyAt.get(v)!), headSide.ring.map((v) => headAt.get(v)!)));

// Even out the new skin, and the seam more than the rest. The face is left alone.
{
  const weld = weldIds(positions);
  const around: Set<number>[] = [];
  for (const triangle of triangles) {
    triangle.forEach((a, e) => {
      const b = triangle[(e + 1) % 3];
      (around[weld[a]] ??= new Set()).add(weld[b]);
      (around[weld[b]] ??= new Set()).add(weld[a]);
    });
  }
  const amount = new Map<number, number>();
  let ring = new Set(seam.map((v) => weld[v]));
  for (const strength of [0.6, 0.6, 0.5, 0.35, 0.2]) {
    const wider = new Set<number>();
    for (const v of ring) {
      if (!amount.has(v)) amount.set(v, strength);
      for (const other of around[v]) if (!amount.has(other)) wider.add(other);
    }
    ring = wider;
  }
  const first = new Map<number, number>();
  weld.forEach((id, v) => first.has(id) || first.set(id, v));
  const at = Array.from({ length: first.size }, (_, id) => new THREE.Vector3().fromArray(positions, first.get(id)! * 3));
  const onBody = new Set([...bodyAt.values()].map((v) => weld[v]));
  for (let pass = 0; pass < 8; pass++) {
    const before = at.map((point) => point.clone());
    at.forEach((point, id) => {
      // Two light passes take the grid's ripples out of the body.
      const strength = amount.get(id) ?? (onBody.has(id) && pass < 2 ? 0.5 : 0);
      if (strength === 0) return;
      const middle = new THREE.Vector3();
      for (const other of around[id]) middle.add(before[other]);
      point.lerp(middle.divideScalar(around[id].size), strength);
    });
  }
  weld.forEach((id, v) => at[id].toArray(positions, v * 3));
}

const influences: Influence[][] = [];
for (let v = 0; v < positions.length; v += 3) {
  const [x, y, z] = [positions[v], positions[v + 1], positions[v + 2]];
  influences.push(skinBones(x, y, z, aheadOfCut(y, z) > 0.1 ? 0 : trunk(x, y, z)));
}
for (const toe of [...toes(1), ...toes(-1)]) {
  append(toTriangles(toe.index), toe.positions, () => (toe.claw ? [...CLAW_UV, 1] : [0, 0, 0]));
  while (influences.length < positions.length / 3) influences.push([[toe.bone, 1]]);
}

const count = positions.length / 3;
const joints = new Uint8Array(count * 4);
const weights = new Float32Array(count * 4);
influences.forEach((list, v) => {
  const strongest = list.sort((a, b) => b[1] - a[1]).slice(0, 4);
  const total = strongest.reduce((sum, [, weight]) => sum + weight, 0);
  strongest.forEach(([name, weight], i) => {
    joints[v * 4 + i] = BONE_NAMES.indexOf(name);
    weights[v * 4 + i] = weight / total;
  });
});

// ---------------------------------------------------------------- writing the file

const chunks: Uint8Array[] = [];
const bufferViews: { buffer: 0; byteOffset: number; byteLength: number }[] = [];
let size = 0;
function store(data: Uint8Array): number {
  const padded = new Uint8Array(Math.ceil(data.byteLength / 4) * 4);
  padded.set(data);
  bufferViews.push({ buffer: 0, byteOffset: size, byteLength: data.byteLength });
  chunks.push(padded);
  size += padded.byteLength;
  return bufferViews.length - 1;
}
const accessors: object[] = [];
function accessor(data: Float32Array | Uint8Array | Uint16Array, type: string, items: number, extra = {}): number {
  const componentType = data instanceof Float32Array ? 5126 : data instanceof Uint16Array ? 5123 : 5121;
  const bufferView = store(new Uint8Array(data.buffer));
  accessors.push({ bufferView, componentType, count: data.length / items, type, ...extra });
  return accessors.length - 1;
}
if (count > 65535) throw new Error('Too many vertices for a 16-bit index.');
const range = (pick: (...values: number[]) => number) =>
  [0, 1, 2].map((axis) => positions.reduce((best, value, i) => (i % 3 === axis ? pick(best, Math.fround(value)) : best), positions[axis]));
const attributes = {
  POSITION: accessor(new Float32Array(positions), 'VEC3', 3, { min: range(Math.min), max: range(Math.max) }),
  TEXCOORD_0: accessor(new Float32Array(uvs), 'VEC2', 2),
  _TEXTURED: accessor(new Float32Array(textured), 'SCALAR', 1),
  JOINTS_0: accessor(joints, 'VEC4', 4),
  WEIGHTS_0: accessor(weights, 'VEC4', 4),
};
const indices = accessor(new Uint16Array(triangles.flat()), 'SCALAR', 1);
const picture = store(source.picture);
const json = {
  asset: { version: '2.0', generator: 'cavia scripts/build-model.ts' },
  scene: 0,
  scenes: [{ nodes: [0] }],
  nodes: [{ mesh: 0, name: 'GuineaPig' }],
  meshes: [{ primitives: [{ attributes, indices, material: 0 }] }],
  materials: [{ pbrMetallicRoughness: { baseColorTexture: { index: 0 }, metallicFactor: 0, roughnessFactor: 0.85 } }],
  textures: [{ source: 0 }],
  images: [{ mimeType: 'image/jpeg', bufferView: picture }],
  accessors,
  bufferViews,
  buffers: [{ byteLength: size }],
};
const text = Buffer.from(JSON.stringify(json));
const header = Buffer.concat([text, Buffer.alloc((4 - (text.length % 4)) % 4, ' ')]);
const start = Buffer.alloc(20);
[0x46546c67, 2, 28 + header.length + size, header.length, 0x4e4f534a].forEach((value, i) => start.writeUInt32LE(value, i * 4));
const middle = Buffer.alloc(8);
[size, 0x004e4942].forEach((value, i) => middle.writeUInt32LE(value, i * 4));
writeFileSync(`${ASSETS}cavia.glb`, Buffer.concat([start, header, middle, ...chunks]));
console.log(`cavia.glb: ${count} vertices, ${triangles.length} triangles, from ${range(Math.min)} to ${range(Math.max)}`);
