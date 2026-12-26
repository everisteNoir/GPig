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
  /** What it dangles from, if it always hangs straight down whichever way the animal is turned. */
  knot?: THREE.Vector3;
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

/** The edge of a lens on the `side` of -1 or 1, made bigger by `grow`. */
type Outline = (grow: number, side: number) => THREE.Vector2[];

/** Two rims with their arms and bridge, 1 thick or thinner; the lenses are optional. */
function frames(outline: Outline, colour: number, lens?: number, thick = 1): THREE.BufferGeometry[] {
  const pieces: THREE.BufferGeometry[] = [];
  for (const side of [-1, 1]) {
    const rim = new THREE.Shape(outline(0.024 * thick, side));
    rim.holes.push(new THREE.Path(outline(-0.004, side)));
    const [depth, bevel] = [0.03 * thick, 0.006 * thick];
    pieces.push(painted(atEye(new THREE.ExtrudeGeometry(rim, { depth, bevelSize: bevel, bevelThickness: bevel, bevelSegments: 2 }).translate(0, 0, -depth / 2), side), colour));
    if (lens !== undefined) pieces.push(painted(atEye(new THREE.ShapeGeometry(new THREE.Shape(outline(0, side))).translate(0, 0, 0.004), side), lens));
    const arm = new THREE.CatmullRomCurve3([new THREE.Vector3(side * 0.405, 0.445, 0.945), new THREE.Vector3(side * 0.47, 0.47, 0.84), new THREE.Vector3(side * 0.5, 0.5, 0.7)]);
    pieces.push(painted(new THREE.TubeGeometry(arm, 10, 0.014 * thick, 8), colour));
  }
  const bridge = new THREE.CatmullRomCurve3([-0.13, -0.05, 0.05, 0.13].map((x) => new THREE.Vector3(x, 0.44 + (Math.abs(x) < 0.1 ? 0.02 : 0), 1.115)));
  pieces.push(painted(new THREE.TubeGeometry(bridge, 12, 0.016 * thick, 8), colour));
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

/** Clear lenses: a breath of `tint`, and the light of the sky on them. Their colours have an opacity as well. */
function clear(outline: Outline, tint: number, opacity: number): THREE.BufferGeometry {
  const pieces = [-1, 1].flatMap((side) => {
    const panes = [painted(atEye(new THREE.ShapeGeometry(new THREE.Shape(outline(0, side))).translate(0, 0, 0.004), side), tint), ...shine(side, 0xffffff)];
    return panes.map((pane, i) => {
      const { array, count } = pane.getAttribute('color');
      const rgba = Array.from({ length: count }, (_, v) => [array[v * 3], array[v * 3 + 1], array[v * 3 + 2], i ? 0.42 : opacity]);
      return pane.setAttribute('color', new THREE.Float32BufferAttribute(rgba.flat(), 4));
    });
  });
  return mergeGeometries(pieces);
}

/** A rounded box, or an ellipse when `power` is 1. */
const rounded = (wide: number, tall: number, power: number): THREE.Vector2[] =>
  Array.from({ length: 48 }, (_, i) => {
    const [c, s] = [Math.cos((i / 48) * Math.PI * 2), Math.sin((i / 48) * Math.PI * 2)];
    return new THREE.Vector2(Math.sign(c) * Math.abs(c) ** power * wide, Math.sign(s) * Math.abs(s) ** power * tall);
  });

/** Glasses that the eyes can be seen through: the frame, and the lenses that go in it. */
export interface Spectacles {
  frame: Accessory;
  lenses: THREE.BufferGeometry;
}

/** Has read every book there is. */
export function createScholarGlasses(): Spectacles {
  // The upper rim is twice as thick as the lower one.
  const outline: Outline = (grow) => rounded(0.168 + grow, 0.125 + grow, 0.42).map(({ x, y }) => new THREE.Vector2(x * (1 + 0.35 * y), y > 0 && grow > 0 ? y * (1 + grow * 6) : y));
  return { frame: accessory(frames(outline, 0x141317, undefined, 1.1)), lenses: clear(outline, 0xdcecff, 0.12) };
}

export function createRoundGlasses(): Spectacles {
  const outline: Outline = (grow) => rounded(0.158 + grow, 0.158 + grow, 1);
  return { frame: accessory(frames(outline, 0xe0ac3c, undefined, 0.5)), lenses: clear(outline, 0xfff1d0, 0.1) };
}

export function createCatEyeGlasses(): Spectacles {
  /** The upper outer corner sweeps up and out. */
  const outline: Outline = (grow, side) =>
    rounded(0.152 + grow, 0.108 + grow, 0.8).map(({ x, y }) => {
      const flick = Math.max(0, x / 0.152) ** 2 * Math.max(0, y / 0.108 + 0.35);
      return new THREE.Vector2(side * (x + 0.055 * flick), y + 0.085 * flick);
    });
  const pieces = frames(outline, 0x8c1238);
  // Stones along the wing.
  for (const side of [-1, 1]) {
    for (const [x, y, size] of [[0.2, 0.188, 0.02], [0.163, 0.158, 0.016], [0.125, 0.139, 0.013], [0.09, 0.128, 0.011]]) {
      pieces.push(painted(atEye(new THREE.OctahedronGeometry(size).translate(side * x, y, 0.026), side), 0xf4fbff));
    }
  }
  return { frame: accessory(pieces), lenses: clear(outline, 0xffc7d8, 0.16) };
}

/** Deal with it. */
export function createPixelShades(): Accessory {
  const size = 0.05;
  const rows = ['########', '#oo#####', '.#oo###.', '..####..'];
  const pieces: THREE.BufferGeometry[] = [];
  const pixel = (x: number, y: number) => new THREE.BoxGeometry(size, size, 0.05).translate(x * size, y * size, 0);
  for (const side of [-1, 1]) {
    rows.forEach((row, down) => [...row].forEach((mark, i) => {
      if (mark !== '.') pieces.push(painted(atEye(pixel(i - 3.5, 1.2 - down), side), mark === 'o' ? 0xf4f6fa : 0x0b0b0d));
    }));
    pieces.push(painted(new THREE.BoxGeometry(0.045, size, 0.34).rotateY(side * 0.22).translate(side * 0.475, 0.46, 0.76), 0x0b0b0d));
  }
  pieces.push(painted(new THREE.BoxGeometry(0.2, size, 0.05).translate(0, 0.385 + 1.2 * size, 1.135), 0x0b0b0d));
  return accessory(pieces);
}

/** One wide mirror across both eyes, in a padded frame. */
export function createSkiGoggles(): Accessory {
  /** Goes round the face: `x` across, from -1 to 1, and `y` up; there is room for the nose. */
  const at = (x: number, y: number, out: number) => {
    const across = 0.5 * x;
    const tall = 0.205 * (1 - 0.3 * x ** 6);
    const notch = y < 0 ? 0.1 * Math.exp(-((across / 0.1) ** 2)) * -y : 0;
    const turn = 1.15 * x;
    return new THREE.Vector3(across + Math.sin(turn) * out, 0.4 + y * tall + notch, 1.17 - 1.25 * across ** 2 + Math.cos(turn) * out);
  };
  const edge = rounded(1, 1, 0.45);
  const rim = new THREE.CatmullRomCurve3(edge.filter((_, i) => i % 2 === 0).map(({ x, y }) => at(x, y, 0.02)), true);
  const pane: THREE.Vector3[] = [];
  const RINGS = 14;
  const spot = (ring: number, i: number) => {
    const t = ring / RINGS;
    const { x, y } = edge[i % edge.length];
    return at(x * t, y * t, 0.035 + 0.04 * (1 - t * t));
  };
  for (let ring = 0; ring < RINGS; ring++) {
    for (let i = 0; i < edge.length; i++) pane.push(spot(ring, i), spot(ring + 1, i), spot(ring + 1, i + 1), spot(ring, i), spot(ring + 1, i + 1), spot(ring, i + 1));
  }
  const mirror = new THREE.BufferGeometry().setFromPoints(pane);
  mirror.computeVertexNormals();
  const colour = new THREE.Color();
  const pieces = [
    painted(new THREE.TubeGeometry(rim, 120, 0.034, 10, true), 0xf5f6f8),
    // Sunset colours, with the sky as a pale band across.
    painted(mirror, ({ x, y }) => {
      const band = (y - 0.4) / 0.2 + 0.5 * x;
      colour.set(0x2b3fd6).lerp(new THREE.Color(band > 0 ? 0xff8a1f : 0x12b5d8), Math.min(1, Math.abs(band)));
      return colour.lerp(new THREE.Color(0xfff0d8), 0.8 * Math.exp(-(((band - 0.45) / 0.13) ** 2)));
    }),
  ];
  for (const side of [-1, 1]) {
    const strap = new THREE.CatmullRomCurve3([[0.5, 0.42, 0.87], [0.56, 0.44, 0.74], [0.6, 0.46, 0.58]].map(([x, y, z]) => new THREE.Vector3(side * x, y, z)));
    pieces.push(painted(bent(new THREE.TubeGeometry(strap, 16, 0.02, 8), (p) => void (p.y = 0.44 + (p.y - 0.44) * 3.2)), 0xe0364c));
  }
  return accessory(pieces);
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

/**
 * Half of the ring where a necklace lies, from the back of the neck round the right side to under
 * the chin: measured on the original model, on a plane that slants forward.
 */
const COLLAR = [
  [0, 0.683, -0.048], [0.24, 0.633, -0.013], [0.424, 0.501, 0.079], [0.557, 0.356, 0.18], [0.662, 0.213, 0.281], [0.707, 0.055, 0.391], [0.702, -0.1, 0.5],
  [0.65, -0.243, 0.6], [0.566, -0.368, 0.687], [0.44, -0.46, 0.752], [0.283, -0.502, 0.781], [0.138, -0.523, 0.796], [0, -0.529, 0.8],
];
/** All the way round it, `out` off the skin so that it lies on top of the fur. */
function collar(out: number): THREE.CatmullRomCurve3 {
  const half = COLLAR.map(([x, y, z]) => {
    const away = new THREE.Vector3(x, y + 0.1, z - 0.5);
    return new THREE.Vector3(x, y, z).addScaledVector(away.normalize(), out);
  });
  return new THREE.CatmullRomCurve3([...half, ...half.slice(1, -1).reverse().map(({ x, y, z }) => new THREE.Vector3(-x, y, z))], true);
}

export function createGoldChain(): Accessory {
  const [gold, dark] = [0xf0b41e, 0xc98a12];
  const curve = collar(0.075);
  const links = 46;
  const pieces: THREE.BufferGeometry[] = [];
  const [along, up, place] = [new THREE.Vector3(), new THREE.Vector3(1, 0, 0), new THREE.Quaternion()];
  for (let i = 0; i < links; i++) {
    const at = curve.getPointAt(i / links);
    place.setFromUnitVectors(up, curve.getTangentAt(i / links, along));
    // Every other link stands on edge.
    const link = new THREE.TorusGeometry(0.043, 0.017, 6, 12).scale(1.45, 1, 1).rotateX((i % 2) * (Math.PI / 2) + 0.5);
    pieces.push(painted(link.applyQuaternion(place).translate(at.x, at.y, at.z), i % 2 ? gold : 0xf7c63c));
  }
  // A heavy medal with a carrot on it.
  const middle = new THREE.Vector3(0, -0.69, 1.0);
  const knot = new THREE.Vector3(0, middle.y + 0.16, middle.z - 0.05);
  const medal = (shape: THREE.BufferGeometry, paint: Paint) => painted(shape.rotateX(-0.35).translate(middle.x, middle.y, middle.z), paint, (y) => (knot.y - y) / (knot.y - middle.y));
  pieces.push(
    medal(new THREE.CylinderGeometry(0.135, 0.135, 0.03, 36).rotateX(Math.PI / 2), gold),
    medal(new THREE.TorusGeometry(0.135, 0.018, 8, 36), dark),
    medal(new THREE.ConeGeometry(0.038, 0.15, 14).rotateZ(Math.PI).scale(1, 1, 0.5).translate(0, -0.02, 0.018), 0xf07a1a),
    medal(ball(0.03, 1.1, 0.8, 0.5).translate(0, 0.07, 0.018), 0x5fae3a),
    medal(new THREE.TorusGeometry(0.03, 0.011, 8, 16).translate(0, 0.16, 0), dark),
  );
  return { ...accessory(pieces, middle), knot };
}

export function createPearls(): Accessory {
  const curve = collar(0.07);
  const count = 42;
  return accessory(Array.from({ length: count }, (_, i) => {
    const at = curve.getPointAt(i / count);
    // The largest ones are in front.
    const size = 0.042 + 0.016 * Math.max(0, (0.1 - at.y) / 0.6);
    return painted(new THREE.SphereGeometry(size, 14, 10).translate(at.x, at.y, at.z), 0xf8f1e7);
  }));
}

/** The ribbon that holds a tie, and where its knot sits under the chin. */
const band = (colour: number) => painted(new THREE.TubeGeometry(collar(0.065), 90, 0.024, 8, true), colour);
const KNOT = new THREE.Vector3(0, -0.47, 1.0);

export function createBowTie(): Accessory {
  const [red, dots] = [0xc62033, 0xfdf3e4];
  const spotted = ({ x, y }: THREE.Vector3) => (Math.hypot((((x * 14) % 1) + 1) % 1 - 0.5, ((((y * 14 + Math.floor(x * 14) * 0.5) % 1) + 1) % 1) - 0.5) < 0.24 ? dots : red);
  const pieces = [band(red)];
  for (const side of [-1, 1]) {
    // Pinched at the knot and full at the end, with a crease or two.
    const wing = bent(new THREE.SphereGeometry(1, 72, 48), (at) => {
      const t = (at.x + 1) / 2;
      const full = 0.3 + 0.7 * Math.sin(Math.min(1, t * 1.15) * Math.PI * 0.55);
      at.set(side * (0.02 + 0.25 * t), at.y * 0.15 * full * (1 + 0.1 * t), at.z * 0.055 * full + 0.014 * Math.sin(at.y * 9) * (1 - t));
    });
    pieces.push(painted(wing, spotted));
  }
  pieces.push(painted(ball(0.05, 0.9, 1.15, 0.9), 0xa31829));
  for (const piece of pieces.slice(1)) piece.rotateX(-0.25).translate(KNOT.x, KNOT.y, KNOT.z);
  return accessory(pieces);
}

/** Works in an office. It hangs down as far as the floor, and lies on that. */
export function createOfficeTie(): Accessory {
  const [navy, stripe] = [0x1d2f5e, 0xd9a93b];
  const long = 0.66;
  const blade = bent(new THREE.BoxGeometry(1, long, 0.022, 16, 90, 1).translate(0, -long / 2, 0), (at) => {
    const t = -at.y / long;
    const half = t > 0.86 ? 0.105 * (1 - (t - 0.86) / 0.14) : 0.045 + 0.06 * (t / 0.86);
    at.x *= 2 * half;
    at.z += 0.02 * Math.cos((at.x / 0.1) * 1.3);
  });
  const sway = (y: number) => Math.min(1, Math.max(0, -y / long));
  const pieces = [
    painted(blade, ({ x, y }) => ((((y + x * 0.8) * 7) % 1) + 1) % 1 < 0.22 ? stripe : navy, sway),
    painted(new THREE.CylinderGeometry(0.062, 0.04, 0.095, 4, 1).rotateY(Math.PI / 4).scale(1.15, 1, 0.75), 0x24396f),
  ];
  for (const piece of pieces) piece.translate(KNOT.x, KNOT.y, KNOT.z);
  return { ...accessory([band(0xf4f4f2), ...pieces], new THREE.Vector3(KNOT.x, KNOT.y - long, KNOT.z)), knot: KNOT.clone() };
}

// What it holds in its mouth is made round the middle of its lips.

export function createRose(): Accessory {
  const stem = new THREE.CatmullRomCurve3([[-0.3, -0.05, -0.06], [-0.08, 0, 0.02], [0.08, 0.005, 0.02], [0.3, 0.04, -0.03]].map(([x, y, z]) => new THREE.Vector3(x, y, z)));
  const pieces = [painted(new THREE.TubeGeometry(stem, 24, 0.013, 7), 0x3f7a35)];
  for (const [x, y, turn] of [[-0.2, -0.02, 0.6], [0.2, 0.03, -0.7]]) pieces.push(painted(ball(0.075, 1, 0.12, 0.5).rotateZ(turn).translate(x, y, 0.01), 0x4b9040));
  const flower: THREE.BufferGeometry[] = [];
  const PETALS = 13;
  for (let i = 0; i < PETALS; i++) {
    // From a tight bud in the middle to open cups round it, each one inside the next and curling over at its edge.
    const t = i / (PETALS - 1);
    const size = 0.022 + 0.09 * t;
    const petal = bent(new THREE.SphereGeometry(size, 20, 12, 0, 2.3, 0.7 + 0.4 * t, 1.6), (at) => {
      const up = Math.max(0, at.y / size - 0.2);
      // Its edge comes to a soft point in the middle, and one side of it tucks in under the petal before.
      const round = Math.atan2(at.z, -at.x) / 2.3;
      const wide = (1 + 1.1 * up * up) * (0.88 + 0.2 * round);
      at.set(at.x * wide, at.y + 0.3 * size * up * Math.sin(Math.min(1, Math.max(0, round)) * Math.PI), at.z * wide);
    });
    petal.translate(0, 0.05 * (1 - t), 0).rotateY(i * 2.4);
    const [inner, outer] = [new THREE.Color(0xa01028), new THREE.Color(0xf04258)];
    flower.push(painted(petal, (at) => new THREE.Color().copy(inner).lerp(outer, Math.min(1, 0.55 * t + 0.6 * Math.max(0, (at.y - 0.05 * (1 - t)) / size)))));
  }
  flower.push(painted(ball(0.05, 1, 0.8, 1).translate(0, -0.075, 0), 0x3f7a35));
  // It looks up and out to the front.
  for (const petal of flower) pieces.push(petal.rotateX(0.95).rotateZ(-0.35).translate(0.36, 0.09, 0.03));
  return accessory(pieces);
}

export function createLollipop(): Accessory {
  const [end, candy] = [new THREE.Vector3(0.27, -0.01, 0.17), 0.155];
  const stick = new THREE.LineCurve3(new THREE.Vector3(0, 0, -0.03), end);
  const sweet = new THREE.CylinderGeometry(candy, candy, 0.05, 48, 1).rotateX(Math.PI / 2);
  const round = new THREE.TorusGeometry(candy, 0.025, 12, 64);
  const [pink, cream] = [0xf2447f, 0xfff4e6];
  /** Winds out from the middle in six stripes. */
  const swirl = ({ x, y }: THREE.Vector3) => (Math.sin(Math.atan2(y, x) * 3 - Math.hypot(x, y) * 34) > 0 ? pink : cream);
  // Cut up finely, so that the stripes have clean edges.
  const face = (side: number) => new THREE.RingGeometry(0.0001, candy, 120, 22).rotateY(side > 0 ? 0 : Math.PI).translate(0, 0, side * 0.026);
  const pieces = [painted(sweet, cream), painted(round, swirl), painted(face(1), swirl), painted(face(-1), swirl)].map((piece) => piece.rotateY(0.25).translate(end.x + 0.05, end.y, end.z + 0.02));
  return accessory([painted(new THREE.TubeGeometry(stick, 1, 0.014, 8), 0xffffff), ...pieces]);
}

/** Chews on an ear of wheat, without a care in the world. */
export function createStraw(): Accessory {
  const line = new THREE.CatmullRomCurve3([[0, 0, -0.03], [0.12, 0.04, 0.12], [0.27, 0.07, 0.25], [0.42, 0.03, 0.34]].map(([x, y, z]) => new THREE.Vector3(x, y, z)));
  const tip = line.getPoint(1);
  // The further out, the more it swings; painted by X here, as it does not hang.
  const swinging = (shape: THREE.BufferGeometry, paint: Paint) => {
    const piece = painted(shape, paint);
    const [position, sway] = [piece.getAttribute('position'), piece.getAttribute('sway')];
    for (let v = 0; v < position.count; v++) sway.setX(v, Math.max(0, position.getX(v) / tip.x) ** 1.6);
    return piece;
  };
  const pieces = [swinging(new THREE.TubeGeometry(line, 24, 0.011, 7), 0xd9b75a)];
  const [along, up, turn] = [new THREE.Vector3(), new THREE.Vector3(0, 1, 0), new THREE.Quaternion()];
  for (let i = 0; i < 13; i++) {
    const t = 0.64 + 0.36 * (i / 12);
    const at = line.getPoint(t);
    turn.setFromUnitVectors(up, line.getTangent(t, along));
    const grain = ball(0.027, 0.6, 1.5, 0.6).rotateZ(i === 12 ? 0 : 0.55).translate(i === 12 ? 0 : -0.024, 0.02, 0).rotateY(i * 2.1);
    const beard = new THREE.CylinderGeometry(0.0015, 0.003, 0.13, 4).translate(0, 0.09, 0).rotateZ(0.32).translate(-0.024, 0.02, 0).rotateY(i * 2.1);
    for (const shape of [grain, beard]) pieces.push(swinging(shape.applyQuaternion(turn).translate(at.x, at.y, at.z), 0xe6c464));
  }
  return accessory(pieces, tip);
}

export function createCrown(): Accessory {
  const [gold, points] = [0xf3b61f, 7];
  const edge = (turn: number) => Math.abs((((turn / (Math.PI * 2)) * points) % 1 + 1) % 1 - 0.5) * 2;
  const wall = bent(new THREE.CylinderGeometry(0.265, 0.235, 0.12, points * 14, 6, true).translate(0, 0.06, 0), (at) => {
    const t = at.y / 0.12;
    at.y += t * t * 0.13 * edge(Math.atan2(at.x, at.z));
    const flare = 1 + 0.12 * Math.max(0, at.y - 0.1);
    at.x *= flare;
    at.z *= flare;
  });
  const pieces = [painted(wall, gold), painted(ball(0.225, 1, 0.75, 1).translate(0, 0.03, 0), 0xa3152e)];
  for (const [y, size] of [[0.005, 0.24], [0.07, 0.247]]) pieces.push(painted(new THREE.TorusGeometry(size, 0.016, 8, 60).rotateX(Math.PI / 2).translate(0, y, 0), 0xd99512));
  const gems = [0xd8203c, 0x2a62d8, 0x2aa35a];
  for (let i = 0; i < points; i++) {
    const turn = (i / points) * Math.PI * 2;
    const out = (y: number, far: number, shape: THREE.BufferGeometry) => shape.translate(Math.sin(turn) * far, y, Math.cos(turn) * far);
    pieces.push(painted(out(0.262, 0.274, ball(0.026)), 0xfdf5e2), painted(out(0.038, 0.25, ball(0.026)), gems[i % 3]));
  }
  return accessory(pieces);
}

/** Passed with honours. The tassel hangs off the edge of the board and swings. */
export function createGraduationCap(): Accessory {
  const [black, gold] = [0x1b1b22, 0xf0b429];
  const cord = new THREE.CatmullRomCurve3([[0, 0.222, 0], [0.15, 0.222, 0.1], [0.32, 0.22, 0.21], [0.35, 0.2, 0.232], [0.352, 0.1, 0.234]].map(([x, y, z]) => new THREE.Vector3(x, y, z)));
  const tip = new THREE.Vector3(0.352, -0.06, 0.234);
  const swing = (y: number) => Math.min(1, Math.max(0, (0.2 - y) / 0.26));
  const pieces = [
    painted(new THREE.CylinderGeometry(0.265, 0.3, 0.2, 36, 1).translate(0, 0.08, 0), black),
    painted(new THREE.BoxGeometry(0.68, 0.022, 0.68).translate(0, 0.2, 0), 0x24242d),
    painted(ball(0.028, 1, 0.6, 1).translate(0, 0.218, 0), gold),
    painted(new THREE.TubeGeometry(cord, 40, 0.009, 6), gold, swing),
    painted(new THREE.CylinderGeometry(0.02, 0.02, 0.035, 10).translate(0.352, 0.09, 0.234), 0xc98f17, swing),
  ];
  for (let i = 0; i < 14; i++) {
    const turn = i * 2.4;
    pieces.push(painted(new THREE.CylinderGeometry(0.0055, 0.007, 0.14, 5).translate(0.352 + Math.sin(turn) * 0.015, 0.01, 0.234 + Math.cos(turn) * 0.015), gold, swing));
  }
  return accessory(pieces, tip);
}

export function createBeret(): Accessory {
  const felt = bent(new THREE.SphereGeometry(1, 48, 28), (at) => {
    // Full on top, flat below, and it flops over to one side.
    const out = Math.hypot(at.x, at.z);
    at.set(at.x * 0.37 + 0.055, at.y * (at.y > 0 ? 0.15 : 0.06) + 0.085 - 0.1 * out * Math.max(0, at.x), at.z * 0.35);
  });
  return accessory([
    painted(fluffy(felt, 0.004), 0x9f2036),
    painted(new THREE.CylinderGeometry(0.25, 0.262, 0.07, 40).translate(0, 0.015, 0), 0x7a1628),
    painted(new THREE.CylinderGeometry(0.01, 0.014, 0.06, 7).rotateZ(-0.3).translate(0.062, 0.255, 0), 0x9f2036),
  ]);
}

/** The palm leaf hat of Vietnam: a wide cone on sixteen rings of bamboo. */
export function createLeafHat(): Accessory {
  const [wide, tall] = [0.56, 0.4];
  const cone = new THREE.ConeGeometry(wide, tall, 72, 48, true).translate(0, tall / 2, 0);
  const pieces = [
    painted(cone, (at) => {
      const ring = (((at.y / tall) * 16) % 1 + 1) % 1;
      const leaf = 0.03 * Math.sin(Math.atan2(at.x, at.z) * 36);
      return new THREE.Color(0xf0e2b6).multiplyScalar((ring < 0.34 ? 0.84 : 1) + leaf);
    }),
    painted(new THREE.TorusGeometry(wide, 0.011, 8, 80).rotateX(Math.PI / 2), 0xc9a765),
    painted(ball(0.018, 1, 1.4, 1).translate(0, tall, 0), 0xd9c186),
  ];
  return accessory(pieces);
}

export function createHeadphones(): Accessory {
  const [shell, pad] = [0xf4f1ea, 0x2a2a31];
  const wide = 0.62;
  const over = new THREE.CatmullRomCurve3(Array.from({ length: 13 }, (_, i) => {
    const turn = (i / 12) * Math.PI;
    return new THREE.Vector3(Math.cos(turn) * wide, 0.34 + Math.sin(turn) * 0.45, 0);
  }));
  // A flat band, softer on the inside.
  const flat = (radius: number, deep: number) => new THREE.TubeGeometry(over, 48, radius, 10).scale(1, 1, deep);
  const pieces = [painted(flat(0.026, 2), shell), painted(flat(0.02, 2.4).scale(0.965, 0.98, 1), pad)];
  for (const side of [-1, 1]) {
    const cup = (shape: THREE.BufferGeometry, out: number, paint: Paint) => painted(shape.rotateZ(Math.PI / 2).translate(side * (wide + out), 0.33, 0), paint);
    pieces.push(
      cup(new THREE.CylinderGeometry(0.19, 0.205, 0.08, 36), 0.05, shell),
      cup(new THREE.CylinderGeometry(0.125, 0.125, 0.02, 30), 0.095, 0xf08a9b),
      painted(new THREE.TorusGeometry(0.16, 0.055, 12, 36).rotateY(Math.PI / 2).translate(side * (wide - 0.01), 0.33, 0), pad),
    );
  }
  return accessory(pieces);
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
