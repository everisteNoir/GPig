import * as THREE from 'three';
import { createPen, polar, type Pen, type Spot } from '../behavior/pen';
import { smoothstep } from '../character/math';
import { addLogs, BARK, box, createBuilder, createContactShadows, createGlow, createGround, createSeeThrough, createTiers, ringsAround, seeded, underTiers, type Builder } from './build';
import type { Space } from './space';

const SNOW = 0xf4f7fc;
/** Two chairs by the fire, and nobody in them. */
const CHAIRS = [{ at: 181, away: 3.9 }, { at: 163, away: 3.9 }];
const SNOW_PIG = { at: 335, away: 9.4 };

const pen = createPen({
  roam: 10,
  track: 6.2,
  gaps: [20, 105, 255],
  logs: [{ at: 70, kind: 'snowy' }, { at: 140, kind: 'snowy' }, { at: 300, kind: 'snowy' }],
  house: { at: 243, away: 9.9 },
  fire: { at: 215, away: 2.3, side: 279 },
  solids: [{ at: 172, away: 3.9, radius: 1.05 }, { ...SNOW_PIG, radius: 1.35 }],
  tiers: { foot: { at: 131, away: 9.9 }, decks: [{ at: 160, away: 9.8, radius: 2.2, height: 0.9 }, { at: 203, away: 10.2, radius: 2.6, height: 1.8 }] },
});
const { house: TENT, fire: FIRE } = pen as { [K in keyof Pen]: NonNullable<Pen[K]> };
/** Poles with a string of lamps between them go round the camp. */
const POLES = 9;
const POLE_RING = 13;

function addTent({ add }: Builder) {
  const [half, ridge, long] = [2.05, 2.95, 3.7];
  // Its back is towards +Z, which is away from the middle of the camp.
  const put = (shape: THREE.BufferGeometry, paint: number, darker?: number) => add(shape, paint, TENT, TENT.turn, 0, darker);
  const slope = Math.atan2(ridge, half);
  const width = Math.hypot(ridge, half);
  const strips = 7;
  for (const side of [-1, 1]) {
    for (let i = 0; i < strips; i++) {
      // Snow lies on the upper part.
      const snowy = i < 2;
      const strip = box(width / strips + 0.01, snowy ? 0.16 : 0.05, long + (snowy ? 0.08 : 0), (width / strips) * (i + 0.5), snowy ? 0.05 : 0, 0).rotateZ(-slope);
      if (side < 0) strip.rotateY(Math.PI);
      put(strip.translate(0, ridge, 0), snowy ? SNOW : i % 2 ? 0xe2803a : 0xd97531, 0.2);
    }
    // The door is tied back on both sides.
    const flap = new THREE.Shape([[half * side, 0], [half * 0.52 * side, 0], [half * 0.36 * side, 1.15], [0.04 * side, ridge - 0.1]].map(([x, y]) => new THREE.Vector2(x, y)));
    put(new THREE.ExtrudeGeometry(flap, { depth: 0.04, bevelEnabled: false }).translate(0, 0, -long / 2 + 0.06), 0xf0a45c, 0.2);
    for (const end of [-1, 1]) {
      const rope = new THREE.CylinderGeometry(0.018, 0.018, 1.9, 5).rotateZ(side * 0.72).translate(side * (half + 0.15), 0.7, end * (long / 2 - 0.3));
      put(rope, 0xf6ead2);
    }
  }
  const back = new THREE.Shape([[-half, 0], [half, 0], [0, ridge]].map(([x, y]) => new THREE.Vector2(x, y)));
  put(new THREE.ExtrudeGeometry(back, { depth: 0.05, bevelEnabled: false }).translate(0, 0, long / 2 - 0.08), 0xc96a2b, 0.2);
  put(new THREE.CylinderGeometry(0.05, 0.05, long + 0.7, 8).rotateX(Math.PI / 2).translate(0, ridge + 0.02, 0), BARK);
  // A blanket to lie on.
  put(box(half * 1.6, 0.06, long * 0.92, 0, 0.03, 0), 0x9c4a4a, 0);
  for (const z of [-1.3, -0.4, 0.5]) put(box(half * 1.6, 0.065, 0.16, 0, 0.032, z), 0xf0dfc4, 0);
}

function addFire({ add, random }: Builder) {
  for (let i = 0; i < 10; i++) {
    const turn = (i / 10) * Math.PI * 2;
    const stone = new THREE.DodecahedronGeometry(0.17 + 0.05 * random()).scale(1, 0.75, 1).rotateY(random() * 3);
    add(stone, [0x8b909c, 0x767b88, 0x9a9fab][i % 3], { x: FIRE.x + Math.sin(turn) * 0.68, z: FIRE.z + Math.cos(turn) * 0.68 }, 0, 0.09);
  }
  for (let i = 0; i < 5; i++) add(new THREE.CylinderGeometry(0.06, 0.075, 0.95, 7).rotateZ(0.95).translate(0.22, 0.27, 0), i % 2 ? 0x5a3d2a : 0x6b4a32, FIRE, i * 1.26 + 0.3);
  // Somebody was toasting a marshmallow.
  const stick = FIRE.turn - 2;
  add(new THREE.CylinderGeometry(0.018, 0.024, 1.7, 5).rotateX(1.05).translate(0, 0.5, 1.15), 0x7a5a3e, FIRE, stick);
  add(new THREE.CapsuleGeometry(0.075, 0.07, 4, 10).rotateX(1.05).translate(0, 0.93, 0.4), 0xfdf3e4, FIRE, stick, 0, 0);
}

function addChairs({ add }: Builder) {
  CHAIRS.forEach(({ at, away }, i) => {
    const spot = polar(at, away);
    const turn = Math.atan2(FIRE.x - spot.x, FIRE.z - spot.z);
    const put = (shape: THREE.BufferGeometry, paint: number) => add(shape, paint, spot, turn);
    const cloth = i ? 0xc4574a : 0x3f7f86;
    put(box(0.78, 0.05, 0.66, 0, 0.55, 0), cloth);
    put(box(0.78, 0.72, 0.05, 0, 0.36, 0).rotateX(-0.24).translate(0, 0.6, -0.33), cloth);
    for (const side of [-1, 1]) {
      for (const lean of [-0.6, 0.6]) put(new THREE.CylinderGeometry(0.022, 0.022, 0.82, 6).rotateX(lean).translate(side * 0.41, 0.3, 0), 0x59606e);
      put(new THREE.CylinderGeometry(0.022, 0.022, 1, 6).rotateX(-0.24).translate(side * 0.41, 0.98, -0.42), 0x59606e);
      put(box(0.09, 0.04, 0.68, side * 0.41, 0.86, 0), 0x59606e);
    }
    // Snow has settled on the seat: nobody has sat here for a while.
    put(new THREE.SphereGeometry(0.33, 12, 5, 0, Math.PI * 2, 0, Math.PI / 2).scale(1.05, 0.24, 0.85).translate(0, 0.57, 0.02), SNOW);
  });
}

/** Somebody has made one out of snow, too. */
function addSnowPig({ add }: Builder) {
  const spot = polar(SNOW_PIG.at, SNOW_PIG.away);
  const put = (shape: THREE.BufferGeometry, paint: number) => add(shape, paint, spot, spot.turn + Math.PI - 0.35);
  const ball = (x: number, y: number, z: number) => new THREE.SphereGeometry(1, 22, 14).scale(x, y, z);
  put(ball(0.92, 0.82, 1.2).translate(0, 0.68, -0.2), SNOW);
  put(ball(0.66, 0.6, 0.72).translate(0, 0.82, 0.88), SNOW);
  for (const side of [-1, 1]) {
    put(ball(0.2, 0.17, 0.07).rotateZ(-side * 0.4).translate(side * 0.5, 1.3, 0.72), SNOW);
    put(ball(0.075, 0.075, 0.075).translate(side * 0.44, 1.02, 1.32), 0x23262e);
    put(ball(0.2, 0.12, 0.28).translate(side * 0.5, 0.08, 1.02), SNOW);
  }
  put(new THREE.ConeGeometry(0.075, 0.42, 10).rotateX(Math.PI / 2).translate(0, 0.86, 1.74), 0xec8130);
}

/** The camp's lamps, a door to nowhere, and trees that stand a little too straight. */
function addSurroundings({ add, random }: Builder) {
  for (let i = 0; i < POLES; i++) {
    const [spot, next] = [polar((i / POLES) * 360, POLE_RING), polar(((i + 1) / POLES) * 360, POLE_RING)];
    add(new THREE.CylinderGeometry(0.06, 0.08, 3.6, 7).translate(0, 1.8, 0), 0x6a5344, spot);
    add(new THREE.SphereGeometry(0.13, 8, 5, 0, Math.PI * 2, 0, Math.PI / 2).translate(0, 3.6, 0), SNOW, spot);
    add(new THREE.SphereGeometry(0.42, 10, 5, 0, Math.PI * 2, 0, Math.PI / 2).scale(1, 0.45, 1), SNOW, spot, 0, 0, 0);
    const cord = new THREE.QuadraticBezierCurve3(new THREE.Vector3(spot.x, 3.5, spot.z), new THREE.Vector3((spot.x + next.x) / 2, 1.9, (spot.z + next.z) / 2), new THREE.Vector3(next.x, 3.5, next.z));
    add(new THREE.TubeGeometry(cord, 14, 0.018, 4), 0x4b4a55);
  }

  const door = polar(112, 17);
  const put = (shape: THREE.BufferGeometry, paint: number) => add(shape, paint, door, door.turn + Math.PI);
  for (const side of [-1, 1]) put(box(0.24, 5, 0.34, side * 1.22, 2.5, 0), 0xf1ede6);
  put(box(2.68, 0.26, 0.34, 0, 5.05, 0), 0xf1ede6);
  put(box(2.7, 0.14, 0.4, 0, 5.24, 0), SNOW);
  // It is ajar.
  const leaf = (shape: THREE.BufferGeometry) => shape.translate(1.08, 0, 0).rotateY(-0.5).translate(-1.08, 0, 0);
  put(leaf(box(2.14, 4.84, 0.12, 0, 2.46, 0)), 0xa8443c);
  for (const y of [1.35, 3.5]) for (const x of [-0.5, 0.5]) put(leaf(box(0.7, 1.5, 0.17, x, y, 0)), 0x953a33);
  put(leaf(new THREE.SphereGeometry(0.1, 10, 8).translate(0.86, 2.35, 0.14)), 0xe3b758);

  const step = 6;
  for (let i = -7; i <= 7; i++) {
    for (let j = -7; j <= 7; j++) {
      const spot = { x: i * step + 3, z: j * step + 3 };
      const away = Math.hypot(spot.x, spot.z);
      // Room for the camp and for the door.
      if (away < 14.5 || away > 44 || Math.hypot(spot.x - door.x, spot.z - door.z) < 3.4) continue;
      const size = 1 + 0.08 * random();
      add(new THREE.CylinderGeometry(0.2, 0.26, 1.2, 6, 1, true).translate(0, 0.6, 0), 0x5b4a42, spot);
      for (const [y, wide, tall] of [[0.8, 1.75, 2.5], [2.2, 1.35, 2.2], [3.5, 0.95, 1.9]]) {
        add(new THREE.ConeGeometry(wide * size, tall, 8, 1, true).translate(0, y + tall / 2, 0), 0x4b6a6b, spot, i + j, 0, 0);
        add(new THREE.ConeGeometry(wide * size * 0.76, tall * 0.76, 8, 1, true).translate(0, y + tall * 0.64, 0), SNOW, spot, i + j, 0, 0);
      }
    }
  }
}

/** Fresh snow, with a grain that only shows up close. */
function createSnowTexture(): THREE.Texture {
  const size = 256;
  const canvas = new OffscreenCanvas(size, size);
  const paint = canvas.getContext('2d')!;
  const random = seeded(5);
  paint.fillStyle = '#f3f3f5';
  paint.fillRect(0, 0, size, size);
  for (let i = 0; i < 5200; i++) {
    paint.fillStyle = `hsl(${215 + random() * 20} 24% ${92 + random() * 8}%)`;
    paint.fillRect(random() * size, random() * size, 1 + random() * 2, 1 + random() * 1.5);
  }
  return new THREE.CanvasTexture(canvas);
}

function createSnowField(): THREE.Mesh {
  const [shade, trodden, warm] = [new THREE.Color(0xc3cde2), new THREE.Color(0xa9b6d2), new THREE.Color(0xc9bfc0)];
  return createGround(ringsAround(pen.track), createSnowTexture(), 3, (colour, x, z, radius, turn) => {
    colour.set(0xe6ebf5).lerp(shade, 0.5 + 0.28 * Math.sin(x * 0.55 + 1) * Math.sin(z * 0.5) + 0.22 * Math.sin(x * 0.23 - z * 0.31));
    colour.lerp(trodden, 0.6 * (1 - smoothstep(0.1, 0.8, Math.abs(radius - pen.track) + 0.14 * Math.sin(turn * 11))));
    // The snow has melted a little round the fire.
    colour.lerp(warm, 0.8 * (1 - smoothstep(0.8, 2, Math.hypot(x - FIRE.x, z - FIRE.z))));
  });
}

/** Flakes in a box round the animal; one that falls out at the bottom comes back in at the top. */
function createSnowfall(uniforms: { uTime: { value: number }; uPig: { value: THREE.Vector3 } }): THREE.Points {
  const random = seeded(17);
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(Array.from({ length: 420 * 3 }, random), 3));
  const material = new THREE.ShaderMaterial({
    uniforms,
    transparent: true,
    depthWrite: false,
    vertexShader: `
      uniform float uTime;
      uniform vec3 uPig;
      varying float vAlpha;
      const vec3 SIZE = vec3(26.0, 11.0, 26.0);
      void main() {
        vec3 at = position * SIZE;
        float own = fract(position.x * 37.0 + position.z * 91.0);
        at.y -= uTime * (0.55 + 0.4 * own);
        at.xz += 0.35 * vec2(sin(uTime * 0.6 + own * 40.0), cos(uTime * 0.5 + own * 70.0));
        vec3 corner = vec3(uPig.x, 5.4, uPig.z) - SIZE * 0.5;
        at = corner + mod(at - corner, SIZE);
        vec4 view = viewMatrix * vec4(at, 1.0);
        gl_Position = projectionMatrix * view;
        gl_PointSize = min(9.0, (26.0 + 22.0 * own) / -view.z);
        vAlpha = 0.85 * smoothstep(1.0, 3.0, -view.z) * (1.0 - smoothstep(14.0, 26.0, -view.z));
      }`,
    fragmentShader: `
      varying float vAlpha;
      void main() {
        gl_FragColor = vec4(1.0, 1.0, 1.0, vAlpha * (1.0 - smoothstep(0.25, 0.5, length(gl_PointCoord - 0.5))));
      }`,
  });
  const flakes = new THREE.Points(geometry, material);
  flakes.frustumCulled = false;
  return flakes;
}

/** Flames, the light round them, and the lamps on the strings: all of it simply bright, for real lights would slow everything down. */
function createLights() {
  const group = new THREE.Group();
  const bright = (paint: number, outer: string) => createSeeThrough(new THREE.MeshLambertMaterial({ color: 0, emissive: paint }), outer);
  const glowing: ReturnType<typeof bright>[] = [];
  const flames = [[0.3, 0.95, 0xff7a1f], [0.21, 0.72, 0xffb02e], [0.12, 0.46, 0xfff0a8]].map(([wide, tall, paint]) => {
    const fire = bright(paint, 'false');
    glowing.push(fire);
    Object.assign(fire.material, { transparent: true, opacity: 0.88, depthWrite: false });
    const flame = new THREE.Mesh(new THREE.SphereGeometry(wide, 12, 10).translate(0, wide, 0), fire.material);
    // Drawn out to a point at the top.
    const position = flame.geometry.getAttribute('position');
    for (let v = 0; v < position.count; v++) {
      const t = position.getY(v) / (2 * wide);
      const thin = 1 - 0.75 * t * t;
      position.setXYZ(v, position.getX(v) * thin, t * tall, position.getZ(v) * thin);
    }
    flame.position.set(FIRE.x, 0.16, FIRE.z);
    group.add(flame);
    return flame;
  });
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(9, 9).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial(createGlow(0xff8a3c, 0.5)));
  ground.position.set(FIRE.x, 0.02, FIRE.z);
  const halo = new THREE.Sprite(new THREE.SpriteMaterial(createGlow(0xff9a45, 0.55)));
  // High enough not to be cut off by the ground.
  halo.position.set(FIRE.x, 0.95, FIRE.z);
  halo.scale.setScalar(2.2);
  const inside = new THREE.Sprite(new THREE.SpriteMaterial(createGlow(0xffb765, 0.5)));
  inside.position.set(TENT.x, 1.3, TENT.z);
  inside.scale.set(4, 3.6, 1);
  group.add(ground, halo, inside);

  const each = 7;
  const lamp = bright(0xffdf9e, 'true');
  glowing.push(lamp);
  const bulbs = new THREE.InstancedMesh(new THREE.SphereGeometry(0.085, 8, 6), lamp.material, POLES * each);
  const at = new THREE.Matrix4();
  for (let i = 0; i < POLES * each; i++) {
    const [a, b] = [polar((Math.floor(i / each) / POLES) * 360, POLE_RING), polar(((Math.floor(i / each) + 1) / POLES) * 360, POLE_RING)];
    const t = ((i % each) + 0.5) / each;
    // The same curve as the cord it hangs from.
    bulbs.setMatrixAt(i, at.makeTranslation(a.x + (b.x - a.x) * t, 3.5 - 3.2 * t * (1 - t) - 0.09, a.z + (b.z - a.z) * t));
  }
  group.add(bulbs);

  return {
    group,
    look: (pig: Spot, camera: THREE.Camera) => glowing.forEach((one) => one.look(pig, camera)),
    flicker(time: number) {
      const wild = 0.5 * Math.sin(time * 9.1) + 0.3 * Math.sin(time * 14.7 + 1) + 0.2 * Math.sin(time * 23.3);
      flames.forEach((flame, i) => {
        flame.scale.set(1 + 0.06 * Math.sin(time * 11 + i * 2), 1 + 0.16 * Math.sin(time * (8 + i * 2.3) + i) + 0.08 * wild, 1 + 0.06 * Math.cos(time * 10 + i));
        flame.rotation.set(0.06 * Math.sin(time * 5 + i), time * (0.8 + i * 0.3), 0.07 * Math.cos(time * 6.4 + i));
      });
      ground.material.opacity = 0.42 + 0.07 * wild;
      halo.material.opacity = 0.5 + 0.08 * wild;
    },
  };
}

export const snowCamp: Space = {
  name: 'Snow camp',
  pen,
  mood: {
    sky: 'linear-gradient(#7f90bb, #cfcfe0 var(--horizon))',
    haze: 0xcfcfe0,
    fog: [6, 31],
    ambient: [0xdde4ff, 0xb9bfd8, 1.75],
    sun: [0xffd6b8, 1.15],
  },
  build() {
    const builder = createBuilder();
    for (const part of [addTent, addFire, addChairs, addSnowPig, addSurroundings]) part(builder);
    addLogs(builder, pen);
    const seeThrough = createSeeThrough(new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }), `away > ${(POLE_RING - 0.9).toFixed(2)}`);
    const things = new THREE.Mesh(builder.build(), seeThrough.material);
    things.receiveShadow = true;
    const tiers = createTiers(pen, { legs: 'logs', side: 0x7c5c46, floor: [0xb08a68, 0xa27c5c], plank: [0xb48d69, 0x8d6a4d], rim: SNOW });
    const chairs = CHAIRS.map(({ at, away }): [Spot, number, number, number] => [polar(at, away), 1.6, 1.6, 0]);
    const shadows = createContactShadows([[TENT, 5.6, 5.6, TENT.turn], ...chairs, [polar(SNOW_PIG.at, SNOW_PIG.away), 3, 3.6, polar(SNOW_PIG.at, 1).turn], ...underTiers(pen)], pen, '58 70 112');
    const uniforms = { uTime: { value: 0 }, uPig: { value: new THREE.Vector3() } };
    const lights = createLights();
    return {
      objects: [createSnowField(), shadows, things, tiers.mesh, lights.group, createSnowfall(uniforms)],
      update(dt, pig, camera) {
        uniforms.uTime.value += dt;
        uniforms.uPig.value.set(pig.x, 0, pig.z);
        lights.flicker(uniforms.uTime.value);
        seeThrough.look(pig, camera);
        tiers.look(pig, camera);
        lights.look(pig, camera);
      },
    };
  },
};
