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
    if (log.kind === 'log' || log.kind === 'snowy') {
      const radius = LOG_HEIGHT / 2;
      add(new THREE.CylinderGeometry(radius, radius * 1.08, log.half * 2, 14, 1, true).rotateX(Math.PI / 2), BARK, log, log.turn, radius);
      for (const end of [-1, 1]) {
        for (const [size, paint] of [[1, 0xd9b483], [0.62, 0xc79a66], [0.3, 0xdcb98a]] as const) {
          const disc = new THREE.CircleGeometry(radius * size, 14).translate(0, 0, log.half + 0.002 / size);
          add(end < 0 ? disc.rotateY(Math.PI) : disc, paint, log, log.turn, radius);
        }
      }
      add(new THREE.CylinderGeometry(0.06, 0.08, 0.22, 7).rotateZ(-0.9).translate(0.22, 0.3, 0.35), BARK, log, log.turn);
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

  const spots = [...pen.logs.map((log): Patch => [log, log.kind === 'log' || log.kind === 'snowy' ? 1.3 : 0.7, 3, log.turn]), ...patches];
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
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uPigView = uPigView;
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vAt;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvAt = position;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform vec3 uPigView;\nvarying vec3 vAt;')
      // Whatever comes between the viewer and the animal dissolves into fine dots.
      .replace(
        '#include <clipping_planes_fragment>',
        `#include <clipping_planes_fragment>
        float near = vViewPosition.z / uPigView.z;
        float beside = length(vViewPosition.xy / near - uPigView.xy);
        float hidden = (1.0 - smoothstep(1.3, 2.3, beside)) * smoothstep(0.75, 1.15, uPigView.z - vViewPosition.z);
        float away = length(vAt.xz);
        if (${outer}) hidden = max(hidden, smoothstep(1.2, 3.0, uPigView.z - vViewPosition.z));
        if (hidden > fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))))) discard;`,
      );
  };
  return {
    material,
    /** Call every frame, once the camera has moved. */
    look: (pig: Spot, camera: THREE.Camera) => void uPigView.value.set(pig.x, 0.7, pig.z).applyMatrix4(camera.matrixWorldInverse).negate(),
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
