import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

type Paint = THREE.ColorRepresentation | ((at: THREE.Vector3) => THREE.ColorRepresentation);

/** Paints a shape, so that everything can be merged into one mesh. `sway` is how much each point swings, from its Y. */
export function painted(shape: THREE.BufferGeometry, paint: Paint, sway: (y: number) => number = () => 0): THREE.BufferGeometry {
  const piece = shape.index ? shape.toNonIndexed() : shape;
  const position = piece.getAttribute('position');
  const [colour, at] = [new THREE.Color(), new THREE.Vector3()];
  const [colours, swing]: number[][] = [[], []];
  for (let v = 0; v < position.count; v++) {
    at.fromBufferAttribute(position, v);
    if (typeof paint === 'function') colour.set(paint(at));
    else if (!v) colour.set(paint);
    colours.push(colour.r, colour.g, colour.b);
    swing.push(sway(at.y));
  }
  piece.setAttribute('color', new THREE.Float32BufferAttribute(colours, 3));
  piece.setAttribute('sway', new THREE.Float32BufferAttribute(swing, 1));
  return piece.deleteAttribute('uv');
}

/** Roughens a surface into fluff. */
export function fluffy(shape: THREE.BufferGeometry, depth: number): THREE.BufferGeometry {
  const [position, normal] = [shape.getAttribute('position'), shape.getAttribute('normal')];
  for (let v = 0; v < position.count; v++) {
    const [x, y, z] = [position.getX(v), position.getY(v), position.getZ(v)];
    // From the place and not from a list, so that the two sides of a seam agree.
    const noise = Math.sin(x * 91 + y * 47) * Math.sin(y * 83 + z * 59) * Math.sin(z * 97 - x * 31);
    position.setXYZ(v, x + normal.getX(v) * noise * depth, y + normal.getY(v) * noise * depth, z + normal.getZ(v) * noise * depth);
  }
  shape.computeVertexNormals();
  return shape;
}

/** Moves every point of a shape and lights it afresh. */
function bent(shape: THREE.BufferGeometry, move: (at: THREE.Vector3) => void): THREE.BufferGeometry {
  const position = shape.getAttribute('position');
  const at = new THREE.Vector3();
  for (let v = 0; v < position.count; v++) {
    move(at.fromBufferAttribute(position, v));
    position.setXYZ(v, at.x, at.y, at.z);
  }
  shape.computeVertexNormals();
  return shape;
}

const ball = (size: number, x = 1, y = 1, z = 1) => new THREE.SphereGeometry(size, 24, 16).scale(x, y, z);

/** Something to wear, and the point of it that hangs loose, if any. */
export interface Accessory {
  geometry: THREE.BufferGeometry;
  tip: THREE.Vector3;
}
const accessory = (pieces: THREE.BufferGeometry[], tip = new THREE.Vector3()): Accessory => ({ geometry: mergeGeometries(pieces), tip });

/** The middle of the hat from the brim (0) to the tip (1): it leans over and droops. */
const hatLine = (t: number) => new THREE.Vector3(0.4 * t ** 1.8, 0.56 * t - 0.24 * t ** 3, -0.14 * t);

export function createSantaHat(): Accessory {
  const up = new THREE.Vector3(0, 1, 0);
  const cloth = bent(new THREE.CylinderGeometry(1, 1, 1, 28, 18, true), (at) => {
    const t = at.y + 0.5;
    const turn = Math.atan2(at.x, at.z);
    // Soft creases where it bends.
    const radius = 0.27 * (1 - t) ** 0.85 + 0.035 + 0.012 * Math.sin(t * 19 + Math.cos(turn) * 2) * Math.sin(Math.PI * t);
    // Each ring stands square to the line.
    const along = hatLine(Math.min(1, t + 0.02)).sub(hatLine(Math.max(0, t - 0.02))).normalize();
    at.setY(0).multiplyScalar(radius).applyQuaternion(new THREE.Quaternion().setFromUnitVectors(up, along)).add(hatLine(t));
  });
  const tip = hatLine(1).add(new THREE.Vector3(0.05, -0.03, 0));
  return accessory([
    painted(cloth, 0xc8232c, (y) => Math.min(1, Math.max(0, y / tip.y)) ** 2),
    painted(fluffy(new THREE.TorusGeometry(0.275, 0.075, 20, 64).rotateX(Math.PI / 2), 0.02), 0xfffaf2),
    painted(fluffy(new THREE.SphereGeometry(0.105, 32, 24), 0.022).translate(...tip.toArray()), 0xfffaf2, () => 1),
  ], tip);
}

/** A cap in bright panels. Its propeller is a piece of its own, because it turns. */
export function createPropellerCap() {
  const colours = [0xd93a3a, 0xf4c53a, 0x3a7bd9, 0x3fae5a];
  const panels = 8;
  const pieces = Array.from({ length: panels }, (_, i) =>
    painted(new THREE.SphereGeometry(0.31, 6, 14, (i / panels) * Math.PI * 2, (Math.PI * 2) / panels, 0, Math.PI / 2).scale(1, 0.72, 1), colours[i % 4]),
  );
  // The peak, over its forehead.
  const peak = bent(new THREE.CylinderGeometry(0.3, 0.3, 0.025, 28, 1, false, -1.1, 2.2).translate(0, 0, 0.12), (at) => void (at.y -= 0.22 * at.x * at.x));
  pieces.push(painted(peak, 0xd93a3a), painted(new THREE.CylinderGeometry(0.014, 0.014, 0.12, 8).translate(0, 0.27, 0), 0x8a8f98));
  const blades = [0, 1].map((i) =>
    painted(new THREE.BoxGeometry(0.27, 0.012, 0.075).rotateX(0.45).translate(0.14, 0, 0).rotateY(i * Math.PI), i ? 0xf4c53a : 0xd93a3a),
  );
  return { cap: accessory(pieces), propeller: mergeGeometries([...blades, painted(ball(0.03), 0x3a7bd9)]), height: 0.335 };
}

/** Sunny side up, and still wobbling. */
export function createFriedEgg(): Accessory {
  const rim = (turn: number) => 0.32 + 0.045 * Math.sin(turn * 3 + 0.6) + 0.03 * Math.sin(turn * 5 + 2);
  const white = bent(new THREE.SphereGeometry(1, 48, 14), (at) => {
    const out = Math.hypot(at.x, at.z);
    const wide = rim(Math.atan2(at.x, at.z));
    // It drapes over the head.
    at.set(at.x * wide, at.y * 0.03 + 0.045 - 1.05 * (out * wide) ** 2, at.z * wide);
  });
  const yolk = bent(new THREE.SphereGeometry(0.135, 28, 18, 0, Math.PI * 2, 0, Math.PI / 2), (at) => void (at.y = at.y * 0.8 + 0.045));
  return accessory([
    painted(white, ({ x, z }) => (Math.hypot(x, z) / rim(Math.atan2(x, z)) > 0.93 ? 0xe8c48a : 0xfffdf6), (y) => 0.25 * Math.max(0, y + 0.05)),
    painted(yolk, 0xf6a313, (y) => 3.4 * Math.max(0, y - 0.045)),
  ], new THREE.Vector3(0, 0.15, 0));
}

/** Half a watermelon with a zigzag edge, as a helmet. */
export function createWatermelon(): Accessory {
  const shell = (size: number) =>
    bent(new THREE.SphereGeometry(size, 96, 20, 0, Math.PI * 2, 0, Math.PI / 2), (at) => {
      const low = 1 - Math.min(1, at.y / (size * 0.35));
      const tooth = Math.abs(((((Math.atan2(at.x, at.z) / Math.PI) * 6) % 1) + 1) % 1 - 0.5) * 2;
      if (low > 0) at.y -= low * 0.09 * tooth;
    });
  const rind = painted(shell(0.375), (at) => {
    const turn = Math.atan2(at.x, at.z);
    return Math.sin(turn * 9 + 0.9 * Math.sin(at.y * 24)) > 0.25 ? 0x1f5a2b : 0x57a846;
  });
  const band = painted(shell(0.36), 0xe9f3cf);
  return accessory([rind, band, painted(shell(0.345), 0xe5434d), painted(new THREE.CylinderGeometry(0.014, 0.02, 0.08, 7).rotateZ(0.35).translate(-0.01, 0.4, 0), 0x6b7a3a)]);
}

export function createTrafficCone(): Accessory {
  const height = 0.56;
  const side = (from: number, to: number) => {
    const radius = (t: number) => 0.2 - 0.165 * t;
    return new THREE.CylinderGeometry(radius(to), radius(from), (to - from) * height, 28, 3, true).translate(0, ((from + to) / 2) * height, 0);
  };
  const sway = (y: number) => 0.3 * Math.max(0, y / height) ** 1.5;
  const base = new THREE.BoxGeometry(0.52, 0.045, 0.52).translate(0, -0.01, 0);
  return accessory([
    painted(base, 0xe8591c),
    ...([[0, 0.3, 0xf26a1b], [0.3, 0.5, 0xfdfaf2], [0.5, 0.68, 0xf26a1b], [0.68, 0.8, 0xfdfaf2], [0.8, 1, 0xf26a1b]] as const).map(([from, to, paint]) => painted(side(from, to), paint, sway)),
    painted(new THREE.CircleGeometry(0.035, 20).rotateX(-Math.PI / 2).translate(0, height, 0), 0x3a2417, sway),
  ], new THREE.Vector3(0, height, 0));
}

/** A rotating alarm light. Its dome and its beams are pieces of their own, because they shine and turn. */
export function createSiren() {
  const socket = accessory([
    painted(new THREE.CylinderGeometry(0.235, 0.265, 0.075, 36).translate(0, 0.03, 0), 0x1c1c20),
    painted(new THREE.TorusGeometry(0.215, 0.022, 10, 40).rotateX(Math.PI / 2).translate(0, 0.072, 0), 0x8a8f98),
    painted(new THREE.CylinderGeometry(0.03, 0.03, 0.16, 10).translate(0, 0.14, 0), 0xd8dbe2),
  ]);
  const dome = mergeGeometries([
    new THREE.CylinderGeometry(0.185, 0.2, 0.2, 36, 1, true).translate(0, 0.17, 0),
    new THREE.SphereGeometry(0.185, 36, 12, 0, Math.PI * 2, 0, Math.PI / 2).scale(1, 0.62, 1).translate(0, 0.27, 0),
  ]);
  // Two cones of light, back to back, that fade away from the lamp.
  const long = 1.5;
  const beams = mergeGeometries([0, 1].map((i) =>
    new THREE.CylinderGeometry(0.34, 0.05, long, 24, 8, true).translate(0, long / 2, 0).rotateX(Math.PI / 2).rotateY(i * Math.PI).translate(0, 0.2, 0),
  ));
  const { array, count } = beams.getAttribute('position');
  const colours = Array.from({ length: count }, (_, v) => [1, 0.05, 0.02, 0.6 * Math.max(0, 1 - Math.hypot(array[v * 3], array[v * 3 + 2]) / long) ** 1.5]);
  beams.setAttribute('color', new THREE.Float32BufferAttribute(colours.flat(), 4));
  return { socket, dome, beams };
}

export function createRubberDuck(): Accessory {
  const sway = (y: number) => 0.45 * Math.max(0, y / 0.42);
  const yellow = 0xf9cf2f;
  const body = bent(ball(0.21, 0.92, 0.72, 1.12), (at) => {
    // The tail turns up behind.
    if (at.z < 0) at.y += 1.9 * at.z * at.z;
  }).translate(0, 0.12, -0.02);
  const pieces = [painted(body, yellow, sway), painted(ball(0.135).translate(0, 0.34, 0.12), yellow, sway)];
  for (const side of [-1, 1]) {
    pieces.push(painted(ball(0.12, 0.35, 0.6, 1).rotateX(0.25).translate(side * 0.185, 0.15, -0.04), 0xf3bd1f, sway));
    pieces.push(painted(ball(0.022).translate(side * 0.066, 0.375, 0.235), 0x17120e, sway), painted(ball(0.008).translate(side * 0.066 + 0.006, 0.384, 0.254), 0xffffff, sway));
  }
  for (const [y, size] of [[0.335, 1], [0.312, 0.8]]) pieces.push(painted(ball(0.075, 1 * size, 0.22, 0.9 * size).translate(0, y, 0.265), 0xef7d1a, sway));
  return accessory(pieces, new THREE.Vector3(0, 0.42, 0));
}

/** Puts one half of a pair of glasses in front of an eye. */
const atEye = (shape: THREE.BufferGeometry, side: number) => shape.rotateY(side * 0.52).translate(side * 0.262, 0.385, 1.035);

/** Two rims with their arms and bridge; the lenses are optional. */
function frames(outline: (grow: number) => THREE.Vector2[], colour: number, lens?: number): THREE.BufferGeometry[] {
  const pieces: THREE.BufferGeometry[] = [];
  for (const side of [-1, 1]) {
    const rim = new THREE.Shape(outline(0.024));
    rim.holes.push(new THREE.Path(outline(-0.004)));
    pieces.push(painted(atEye(new THREE.ExtrudeGeometry(rim, { depth: 0.03, bevelSize: 0.006, bevelThickness: 0.006, bevelSegments: 2 }).translate(0, 0, -0.015), side), colour));
    if (lens !== undefined) pieces.push(painted(atEye(new THREE.ShapeGeometry(new THREE.Shape(outline(0))).translate(0, 0, 0.004), side), lens));
    const arm = new THREE.CatmullRomCurve3([new THREE.Vector3(side * 0.405, 0.445, 0.945), new THREE.Vector3(side * 0.47, 0.47, 0.84), new THREE.Vector3(side * 0.5, 0.5, 0.7)]);
    pieces.push(painted(new THREE.TubeGeometry(arm, 10, 0.014, 8), colour));
  }
  const bridge = new THREE.CatmullRomCurve3([-0.13, -0.05, 0.05, 0.13].map((x) => new THREE.Vector3(x, 0.44 + (Math.abs(x) < 0.1 ? 0.02 : 0), 1.115)));
  pieces.push(painted(new THREE.TubeGeometry(bridge, 12, 0.016, 8), colour));
  return pieces;
}

/** The light of the sky on a lens, as two slanting bands. */
const shine = (side: number, colour: number) =>
  [[-0.055, 0.04], [0.012, 0.016]].map(([x, w]) => {
    const band = new THREE.Shape([[x, -0.055], [x + w, -0.055], [x + w + 0.055, 0.07], [x + 0.055, 0.07]].map(([a, b]) => new THREE.Vector2(a, b)));
    return painted(atEye(new THREE.ShapeGeometry(band).translate(0, 0, 0.008), side), colour);
  });

export function createSunglasses(): Accessory {
  const [wide, tall] = [0.155, 0.115];
  /** Broad at the top and rounded below. */
  const outline = (grow: number) =>
    Array.from({ length: 40 }, (_, i) => {
      const [c, s] = [Math.cos((i / 40) * Math.PI * 2), Math.sin((i / 40) * Math.PI * 2)];
      const y = Math.sign(s) * Math.abs(s) ** 0.72 * (tall + grow);
      return new THREE.Vector2(Math.sign(c) * Math.abs(c) ** 0.72 * (wide + grow) * (1 + 0.13 * (y / tall)), y);
    });
  return accessory([...frames(outline, 0x17151a, 0x0c0b12), ...[-1, 1].flatMap((side) => shine(side, 0x6f7f9c))]);
}

export function createHeartGlasses(): Accessory {
  const outline = (grow: number) =>
    Array.from({ length: 48 }, (_, i) => {
      const t = (i / 48) * Math.PI * 2;
      const size = 0.0104 * (1 + grow * 6);
      return new THREE.Vector2(16 * Math.sin(t) ** 3 * size, (13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t) + 2) * size);
    });
  return accessory([...frames(outline, 0xf0437c, 0xb01245), ...[-1, 1].flatMap((side) => shine(side, 0xff9dbd))]);
}

/** Nobody will know it is a guinea pig. */
export function createDisguise(): Accessory {
  const outline = (grow: number) => Array.from({ length: 36 }, (_, i) => new THREE.Vector2(Math.cos((i / 36) * Math.PI * 2), Math.sin((i / 36) * Math.PI * 2)).multiplyScalar(0.15 + grow));
  const pieces = frames(outline, 0x17151a);
  const nose = bent(ball(0.1, 0.85, 1.5, 1), (at) => void (at.z += 0.22 * Math.max(0, 0.08 - at.y)));
  pieces.push(painted(nose.translate(0, 0.27, 1.23), 0xf2a68c));
  for (const side of [-1, 1]) {
    pieces.push(painted(ball(0.045).translate(side * 0.075, 0.175, 1.27), 0xf2a68c));
    // A moustache in two bushy halves, and eyebrows to go with it.
    const half = fluffy(bent(ball(0.15, 1.15, 0.42, 0.5), (at) => void (at.y -= 0.9 * at.x * at.x * side * Math.sign(at.x))), 0.016);
    pieces.push(painted(half.rotateY(side * 0.55).rotateZ(-side * 0.16).translate(side * 0.135, 0.095, 1.335), 0x2a1c14));
    pieces.push(painted(fluffy(ball(0.13, 1.1, 0.27, 0.35), 0.014).rotateZ(-side * 0.22).rotateY(side * 0.52).translate(side * 0.265, 0.585, 0.995), 0x2a1c14));
  }
  return accessory(pieces);
}

/** Plastic eyes with loose pupils. */
export function createGooglyEyes(): Accessory {
  const pieces: THREE.BufferGeometry[] = [];
  for (const side of [-1, 1]) {
    const put = (shape: THREE.BufferGeometry) => shape.rotateX(-0.12).rotateY(side * 0.62).translate(side * 0.275, 0.39, 1.0);
    pieces.push(painted(put(new THREE.CylinderGeometry(0.2, 0.2, 0.05, 36).rotateX(Math.PI / 2)), 0xffffff));
    pieces.push(painted(put(new THREE.TorusGeometry(0.2, 0.012, 8, 40).translate(0, 0, 0.022)), 0x2b2b30));
    pieces.push(painted(put(new THREE.CylinderGeometry(0.1, 0.1, 0.012, 28).rotateX(Math.PI / 2).translate(0, -0.03, 0.036)), 0x0d0c10, () => 1));
    pieces.push(painted(put(new THREE.CircleGeometry(0.024, 14).translate(0.035, 0.01, 0.045)), 0xffffff, () => 1));
  }
  return accessory(pieces, new THREE.Vector3(0, 0.39, 1.05));
}

/** How the body measures round its middle and its neck, on the original model. */
export const WAIST = { x: 0.78, y: 0.74, z: -0.42 };
export const NECK = { x: 0.71, y: 0.69, z: 0.42 };

/** A swimming ring with icing and sprinkles, made round the origin and pushed out to fit `WAIST`. */
export function createDonut(): Accessory {
  const thick = 0.21;
  const [rx, ry] = [WAIST.x + thick * 0.72, WAIST.y + thick * 0.72];
  const oval = (at: THREE.Vector3) => {
    const turn = Math.atan2(at.y, at.x);
    at.x += Math.cos(turn) * (rx - 1);
    at.y += Math.sin(turn) * (ry - 1);
  };
  const icing = (at: THREE.Vector3) => {
    const turn = Math.atan2(at.y, at.x);
    return at.z > -0.045 + 0.05 * Math.sin(turn * 7) + 0.025 * Math.sin(turn * 12 + 1);
  };
  const ring = (size: number) => new THREE.TorusGeometry(1, size, 28, 120);
  const pieces = [painted(bent(ring(thick), oval), 0xdf9f55)];
  // The icing is a second, thicker skin that is cut off along a wavy line.
  const coat = bent(ring(thick + 0.018), oval).toNonIndexed();
  const kept: number[] = [];
  const [position, normal] = [coat.getAttribute('position'), coat.getAttribute('normal')];
  const at = new THREE.Vector3();
  const normals: number[] = [];
  for (let v = 0; v < position.count; v += 3) {
    if (![0, 1, 2].some((i) => icing(at.fromBufferAttribute(position, v + i)))) continue;
    for (const i of [0, 1, 2]) {
      kept.push(position.getX(v + i), position.getY(v + i), position.getZ(v + i));
      normals.push(normal.getX(v + i), normal.getY(v + i), normal.getZ(v + i));
    }
  }
  const icingShape = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(kept, 3)).setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  pieces.push(painted(icingShape, 0xf58fb4));
  const sprinkles = [0xffffff, 0xffe04d, 0x59c3e8, 0x7bd66b, 0xe8413c];
  for (let i = 0; i < 110; i++) {
    const [turn, over] = [i * 2.399, 0.25 + 1.75 * ((i * 0.618) % 1)];
    // Where the ring's surface is, `over` round from its outer edge to the front.
    const out = 1 + (thick + 0.02) * Math.cos(over);
    const spot = new THREE.Vector3(Math.cos(turn) * out, Math.sin(turn) * out, (thick + 0.02) * Math.sin(over));
    oval(spot);
    const grain = new THREE.CapsuleGeometry(0.012, 0.045, 2, 6).rotateX(i * 1.9).rotateZ(turn + i * 0.7);
    pieces.push(painted(grain.translate(spot.x, spot.y, spot.z), sprinkles[i % 5]));
  }
  return accessory(pieces);
}

/** A thick knitted scarf, twice round `NECK`, with both ends thrown back over one shoulder. */
export function createScarf(): Accessory {
  const [red, cream] = [0xb8322b, 0xf6ead2];
  /** One turn round the neck: how far forward it lies, how it slants, and how bulky it is. */
  const wrap = (forward: number, slant: number, thick: number) =>
    fluffy(
      bent(new THREE.TorusGeometry(1, thick, 16, 160), (at) => {
        const turn = Math.atan2(at.y, at.x);
        // Ribbed across like knitting, and it sinks into the fur.
        const out = (Math.hypot(at.x, at.y) - 1) * (1 + 0.1 * Math.sin(turn * 70)) + thick * 0.3;
        // Its throat is narrower than its shoulders.
        const snug = 1 - 0.2 * Math.max(0, -Math.sin(turn)) ** 2;
        at.set(Math.cos(turn) * (NECK.x + out) * (0.6 + 0.4 * snug), Math.sin(turn) * (NECK.y + out) * snug, at.z * 1.55 + forward - slant * Math.sin(turn) + 0.02 * Math.sin(turn * 3));
      }),
      0.01,
    );
  const pieces = [painted(wrap(-0.06, 0.1, 0.13), red), painted(wrap(0.12, 0.17, 0.12), 0xc53d34)];
  const knot = new THREE.Vector3(0.8, 0.16, 0.14);
  pieces.push(painted(fluffy(ball(0.15, 0.62, 1, 1.05), 0.012).translate(...knot.toArray()), red));
  const tip = new THREE.Vector3();
  for (const [long, down, out] of [[0.78, 0.5, 0.05], [0.56, 0.95, 0.02]]) {
    // Made hanging straight down, then swung back along its side.
    const place = (shape: THREE.BufferGeometry) => shape.rotateZ(0.06).rotateX(Math.PI / 2 - down).translate(knot.x + out, knot.y, knot.z);
    const loose = (y: number) => Math.min(1, Math.max(0, -y / long)) ** 1.5;
    const end = bent(new THREE.BoxGeometry(0.05, long, 0.25, 2, 40, 10).translate(0, -long / 2, 0), (at) => void (at.x += 0.01 * Math.sin(at.z * 100) + 0.03 * Math.sin((at.y / long) * 5)));
    pieces.push(place(painted(end, ({ y }) => ([0.62, 0.8].some((t) => Math.abs(-y / long - t) < 0.05) ? cream : red), loose)));
    for (let i = 0; i < 9; i++) {
      pieces.push(place(painted(new THREE.CylinderGeometry(0.013, 0.007, 0.1, 5).translate(0, -long - 0.045, (i / 8 - 0.5) * 0.22), cream, () => 1)));
    }
    if (!tip.lengthSq()) tip.fromBufferAttribute(place(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(0, -long, 0)])).getAttribute('position'), 0);
  }
  return accessory(pieces, tip);
}

/** One wing, spread out along +X from where it joins the back. */
export function createWing(): THREE.BufferGeometry {
  const pieces: THREE.BufferGeometry[] = [];
  for (const [row, count, long, wide] of [[0, 7, 0.62, 0.085], [1, 6, 0.42, 0.075], [2, 5, 0.26, 0.065]]) {
    for (let i = 0; i < count; i++) {
      const t = i / (count - 1);
      const feather = ball(1, long * (0.62 + 0.38 * Math.sin(1 + 1.5 * t)) * 0.5, wide, 0.02);
      feather.translate(long * 0.42, 0, 0).rotateZ(0.95 - 1.75 * t);
      pieces.push(painted(feather.translate(0.05 + 0.06 * t, 0.1 - 0.03 * t, 0.018 * row), row ? 0xffffff : 0xe9eef6));
    }
  }
  const bone = new THREE.CatmullRomCurve3([[0, 0, 0.03], [0.12, 0.17, 0.05], [0.3, 0.3, 0.04], [0.42, 0.4, 0.02]].map(([x, y, z]) => new THREE.Vector3(x, y, z)));
  pieces.push(painted(fluffy(new THREE.TubeGeometry(bone, 20, 0.045, 10), 0.012), 0xffffff));
  return mergeGeometries(pieces);
}
