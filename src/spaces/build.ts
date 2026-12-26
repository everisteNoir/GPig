import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { LOG_HEIGHT, type Pen, type Spot } from '../behavior/pen';
import { smoothstep } from '../character/math';

// What the spaces are made with.

export const WOOD = 0xc79a66;
export const BARK = 0x7a5a3e;

/** A repeatable random number from 0 to 1, so that a space is the same on every visit. */
export function seeded(seed: number) {
  return () => (seed = (seed * 16807) % 2147483647) / 2147483647;
}

/** Collects painted pieces into one mesh, so that a whole space is a single draw call. */
export function createBuilder() {
  const random = seeded(7);
  const pieces: THREE.BufferGeometry[] = [];
  const colour = new THREE.Color();

  /** Adds a shape at a place in the space, turned `turn` radians. Low parts are painted darker, where less light gets in. */
  function add(shape: THREE.BufferGeometry, paint: THREE.ColorRepresentation, { x, z }: Spot = { x: 0, z: 0 }, turn = 0, y = 0, darker = 0.32) {
    const piece = shape.index ? shape.toNonIndexed() : shape;
    piece.rotateY(turn).translate(x, y, z);
    const position = piece.getAttribute('position');
    const colours = new Float32Array(position.count * 3);
    colour.set(paint).offsetHSL(0, 0, (random() - 0.5) * 0.05);
    for (let v = 0; v < position.count; v++) {
      const light = 1 - darker + darker * smoothstep(0, 0.7, position.getY(v));
      colours.set([colour.r * light, colour.g * light, colour.b * light], v * 3);
    }
    piece.setAttribute('color', new THREE.BufferAttribute(colours, 3));
    piece.deleteAttribute('uv');
    pieces.push(piece);
  }
  return { add, random, build: () => mergeGeometries(pieces) };
}
export type Builder = ReturnType<typeof createBuilder>;


export const box = (w: number, h: number, d: number, x = 0, y = 0, z = 0) => new THREE.BoxGeometry(w, h, d).translate(x, y, z);

/** The things to jump over. */
export function addLogs({ add }: Builder, { logs }: Pen) {
  for (const log of logs) {
    // Laid out along Z, which `turn` points outwards.
    if (log.kind === 'log' || log.kind === 'snowy' || log.kind === 'drift') {
      // Driftwood has been bleached by the sea.
      const [bark, ...rings] = log.kind === 'drift' ? [0xb7a591, 0xd9cab4, 0xc7b69f, 0xe0d3bf] : [BARK, 0xd9b483, 0xc79a66, 0xdcb98a];
      const radius = LOG_HEIGHT / 2;
      add(new THREE.CylinderGeometry(radius, radius * 1.08, log.half * 2, 14, 1, true).rotateX(Math.PI / 2), bark, log, log.turn, radius);
      for (const end of [-1, 1]) {
        for (const [size, paint] of [[1, rings[0]], [0.62, rings[1]], [0.3, rings[2]]]) {
          const disc = new THREE.CircleGeometry(radius * size, 14).translate(0, 0, log.half + 0.002 / size);
          add(end < 0 ? disc.rotateY(Math.PI) : disc, paint, log, log.turn, radius);
        }
      }
      add(new THREE.CylinderGeometry(0.06, 0.08, 0.22, 7).rotateZ(-0.9).translate(0.22, 0.3, 0.35), bark, log, log.turn);
      if (log.kind === 'snowy') {
        const snow = new THREE.CylinderGeometry(radius * 1.12, radius * 1.18, log.half * 1.94, 12, 1, false, -1.1, 2.2).rotateX(-Math.PI / 2);
        add(snow, 0xf4f7fc, log, log.turn, radius + 0.02, 0);
      }
    } else {
      const [stripe, post, thick] = log.kind === 'noodle' ? [0xf5b63f, 0x4fb3bf, 0.11] : [0xe07a5f, 0xfaf3e6, 0.075];
      const stripes = 8;
      for (let i = 0; i < stripes; i++) {
        const length = (log.half * 2) / stripes;
        const bar = new THREE.CylinderGeometry(thick, thick, length, 10, 1, true).rotateX(Math.PI / 2).translate(0, LOG_HEIGHT - thick, -log.half + length * (i + 0.5));
        add(bar, i % 2 ? 0xfaf3e6 : stripe, log, log.turn);
      }
      for (const end of [-1, 1]) {
        add(box(0.14, 0.78, 0.14, 0, 0.39, end * (log.half + 0.06)), post, log, log.turn);
        add(box(0.5, 0.08, 0.16, 0, 0.04, end * (log.half + 0.06)), stripe, log, log.turn);
      }
    }
  }
}

/** How the platforms of a space look: what holds them up, and the paint of that, of the floor and of the ramps. */
export interface TierStyle {
  legs: 'stump' | 'logs' | 'posts';
  side: number;
  floor: [number, number];
  plank: [number, number];
  /** What lies along the rim: snow, or moss. */
  rim?: number;
}

/** The platforms, and the ramps up to them. */
export function addTiers({ add, random }: Builder, { decks, ramps }: Pen, { legs, side, floor, plank, rim }: TierStyle) {
  for (const deck of decks) {
    const { radius, y } = deck;
    if (legs === 'stump') {
      // Roots spread out at the foot, and the bark is ribbed.
      const trunk = new THREE.CylinderGeometry(radius, radius * 1.02, y, 56, 5, true).translate(0, y / 2, 0);
      const position = trunk.getAttribute('position');
      for (let v = 0; v < position.count; v++) {
        const turn = Math.atan2(position.getX(v), position.getZ(v));
        const low = 1 - position.getY(v) / y;
        const out = 1 - 0.022 * (1 + Math.sin(turn * 28)) * Math.min(1, low * 6) + 0.05 * low * low * (1 + Math.sin(turn * 7));
        position.setXYZ(v, position.getX(v) * out, position.getY(v), position.getZ(v) * out);
      }
      trunk.computeVertexNormals();
      add(trunk, side, deck);
      const rings = 9;
      for (let i = 0; i < rings; i++) {
        const [outer, inner] = [radius * (1 - i / rings), radius * (1 - (i + 1) / rings)];
        add((inner > 0.01 ? new THREE.RingGeometry(inner, outer, 40) : new THREE.CircleGeometry(outer, 40)).rotateX(-Math.PI / 2), i ? floor[i % 2] : side, deck, 0, y, 0);
      }
    } else {
      if (legs === 'logs') {
        const count = Math.round((Math.PI * 2 * radius) / 0.36);
        for (let i = 0; i < count; i++) {
          const turn = (i / count) * Math.PI * 2;
          add(new THREE.CylinderGeometry(0.19, 0.19, y - 0.04, 8, 1, true).translate(0, y / 2, radius - 0.17), side, deck, turn);
        }
      } else {
        // Far enough apart to walk in underneath, where that is high enough.
        for (let i = 0; i < 7; i++) add(new THREE.CylinderGeometry(0.09, 0.11, y, 8, 1, true).translate(0, y / 2, radius - 0.25), side, deck, deck.turn + (i / 7) * Math.PI * 2);
        add(new THREE.CylinderGeometry(radius - 0.06, radius - 0.06, 0.14, 40, 1, true).translate(0, y - 0.12, 0), side, deck);
      }
      // Boards, cut to the circle: each is a slice of it.
      const boards = Math.round((radius * 2) / 0.36);
      for (let i = 0; i < boards; i++) {
        const [from, to] = [i, i + 1].map((n, last) => -radius + (n * radius * 2) / boards - last * 0.025);
        const rim = Array.from({ length: 5 }, (_, k) => from + ((to - from) * k) / 4).map((v) => new THREE.Vector2(Math.sqrt(Math.max(0, radius * radius - v * v)), v));
        const slice = new THREE.Shape([...rim, ...rim.map(({ x, y: v }) => new THREE.Vector2(-x, v)).reverse()]);
        add(new THREE.ExtrudeGeometry(slice, { depth: 0.1, bevelEnabled: false }).rotateX(Math.PI / 2).translate(0, y, 0), floor[Math.floor(random() * 2)], deck, deck.turn + 0.3, 0, 0);
      }
    }
    if (rim !== undefined) add(new THREE.TorusGeometry(radius - 0.06, 0.11, 6, 48).rotateX(Math.PI / 2).scale(1, 0.55, 1), rim, deck, 0, y, 0);
  }
  for (const { low, high, turn, run } of ramps) {
    const rise = high.y! - low.y!;
    const [length, lean] = [Math.hypot(run, rise) + 0.3, -Math.atan2(rise, run)];
    // Built along the way up, with its middle in the middle.
    const put = (shape: THREE.BufferGeometry, paint: number) => add(shape.rotateX(lean).translate(0, (low.y! + high.y!) / 2, 0), paint, { x: (low.x + high.x) / 2, z: (low.z + high.z) / 2 }, turn, 0, 0.15);
    for (const x of [-0.5, 0, 0.5]) put(box(0.48, 0.09, length, x, -0.05, 0), plank[x ? 0 : 1]);
    // Strips across, so that nobody slips.
    const strips = Math.floor(length / 0.42);
    for (let i = 0; i < strips; i++) put(box(1.36, 0.045, 0.07, 0, 0.015, (i + 0.5 - strips / 2) * 0.42), plank[1]);
  }
}
/** Dark patches under all of that. */
export const underTiers = ({ decks, ramps }: Pen): Patch[] => [
  ...decks.map((deck): Patch => [deck, deck.radius * 2.7, deck.radius * 2.7, 0]),
  ...ramps.map(({ low, high, turn, run }): Patch => [{ x: (low.x + high.x) / 2, z: (low.z + high.z) / 2 }, 2.2, run * 1.2, turn]),
];
/** On the near side the platforms vanish, but not from under the feet of somebody who is up there. */
export const TIERS_VANISH = 'away > 7.4 && vAt.y > floorLine';

/** Soft dark patches where things stand on the ground, instead of real shadows for things that never move. */
/** Place, size across and along, and how far it is turned. */
export type Patch = [Spot, number, number, number];

export function createContactShadows(patches: Patch[], pen: Pen, colour: string): THREE.InstancedMesh {
  const canvas = new OffscreenCanvas(64, 64);
  const paint = canvas.getContext('2d')!;
  const fade = paint.createRadialGradient(32, 32, 4, 32, 32, 32);
  fade.addColorStop(0, `rgb(${colour} / 75%)`);
  fade.addColorStop(0.55, `rgb(${colour} / 52%)`);
  fade.addColorStop(1, `rgb(${colour} / 0%)`);
  paint.fillStyle = fade;
  paint.fillRect(0, 0, 64, 64);
  const material = new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(canvas), transparent: true, depthWrite: false });

  const spots = [...pen.logs.map((log): Patch => [log, log.kind === 'hurdle' || log.kind === 'noodle' ? 0.7 : 1.3, 3, log.turn]), ...patches];
  const shadows = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), material, spots.length);
  const one = new THREE.Object3D();
  spots.forEach(([{ x, z }, across, along, turn], i) => {
    // They fall away from the sun a little.
    one.position.set(x - 0.15, 0.012 + i * 0.0005, z - 0.15);
    one.rotation.y = turn;
    one.scale.set(across, 1, along);
    one.updateMatrix();
    shadows.setMatrixAt(i, one.matrix);
  });
  return shadows;
}

/** The ground: rings round the middle, painted point by point. `tile` is how wide the picture on it is. */
export function createGround(radii: number[], texture: THREE.Texture, tile: number, paint: (colour: THREE.Color, x: number, z: number, radius: number, turn: number) => void): THREE.Mesh {
  const around = 72;
  const [positions, uvs, colours, index]: number[][] = [[], [], [], []];
  const colour = new THREE.Color();
  radii.forEach((radius, ring) => {
    for (let i = 0; i <= around; i++) {
      const turn = (i / around) * Math.PI * 2;
      const [x, z] = [Math.sin(turn) * radius, Math.cos(turn) * radius];
      positions.push(x, 0, z);
      uvs.push(x / tile, z / tile);
      paint(colour, x, z, radius, turn);
      colours.push(colour.r, colour.g, colour.b);
      if (ring && i) {
        const [a, b] = [ring * (around + 1) + i, (ring - 1) * (around + 1) + i];
        index.push(a, b, b - 1, a, b - 1, a - 1);
      }
    }
  });
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('normal', new THREE.Float32BufferAttribute(positions.map((_, i) => (i % 3 === 1 ? 1 : 0)), 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colours, 3));
  geometry.setIndex(index);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  const ground = new THREE.Mesh(geometry, new THREE.MeshLambertMaterial({ map: texture, vertexColors: true }));
  ground.receiveShadow = true;
  return ground;
}

/** The platforms as an object of their own, for they do not vanish the way other things do. */
export function createTiers(pen: Pen, style: TierStyle, more?: (builder: Builder) => void) {
  const builder = createBuilder();
  addTiers(builder, pen, style);
  more?.(builder);
  const seeThrough = createSeeThrough(new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }), TIERS_VANISH);
  const mesh = new THREE.Mesh(builder.build(), seeThrough.material);
  mesh.receiveShadow = true;
  return { mesh, look: seeThrough.look };
}

/** Radii for the ground, closest together where the track is, and on beyond the haze. */
export const ringsAround = (track: number) => [
  0, 1, 2, 3, ...[-1.6, -1, -0.6, -0.3, 0, 0.3, 0.6, 1, 1.6].map((off) => track + off), 8.6, 9.6, 10.6, 11.6, 13, 16, 21, 30, 44, 75,
];

/**
 * Makes a material dissolve into fine dots wherever it comes between the viewer and
 * the animal. `outer` says, as a condition in GLSL on `away` from the middle and the
 * place `vAt`, what belongs to the outside: that vanishes all along the near side, as
 * in a doll's house.
 */
export function createSeeThrough<T extends THREE.Material>(material: T, outer: string) {
  const uPigView = { value: new THREE.Vector3() };
  const uFloor = { value: 0 };
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, { uPigView, uFloor });
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vAt;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvAt = position;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform vec3 uPigView;\nuniform float uFloor;\nvarying vec3 vAt;')
      // Whatever comes between the viewer and the animal dissolves into fine dots.
      .replace(
        '#include <clipping_planes_fragment>',
        `#include <clipping_planes_fragment>
        float near = vViewPosition.z / uPigView.z;
        float beside = length(vViewPosition.xy / near - uPigView.xy);
        float hidden = (1.0 - smoothstep(1.3, 2.3, beside)) * smoothstep(0.75, 1.15, uPigView.z - vViewPosition.z);
        float away = length(vAt.xz);
        // Whatever is lower than its feet cannot be in the way, nor can the rim of a platform it is on.
        float floorLine = uFloor + 0.05 + 0.5 * smoothstep(0.0, 0.3, uFloor);
        if (vAt.y < floorLine) hidden = 0.0;
        if (${outer}) hidden = max(hidden, smoothstep(1.2, 3.0, uPigView.z - vViewPosition.z));
        if (hidden > fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))))) discard;`,
      );
  };
  return {
    material,
    /** Call every frame, once the camera has moved. */
    look(pig: Spot, camera: THREE.Camera) {
      uFloor.value = pig.y ?? 0;
      uPigView.value.set(pig.x, uFloor.value + 0.7, pig.z).applyMatrix4(camera.matrixWorldInverse).negate();
    },
  };
}

/** A soft round glow, to be laid over the picture. */
export function createGlow(colour: THREE.ColorRepresentation, strength: number) {
  const canvas = new OffscreenCanvas(64, 64);
  const paint = canvas.getContext('2d')!;
  const fade = paint.createRadialGradient(32, 32, 0, 32, 32, 32);
  for (const [at, light] of [[0, 1], [0.25, 0.55], [0.6, 0.14], [1, 0]]) fade.addColorStop(at, `rgb(255 255 255 / ${light * 100}%)`);
  paint.fillStyle = fade;
  paint.fillRect(0, 0, 64, 64);
  return { map: new THREE.CanvasTexture(canvas), color: colour, opacity: strength, transparent: true, depthWrite: false, fog: false, blending: THREE.AdditiveBlending };
}
