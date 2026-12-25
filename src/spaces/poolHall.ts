import * as THREE from 'three';
import { createPen, polar, type Spot } from '../behavior/pen';
import { createRubberDuck } from '../character/accessories';
import { addLogs, box, createBuilder, createContactShadows, createGlow, createGround, createSeeThrough, ringsAround, seeded, type Builder, type Patch } from './build';
import type { Space } from './space';

/** The pool is round and in the middle, and it runs its laps round that. */
const WATER = 2.4;
const RIM = 2.85;
/** Pillars stand this far apart in both directions, on and on. */
const STEP = 9;
const CEILING = 7.5;
const PILLAR = 1.5;
/** How wide the picture of the tiles is: four tiles. */
const TILES = 2;

const CHAIR = { at: 212, away: 9.2 };
const SIGN = { at: 132, away: 8.7 };
const BALL = { at: 318, away: 8.9 };

const pen = createPen({
  roam: 10,
  track: 6.2,
  gaps: [105, 225, 345],
  logs: [{ at: 45, kind: 'noodle' }, { at: 165, kind: 'noodle' }, { at: 285, kind: 'noodle' }],
  solids: [
    { at: 180, away: 0, radius: RIM - 0.1 },
    ...[0, 90, 180, 270].map((at) => ({ at, away: STEP, radius: 1.05 })),
    { ...CHAIR, radius: 1.1 },
    { ...SIGN, radius: 0.5 },
    { ...BALL, radius: 0.55 },
  ],
});

/** A deck chair for one, a ball, and a warning that nobody is there to read. */
function addThings({ add }: Builder) {
  const chair = polar(CHAIR.at, CHAIR.away);
  const seat = (shape: THREE.BufferGeometry, paint: number) => add(shape, paint, chair, chair.turn + Math.PI + 0.3);
  for (let i = 0; i < 9; i++) seat(box(0.98, 0.05, 0.17, 0, 0.46, 0.95 - i * 0.2), i % 2 ? 0xf7f4ea : 0x5fb0b5);
  for (let i = 0; i < 5; i++) seat(box(0.98, 0.05, 0.17, 0, 0, -0.1 - i * 0.2).rotateX(0.75).translate(0, 0.46, -0.72), i % 2 ? 0x5fb0b5 : 0xf7f4ea);
  for (const side of [-1, 1]) {
    seat(box(0.07, 0.07, 1.95, side * 0.5, 0.43, 0.13), 0xf7f4ea);
    for (const z of [-0.7, 0.95]) seat(box(0.07, 0.43, 0.07, side * 0.5, 0.21, z), 0xf7f4ea);
  }

  const sign = polar(SIGN.at, SIGN.away);
  for (const side of [-1, 1]) {
    const panel = new THREE.Shape([[-0.36, 0], [0.36, 0], [0.24, 1.25], [-0.24, 1.25]].map(([x, y]) => new THREE.Vector2(x, y)));
    const lean = (shape: THREE.BufferGeometry) => shape.rotateX(-side * 0.2).translate(0, 0, side * 0.25);
    add(lean(new THREE.ExtrudeGeometry(panel, { depth: 0.04, bevelEnabled: false })), 0xf6cf2f, sign, sign.turn, 0, 0.1);
    // Somebody slipping, in three strokes.
    for (const [w, h, x, y, turn] of [[0.07, 0.42, 0, 0.62, 0.6], [0.07, 0.3, -0.1, 0.4, -0.7], [0.06, 0.28, 0.12, 0.68, -0.9]]) {
      add(lean(new THREE.BoxGeometry(w, h, 0.02).rotateZ(turn).translate(x, y, side > 0 ? 0.05 : -0.01)), 0x22242a, sign, sign.turn, 0, 0);
    }
    add(lean(new THREE.SphereGeometry(0.06, 8, 6).scale(1, 1, 0.4).translate(-0.16, 0.86, side > 0 ? 0.045 : -0.005)), 0x22242a, sign, sign.turn, 0, 0);
  }

  const ball = polar(BALL.at, BALL.away);
  const colours = [0xe8564a, 0xfaf6ec, 0x3f8fd0, 0xfaf6ec, 0xf5c63f, 0xfaf6ec];
  colours.forEach((paint, i) => add(new THREE.SphereGeometry(0.55, 6, 18, (i / 6) * Math.PI * 2, Math.PI / 3).rotateZ(0.5).rotateX(0.4), paint, ball, 0, 0.55, 0.15));

  // The way out of the water.
  const ladder = (shape: THREE.BufferGeometry) => add(shape, 0xc3ccd1, polar(38, RIM - 0.2), (38 * Math.PI) / 180);
  for (const side of [-1, 1]) {
    const rail = new THREE.CatmullRomCurve3([[0.35, 0], [0.32, 0.75], [0, 1], [-0.35, 0.72], [-0.4, -0.3]].map(([z, y]) => new THREE.Vector3(side * 0.3, y, z)));
    ladder(new THREE.TubeGeometry(rail, 20, 0.035, 8));
  }
}

const pillars: Spot[] = Array.from({ length: 81 }, (_, i) => ({ x: ((i % 9) - 4) * STEP, z: (Math.floor(i / 9) - 4) * STEP })).filter(
  ({ x, z }) => (x || z) && Math.hypot(x, z) < 42,
);

function createTileTexture(anisotropy: number): THREE.Texture {
  const size = 256;
  const canvas = new OffscreenCanvas(size, size);
  const paint = canvas.getContext('2d')!;
  const random = seeded(23);
  paint.fillStyle = '#b9cfcb';
  paint.fillRect(0, 0, size, size);
  for (let i = 0; i < 16; i++) {
    const [x, y] = [(i % 4) * 64 + 2, Math.floor(i / 4) * 64 + 2];
    paint.fillStyle = `hsl(${165 + random() * 15} 18% ${91 + random() * 5}%)`;
    paint.fillRect(x, y, 60, 60);
    // A little light on the edge of each tile.
    paint.fillStyle = 'rgb(255 255 255 / 55%)';
    paint.fillRect(x, y, 60, 3);
    paint.fillRect(x, y, 3, 60);
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.anisotropy = Math.min(8, anisotropy);
  return texture;
}

/** The pillars, with tiles of the same size as the floor's. */
function createPillars(): THREE.BufferGeometry {
  const { add, build } = createBuilder();
  for (const spot of pillars) add(box(PILLAR, CEILING, PILLAR, 0, CEILING / 2, 0), 0xffffff, spot, 0, 0, 0.12);
  const geometry = build();
  const [position, normal] = [geometry.getAttribute('position'), geometry.getAttribute('normal')];
  const uvs: number[] = [];
  for (let v = 0; v < position.count; v++) uvs.push((Math.abs(normal.getX(v)) > 0.5 ? position.getZ(v) : position.getX(v)) / TILES, position.getY(v) / TILES);
  return geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
}

function createFloor(texture: THREE.Texture): THREE.Mesh {
  const wet = new THREE.Color(0xc4e2de);
  const radii = [WATER, RIM, RIM + 0.02, ...ringsAround(pen.track).filter((radius) => radius > 3)];
  return createGround(radii, texture, TILES, (colour, x, z, radius) => {
    if (radius <= RIM) return void colour.set(0x4aa7b0);
    colour.set(0xf2f7f4).lerp(wet, radius < 4 ? 0.9 : 0.5 + 0.5 * Math.sin(x * 0.35 + 1) * Math.sin(z * 0.3));
  });
}

/** Clear water with the light playing on the bottom. */
function createWater(uTime: { value: number }): THREE.Group {
  const surface = new THREE.Mesh(
    new THREE.CircleGeometry(WATER, 48).rotateX(-Math.PI / 2),
    new THREE.ShaderMaterial({
      uniforms: { uTime },
      vertexShader: 'varying vec2 vAt;\nvoid main() { vAt = position.xz; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: `
        uniform float uTime;
        varying vec2 vAt;
        float web(vec2 p, float t) {
          return abs(sin(p.x * 2.1 + 1.3 * sin(p.y * 1.7 + t)) + sin(p.y * 2.3 + 1.2 * sin(p.x * 1.4 - 0.8 * t)));
        }
        void main() {
          float light = 1.0 - smoothstep(0.0, 0.42, web(vAt, uTime)) * smoothstep(0.0, 0.5, web(vAt.yx * 1.35 + 2.0, 0.7 * uTime));
          float edge = smoothstep(1.7, 2.4, length(vAt));
          vec3 water = mix(vec3(0.36, 0.76, 0.8), vec3(0.22, 0.6, 0.67), edge);
          gl_FragColor = vec4(water + 0.24 * light * light, 1.0);
        }`,
    }),
  );
  surface.position.y = -0.24;
  const wall = new THREE.Mesh(new THREE.CylinderGeometry(WATER, WATER, 0.26, 48, 1, true).translate(0, -0.13, 0), new THREE.MeshLambertMaterial({ color: 0x7cc4c8, side: THREE.BackSide }));
  return new THREE.Group().add(surface, wall);
}

/** A low ceiling with lamps in it. It is only there from below, so it never hides anything from a viewer above it. */
function createCeiling(): THREE.Object3D[] {
  const down = (size: number) => new THREE.PlaneGeometry(size, size).rotateX(Math.PI / 2);
  const ceiling = new THREE.Mesh(down(110).translate(0, CEILING, 0), new THREE.MeshBasicMaterial({ color: 0xc9dcd7 }));
  const spots = Array.from({ length: 64 }, (_, i) => ({ x: ((i % 8) - 3.5) * STEP, z: (Math.floor(i / 8) - 3.5) * STEP }));
  const lamps = new THREE.InstancedMesh(down(3.2), new THREE.MeshBasicMaterial({ color: 0xffffff, toneMapped: false }), spots.length);
  // The light they throw on the floor.
  const pools = new THREE.InstancedMesh(new THREE.PlaneGeometry(9, 9).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial(createGlow(0xeafff8, 0.22)), spots.length);
  const at = new THREE.Matrix4();
  spots.forEach(({ x, z }, i) => {
    lamps.setMatrixAt(i, at.makeTranslation(x, CEILING - 0.03, z));
    pools.setMatrixAt(i, Math.hypot(x, z) < 24 ? at.makeTranslation(x, 0.02, z) : at.makeScale(0, 0, 0));
  });
  return [ceiling, lamps, pools];
}

/** It points to the next pillar, which looks just like this one. */
function createExitSign(): THREE.Mesh {
  const canvas = new OffscreenCanvas(256, 96);
  const paint = canvas.getContext('2d')!;
  paint.fillStyle = '#1f9d62';
  paint.fillRect(0, 0, 256, 96);
  paint.fillStyle = '#f4fff8';
  paint.font = 'bold 64px sans-serif';
  paint.textAlign = 'center';
  paint.textBaseline = 'middle';
  paint.fillText('EXIT →', 128, 52);
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  const sign = new THREE.Mesh(new THREE.PlaneGeometry(1.35, 0.5), new THREE.MeshBasicMaterial({ map }));
  sign.position.set(0, 4.3, -STEP + PILLAR / 2 + 0.03);
  return sign;
}

export const poolHall: Space = {
  name: 'Empty pool',
  pen,
  mood: {
    sky: '#d3e8e3',
    haze: 0xd3e8e3,
    fog: [4, 30],
    ambient: [0xf6fffb, 0xa9d2cd, 2.2],
    sun: [0xfdfff6, 1.15],
  },
  build(anisotropy) {
    const builder = createBuilder();
    addThings(builder);
    addLogs(builder, pen);
    // A darker foot on every pillar.
    for (const spot of pillars) builder.add(box(PILLAR + 0.06, 0.5, PILLAR + 0.06, 0, 0.25, 0), 0x5aaeb4, spot);
    const outer = 'away > 13.5';
    const plain = createSeeThrough(new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }), outer);
    const things = new THREE.Mesh(builder.build(), plain.material);
    const texture = createTileTexture(anisotropy);
    const floor = createFloor(texture);
    const tiled = createSeeThrough(new THREE.MeshLambertMaterial({ vertexColors: true, map: texture }), outer);
    const columns = new THREE.Mesh(createPillars(), tiled.material);
    things.receiveShadow = columns.receiveShadow = true;

    const rubber = createSeeThrough(new THREE.MeshPhongMaterial({ vertexColors: true, shininess: 60, specular: 0x777766 }), 'false');
    const duck = new THREE.Mesh(createRubberDuck().geometry, rubber.material);
    duck.scale.setScalar(4.4);
    const patches: Patch[] = [
      ...pillars.filter(({ x, z }) => Math.hypot(x, z) < 20).map((spot): Patch => [spot, 2.9, 2.9, 0]),
      [polar(CHAIR.at, CHAIR.away), 2, 3, polar(CHAIR.at, 1).turn + 0.3],
      [polar(SIGN.at, SIGN.away), 1.3, 1.3, 0],
      [polar(BALL.at, BALL.away), 1.3, 1.3, 0],
    ];
    const uTime = { value: 0 };
    return {
      objects: [floor, createWater(uTime), createContactShadows(patches, pen, '40 82 84'), things, columns, duck, createExitSign(), ...createCeiling()],
      update(dt, pig, camera) {
        const time = (uTime.value += dt);
        // The duck drifts about, and always ends up looking at the guinea pig.
        const off = Math.atan2(pig.x - duck.position.x, pig.z - duck.position.z) - duck.rotation.y;
        duck.rotation.y += Math.atan2(Math.sin(off), Math.cos(off)) * (1 - Math.exp(-0.7 * dt));
        duck.position.set(0.35 * Math.sin(time * 0.21), -0.42 + 0.04 * Math.sin(time * 1.4), 0.35 * Math.cos(time * 0.17));
        duck.rotation.z = 0.04 * Math.sin(time * 1.1);
        for (const one of [plain, tiled, rubber]) one.look(pig, camera);
      },
    };
  },
};
