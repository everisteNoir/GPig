import * as THREE from 'three';
import { mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import { createPen, type Pen } from '../behavior/pen';
import { smoothstep } from '../character/math';
import { addLogs, BARK, box, createBuilder, createContactShadows, createGround, createSeeThrough, createTiers, ringsAround, seeded, underTiers, WOOD, type Builder } from './build';
import type { Space } from './space';

const FENCE = 12;
const GRASS = [0x86a062, 0x9bb074, 0x76925a];

const pen = createPen({
  roam: 10,
  track: 6.2,
  gaps: [60, 172, 342],
  logs: [{ at: 20, kind: 'log' }, { at: 100, kind: 'hurdle' }, { at: 243, kind: 'log' }],
  tunnel: 308,
  house: { at: 192, away: 9.9 },
  hay: { at: 148, away: 9.8 },
  spout: { at: 122, away: 11.2 },
  tiers: { foot: { at: 304, away: 9.9 }, decks: [{ at: 275, away: 9.8, radius: 2.2, height: 0.95 }, { at: 232, away: 10.2, radius: 2.6, height: 1.9 }] },
  grass: true,
});
const { house: HOUSE, hay: HAY, spout: SPOUT, tunnel: TUNNEL, track: TRACK } = pen as { [K in keyof Pen]: NonNullable<Pen[K]> };

function addFence({ add, random }: Builder) {
  const outline = new THREE.Shape([[-0.15, 0], [0.15, 0], [0.15, 1.35], [0, 1.6], [-0.15, 1.35]].map(([x, y]) => new THREE.Vector2(x, y)));
  const picket = new THREE.ExtrudeGeometry(outline, { depth: 0.07, bevelEnabled: false });
  const count = 160;
  for (let i = 0; i < count; i++) {
    const turn = (i / count) * Math.PI * 2;
    const spot = { x: Math.sin(turn) * FENCE, z: Math.cos(turn) * FENCE };
    add(picket.clone().rotateZ((random() - 0.5) * 0.05), 0xf3ead9, spot, turn);
    if (i % 4 === 0) {
      const next = 2 * FENCE * Math.sin((Math.PI / count) * 4);
      const middle = turn + (Math.PI / count) * 4;
      const rail = { x: Math.sin(middle) * (FENCE + 0.02), z: Math.cos(middle) * (FENCE + 0.02) };
      for (const y of [0.45, 1.1]) add(box(next, 0.13, 0.08), 0xe6dac4, rail, middle, y);
    }
  }
}

/** A bendy bridge: thin logs side by side over an arch. */
function addTunnel({ add }: Builder) {
  const { radius, length } = TUNNEL;
  const legs = 0.75;
  const around = legs * 2 + Math.PI * radius;
  const count = 21;
  for (let i = 0; i < count; i++) {
    const s = (i / (count - 1)) * around;
    const bend = Math.min(Math.PI, Math.max(0, (s - legs) / radius));
    const x = -Math.cos(bend) * radius;
    const y = s < legs ? s : s > around - legs ? around - s : legs + Math.sin(bend) * radius;
    const thick = 0.145 + 0.012 * Math.sin(i * 2.6);
    // The track runs across the way it is turned.
    add(new THREE.CylinderGeometry(thick, thick, length + 0.12 * Math.sin(i * 1.7), 9).rotateZ(Math.PI / 2).translate(0, y + 0.05, x), i % 2 ? WOOD : 0xb98a58, TUNNEL, TUNNEL.turn);
  }
}

function addHouse({ add }: Builder) {
  const { half } = HOUSE;
  const wall = 1.75;
  const ridge = 3;
  // Built with its back towards +Z, which is away from the middle of the pen.
  const put = (shape: THREE.BufferGeometry, paint: number) => add(shape, paint, HOUSE, HOUSE.turn);
  const planks = 6;
  for (let i = 0; i < planks; i++) {
    const [h, y] = [wall / planks, (wall / planks) * (i + 0.5)];
    const paint = i % 2 ? 0xd9ab74 : 0xcf9f68;
    for (const side of [-1, 1]) put(box(0.12, h * 0.96, half * 2, side * half, y), paint);
    put(box(half * 2, h * 0.96, 0.12, 0, y, half), paint);
  }
  const gable = (z: number) => {
    const shape = new THREE.Shape([[-half, wall], [half, wall], [0, ridge]].map(([x, y]) => new THREE.Vector2(x, y)));
    return new THREE.ExtrudeGeometry(shape, { depth: 0.12, bevelEnabled: false }).translate(0, 0, z);
  };
  put(gable(half - 0.06), 0xd9ab74);
  put(gable(-half - 0.06), 0xe0b47e);
  for (const side of [-1, 1]) put(box(0.16, wall, 0.16, side * half, wall / 2, -half), 0xfaf3e6);
  put(box(half * 2 + 0.16, 0.14, 0.16, 0, wall, -half), 0xfaf3e6);

  // Two slopes of overlapping boards.
  const slope = Math.atan2(ridge - wall, half);
  const width = half / Math.cos(slope) + 0.35;
  const rows = 5;
  for (const side of [-1, 1]) {
    for (let i = 0; i < rows; i++) {
      const board = box(width / rows + 0.08, 0.09, half * 2 + 0.6, (width / rows) * (i + 0.5), 0.05 - i * 0.004, 0).rotateZ(-slope);
      if (side < 0) board.rotateY(Math.PI);
      put(board.translate(0, ridge + 0.02, 0), i % 2 ? 0xc4604a : 0xb95541);
    }
  }
  const heart = new THREE.Shape();
  heart.moveTo(0, -0.2);
  heart.bezierCurveTo(-0.34, 0.06, -0.17, 0.3, 0, 0.12);
  heart.bezierCurveTo(0.17, 0.3, 0.34, 0.06, 0, -0.2);
  put(new THREE.ExtrudeGeometry(heart, { depth: 0.05, bevelEnabled: false }).translate(0, 2.25, -half - 0.12), 0xc4604a);
  // Its bed.
  put(new THREE.CylinderGeometry(half * 0.92, half * 0.96, 0.05, 20).translate(0, 0.02, 0), 0xe3c878);
}

function addHay({ add, random }: Builder) {
  const { radius } = HAY;
  const mound = new THREE.SphereGeometry(1, 18, 9, 0, Math.PI * 2, 0, Math.PI / 2);
  const position = mound.getAttribute('position');
  for (let v = 0; v < position.count; v++) {
    const [x, y, z] = [position.getX(v), position.getY(v), position.getZ(v)];
    const lump = 1 + 0.08 * Math.sin(x * 7 + z * 5) + 0.06 * Math.sin(z * 11);
    position.setXYZ(v, x * radius * lump, y * 0.85 * lump, z * radius * lump);
  }
  mound.computeVertexNormals();
  add(mound, 0xcfae5c, HAY);
  for (let i = 0; i < 260; i++) {
    const [way, up] = [random() * Math.PI * 2, random()];
    const flat = Math.sqrt(1 - up * up);
    const straw = new THREE.ConeGeometry(0.016, 0.5 + random() * 0.4, 3, 1, true)
      .rotateX(Math.PI / 2 + (random() - 0.5) * 1.3)
      .rotateY(random() * Math.PI * 2)
      .translate(Math.sin(way) * flat * radius, up * 0.86, Math.cos(way) * flat * radius);
    add(straw, [0xe2c777, 0xd3b45e, 0xb9b765][i % 3], HAY);
  }
}

function addBottle({ add }: Builder) {
  const out = SPOUT.turn;
  // How far behind the tip of the spout, towards the fence.
  const put = (shape: THREE.BufferGeometry, paint: number, y: number, back: number) =>
    add(shape.translate(0, 0, back), paint, SPOUT, out, y);
  put(new THREE.CylinderGeometry(0.03, 0.03, 0.5, 8).rotateX(0.75), 0xb9c0c4, SPOUT.height + 0.17, 0.18);
  put(new THREE.SphereGeometry(0.045, 8, 6), 0xd5dbde, SPOUT.height, 0.01);
  put(new THREE.CylinderGeometry(0.2, 0.15, 0.2, 14), 0x5c9a78, SPOUT.height + 0.42, 0.38);
  put(new THREE.CylinderGeometry(0.24, 0.24, 0.75, 16), 0x9fd0e6, SPOUT.height + 0.88, 0.38);
  put(new THREE.CylinderGeometry(0.245, 0.245, 0.22, 16), 0xe2f1f6, SPOUT.height + 1.32, 0.38);
  put(new THREE.SphereGeometry(0.24, 16, 6, 0, Math.PI * 2, 0, Math.PI / 2), 0xd6eaf2, SPOUT.height + 1.42, 0.38);
  put(box(0.12, 2.9, 0.12), WOOD, 1.45, 0.56);
}

function addPlants({ add, random }: Builder) {
  /** A lumpy ball of leaves, lit from above. */
  const leaves = (size: number, squash: number) => {
    // Joined up, so that it is smooth and not cut like a gem.
    const ball = mergeVertices(new THREE.IcosahedronGeometry(size, 4).deleteAttribute('uv').deleteAttribute('normal'));
    const position = ball.getAttribute('position');
    const [a, b] = [random() * 9, random() * 9];
    for (let v = 0; v < position.count; v++) {
      const [x, y, z] = [position.getX(v) / size, position.getY(v) / size, position.getZ(v) / size];
      const lump = 1 + 0.09 * Math.sin(x * 6 + a) * Math.sin(y * 7 + b) + 0.06 * Math.sin(z * 12 + a) * Math.sin(x * 11 + b);
      position.setXYZ(v, x * size * lump, y * size * squash * lump, z * size * lump);
    }
    ball.computeVertexNormals();
    return ball;
  };
  const greens = [0x7a9c68, 0x8fae74, 0x6d8f6a, 0xa0b87c];
  for (let i = 0; i < 26; i++) {
    const turn = (i / 26) * Math.PI * 2 + random() * 0.15;
    const [size, away] = [0.9 + random() * 0.9, FENCE + 2 + random() * 4.5];
    add(leaves(size, 0.8), greens[i % 4], { x: Math.sin(turn) * away, z: Math.cos(turn) * away }, 0, size * 0.55);
  }
  for (const [degrees, away, size] of [[168, 15, 2.6], [214, 17, 3.1], [252, 14.5, 2.3], [128, 17, 2.8], [330, 18, 2.9], [70, 19, 3.2], [20, 20, 2.7]]) {
    const turn = (degrees * Math.PI) / 180;
    const spot = { x: Math.sin(turn) * away, z: Math.cos(turn) * away };
    add(new THREE.CylinderGeometry(0.22, 0.34, size * 1.3, 8).translate(0, size * 0.65, 0), BARK, spot);
    for (const [x, y, z, part] of [[0, 1.75, 0, 1], [0.6, 1.4, 0.2, 0.65], [-0.5, 1.5, -0.3, 0.7]]) {
      add(leaves(size * part, 0.85), greens[Math.floor(random() * 4)], { x: spot.x + x * size, z: spot.z + z * size }, 0, y * size);
    }
  }

  const petals = [0xfdf6ec, 0xf6c7cf, 0xf7e08c, 0xfdf6ec];
  for (let i = 0; i < 90; i++) {
    const turn = random() * Math.PI * 2;
    // By the fence, on both sides of it, out of the way of the feet.
    const away = i % 3 ? FENCE - 0.2 - random() * 0.9 : FENCE + 0.4 + random() * 1.6;
    const spot = { x: Math.sin(turn) * away, z: Math.cos(turn) * away };
    const tall = 0.28 + random() * 0.3;
    const [lean, spin] = [0.3 + random() * 0.4, random() * Math.PI * 2];
    add(new THREE.CylinderGeometry(0.012, 0.016, tall, 4, 1, true).translate(0, tall / 2, 0), 0x6a9444, spot);
    const flower = new THREE.CircleGeometry(0.11, 10);
    const position = flower.getAttribute('position');
    // Five petals: every second point of the rim is pulled in.
    for (let v = 2; v < position.count; v += 2) position.setXY(v, position.getX(v) * 0.6, position.getY(v) * 0.6);
    add(flower.rotateX(lean - Math.PI / 2), petals[i % 4], spot, spin, tall);
    add(new THREE.SphereGeometry(0.035, 6, 4), 0xeeb33b, spot, spin, tall + 0.012);
  }
}

/** Short strokes of green, repeated over the lawn. */
function createLawnTexture(anisotropy: number): THREE.Texture {
  const size = 512;
  const canvas = new OffscreenCanvas(size, size);
  const paint = canvas.getContext('2d')!;
  const random = seeded(3);
  paint.fillStyle = '#c3c8b0';
  paint.fillRect(0, 0, size, size);
  for (let i = 0; i < 9000; i++) {
    const [x, y, lean, length] = [random() * size, random() * size, (random() - 0.5) * 9, 7 + random() * 12];
    const light = 58 + random() * 34;
    paint.strokeStyle = `hsl(${70 + random() * 26} ${12 + random() * 14}% ${light}%)`;
    paint.lineWidth = 1 + random() * 1.4;
    // Drawn again across the edges, so that the pattern repeats without a seam.
    for (const dx of [0, -size]) {
      for (const dy of [0, size]) {
        paint.beginPath();
        paint.moveTo(x + dx, y + dy);
        paint.lineTo(x + dx + lean, y + dy - length);
        paint.stroke();
      }
    }
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.anisotropy = Math.min(4, anisotropy);
  return texture;
}

function createLawn(anisotropy: number): THREE.Mesh {
  const [other, worn] = [new THREE.Color(), new THREE.Color(0xb3a877)];
  return createGround(ringsAround(TRACK), createLawnTexture(anisotropy), 2.6, (grass, x, z, radius, turn) => {
    const patch = 0.5 + 0.25 * Math.sin(x * 0.9 + 1) * Math.sin(z * 0.8) + 0.25 * Math.sin(x * 0.37 - z * 0.51);
    grass.set(GRASS[0]).lerp(other.set(GRASS[patch > 0.5 ? 1 : 2]), Math.abs(patch - 0.5) * 1.6);
    // Where it runs its laps the grass is worn.
    grass.lerp(worn, 0.55 * (1 - smoothstep(0.1, 0.75, Math.abs(radius - TRACK) + 0.12 * Math.sin(turn * 9)))).multiplyScalar(1.55);
  });
}

/** Tufts of real blades. They stir in the wind and bend away from the animals. */
function createTufts(uniforms: { uTime: { value: number }; uPigs: { value: THREE.Vector2[] } }): THREE.InstancedMesh {
  const [positions, normals]: number[][] = [[], []];
  const random = seeded(11);
  for (let i = 0; i < 5; i++) {
    const [turn, out] = [(i / 5) * Math.PI * 2 + random(), 0.03 + random() * 0.05];
    const [x, z] = [Math.sin(turn) * out, Math.cos(turn) * out];
    const [wx, wz] = [Math.cos(turn) * 0.016, -Math.sin(turn) * 0.016];
    const tall = 0.65 + random() * 0.35;
    positions.push(x - wx, 0, z - wz, x + wx, 0, z + wz, x + Math.sin(turn) * 0.09, tall, z + Math.cos(turn) * 0.09);
    // Lit like the ground they grow from.
    normals.push(0, 1, 0, 0, 1, 0, 0, 1, 0);
  }
  const blade = new THREE.BufferGeometry();
  blade.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  blade.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));

  const material = new THREE.MeshLambertMaterial({ side: THREE.DoubleSide });
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nuniform float uTime;\nuniform vec2 uPigs[2];\nvarying float vTall;')
      // Both sides of a blade face the sky.
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        vTall = position.y;`)
      .replace('#include <project_vertex>', `
        vec4 blade = instanceMatrix * vec4(transformed, 1.0);
        float bent = position.y * position.y;
        blade.xz += bent * 0.05 * vec2(sin(uTime * 1.7 + blade.x * 0.9 + blade.z * 0.4), cos(uTime * 1.3 + blade.z * 0.8));
        for (int i = 0; i < 2; i++) {
          vec2 away = blade.xz - uPigs[i];
          float pushed = 1.0 - smoothstep(0.55, 1.15, length(away));
          blade.xz += normalize(away + 0.001) * pushed * bent * 0.18;
          blade.y *= 1.0 - 0.6 * pushed * bent;
        }
        vec4 mvPosition = viewMatrix * blade;
        gl_Position = projectionMatrix * mvPosition;`);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying float vTall;')
      .replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.rgb *= 0.62 + 0.6 * vTall;')
      .replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\nnormal = normalize(vNormal);');
  };

  const count = 7600;
  const tufts = new THREE.InstancedMesh(blade, material, count);
  const [one, colour] = [new THREE.Object3D(), new THREE.Color()];
  const busy = (x: number, z: number) => Math.hypot(x - HOUSE.x, z - HOUSE.z) < 1.6 || Math.hypot(x - HAY.x, z - HAY.z) < HAY.radius || Math.hypot(x - TUNNEL.x, z - TUNNEL.z) < 1 || pen.decks.some((deck) => Math.hypot(x - deck.x, z - deck.z) < deck.radius + 0.05) || pen.ramps.some(({ low, high }) => [0, 0.25, 0.5, 0.75].some((t) => Math.hypot(low.x + (high.x - low.x) * t - x, low.z + (high.z - low.z) * t - z) < 0.75));
  for (let i = 0; i < count; ) {
    const [turn, away] = [random() * Math.PI * 2, (FENCE + 3) * Math.sqrt(random())];
    const [x, z] = [Math.sin(turn) * away, Math.cos(turn) * away];
    // Thin and short where it is walked on, thick and long by the fence.
    const wild = smoothstep(FENCE - 2.6, FENCE - 0.6, away);
    const trodden = 1 - smoothstep(0.3, 0.9, Math.abs(away - TRACK));
    if (busy(x, z) || random() < 0.25 * (1 - wild) + 0.7 * trodden) continue;
    const tall = (0.13 + 0.09 * random()) * (1 + 1.6 * wild * random());
    one.position.set(x, 0, z);
    one.rotation.y = random() * Math.PI * 2;
    one.scale.set(1.1, tall, 1.1);
    one.updateMatrix();
    tufts.setMatrixAt(i, one.matrix);
    colour.set(GRASS[Math.floor(random() * 3)]).offsetHSL(0, 0, 0.02 + random() * 0.08);
    tufts.setColorAt(i, colour);
    i++;
  }
  tufts.frustumCulled = false;
  tufts.receiveShadow = true;
  return tufts;
}

export const garden: Space = {
  name: 'Garden',
  pen,
  mood: {
    sky: 'linear-gradient(#a8d5ee, #e6f1e2 var(--horizon))',
    haze: 0xe6f1e2,
    fog: [13, 39],
    ambient: [0xfff6ea, 0x8a7f5e, 1.7],
    sun: [0xfff1dd, 1.9],
  },
  build(anisotropy) {
    const builder = createBuilder();
    for (const part of [addFence, addTunnel, addHouse, addHay, addBottle, addPlants]) part(builder);
    addLogs(builder, pen);
    // Where the animals are, for the grass.
    const uniforms = { uTime: { value: 0 }, uPigs: { value: [new THREE.Vector2(), new THREE.Vector2()] } };
    const seeThrough = createSeeThrough(
      new THREE.MeshLambertMaterial({ vertexColors: true }),
      `away > ${(FENCE + 0.9).toFixed(2)} || (away > ${(FENCE - 0.15).toFixed(2)} && vAt.y < 1.62)`,
    );
    const things = new THREE.Mesh(builder.build(), seeThrough.material);
    things.receiveShadow = true;
    // Two stumps of trees that must have been very old.
    const tiers = createTiers(pen, { legs: 'stump', side: 0x7d5f45, floor: [0xd8b483, 0xc49a68], plank: [0xc79a66, 0xa97c4e] });
    const tufts = createTufts(uniforms);
    const all = tufts.count;
    const shadows = createContactShadows([[TUNNEL, 4, 3.6, TUNNEL.turn], [HOUSE, 5.4, 5.4, HOUSE.turn], [HAY, 3.2, 3.2, 0], ...underTiers(pen)], pen, '20 34 12');
    return {
      objects: [createLawn(anisotropy), shadows, things, tiers.mesh, tufts],
      setGrass(amount) {
        tufts.count = Math.round(all * amount);
        tufts.visible = amount > 0;
      },
      update(dt, pig, camera, all) {
        uniforms.uTime.value += dt;
        uniforms.uPigs.value.forEach((spot, i) => spot.set(all[i].x, all[i].z));
        seeThrough.look(pig, camera);
        tiers.look(pig, camera);
      },
    };
  },
};
