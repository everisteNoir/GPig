import * as THREE from 'three';
import { createPen, polar, type Pen, type Spot } from '../behavior/pen';
import { createRubberDuck } from '../character/accessories';
import { smoothstep } from '../character/math';
import { addLogs, box, createBuilder, createContactShadows, createGlow, createGround, createSeeThrough, createTiers, ringsAround, seeded, underTiers, type Builder, type Patch } from './build';
import type { Space } from './space';

/** The sea lies in this direction, and the water's edge is this far from the middle. */
const SEA = 219;
const SHORE = 11.4;
/** The sun is about to go down over it, and has been for as long as anybody can remember. */
const SUN = { at: 205, up: 6 };
const HAZE = 0xffdfc6;

const MACHINE = { at: 181, away: 11 };
const CASTLE = { at: 78, away: 9.2 };
const BALL = { at: 128, away: 9 };

const pen = createPen({
  roam: 10,
  track: 6.2,
  gaps: [45, 165, 285],
  logs: [{ at: 105, kind: 'drift' }, { at: 225, kind: 'noodle' }, { at: 345, kind: 'drift' }],
  // In the shade under the highest platform.
  house: { at: 250, away: 10.2 },
  solids: [{ ...MACHINE, radius: 0.9 }, { ...CASTLE, radius: 1.05 }, { ...BALL, radius: 0.55 }],
  tiers: {
    foot: { at: 4.5, away: 9.9 },
    decks: [{ at: 335, away: 9.8, radius: 2.2, height: 0.9 }, { at: 293, away: 9.8, radius: 2.2, height: 1.8 }, { at: 250, away: 10.2, radius: 2.6, height: 2.7 }],
  },
});
const { house: SHADE } = pen as { [K in keyof Pen]: NonNullable<Pen[K]> };

const [OUT, ALONG] = [polar(SEA, 1), polar(SEA - 90, 1)];
/** A place seen from the beach: `out` towards the sea, `along` to the right of that. */
const facing = (out: number, along: number): Spot => ({ x: OUT.x * out + ALONG.x * along, z: OUT.z * out + ALONG.z * along });
const seaward = ({ x, z }: Spot) => x * OUT.x + z * OUT.z;

/** A towel to start the day on, a sand castle and a ball. Whoever left them is not coming back. */
function addThings({ add }: Builder) {
  const stripes = [0xf2a48f, 0xfbf1e2, 0xf6cf9a, 0xfbf1e2, 0x9ccfc8, 0xfbf1e2, 0xf2a48f];
  stripes.forEach((paint, i) => add(box(3.4, 0.03, 0.72, 0, 0.015, (i - 3) * 0.72), paint, { x: 0, z: 0 }, 0.75, 0, 0));

  const castle = polar(CASTLE.at, CASTLE.away);
  const sand = 0xe2bd8d;
  add(new THREE.CylinderGeometry(0.72, 0.98, 0.42, 20).translate(0, 0.21, 0), sand, castle);
  for (const [x, z, wide, tall] of [[0, 0, 0.34, 1.15], [0.55, 0.35, 0.22, 0.75], [-0.55, 0.35, 0.22, 0.75], [0.5, -0.45, 0.22, 0.75], [-0.5, -0.45, 0.22, 0.75]]) {
    add(new THREE.CylinderGeometry(wide * 0.88, wide, tall, 14).translate(x, tall / 2, z), sand, castle, castle.turn);
    for (let i = 0; i < 6; i++) add(box(wide * 0.36, 0.1, 0.09, 0, tall + 0.05, wide * 0.78).rotateY((i / 6) * Math.PI * 2).translate(x, 0, z), sand, castle, castle.turn);
  }
  add(new THREE.CylinderGeometry(0.014, 0.014, 0.6, 5).translate(0, 1.45, 0), 0x9a7450, castle, castle.turn);
  add(new THREE.ConeGeometry(0.13, 0.36, 3).rotateZ(-Math.PI / 2).scale(1, 1, 0.15).translate(0.19, 1.62, 0), 0xf08a72, castle, castle.turn);

  const ball = polar(BALL.at, BALL.away);
  [0xf08a72, 0xfaf6ec, 0x7dbfc6, 0xfaf6ec, 0xf5cf7a, 0xfaf6ec].forEach((paint, i) =>
    add(new THREE.SphereGeometry(0.55, 6, 18, (i / 6) * Math.PI * 2, Math.PI / 3).rotateZ(0.5).rotateX(0.4), paint, ball, 0, 0.55, 0.15),
  );
}

/** Sunshades and loungers, all the same, on and on in both directions. */
function addSunshades({ add }: Builder) {
  for (const side of [-1, 1]) {
    for (let i = 0; i < 9; i++) {
      const [spot, turn] = [facing(5.5, side * (15.5 + i * 5.5)), OUT.turn];
      add(new THREE.CylinderGeometry(0.05, 0.05, 3.1, 6).translate(0, 1.55, 0), 0xf7efe2, spot);
      for (let part = 0; part < 8; part++) add(new THREE.ConeGeometry(1.75, 0.75, 1, 1, true, (part / 8) * Math.PI * 2, Math.PI / 4).translate(0, 2.95, 0), part % 2 ? 0xfbf3e6 : 0xf3a994, spot, 0, 0, 0);
      const bed = facing(5.5, side * (15.5 + i * 5.5) + 1.3);
      add(box(0.95, 0.12, 1.7, 0, 0.38, 0.3), 0xfbf3e6, bed, turn);
      add(box(0.95, 0.12, 1, 0, 0, -0.45).rotateX(0.7).translate(0, 0.42, -0.55), 0xfbf3e6, bed, turn);
      for (const [x, z] of [[-0.4, 1], [0.4, 1], [-0.4, -0.5], [0.4, -0.5]]) add(box(0.07, 0.36, 0.07, x, 0.18, z), 0xd8c3a5, bed, turn);
    }
  }
}

/** Poles with a wire, wading out to nowhere, and a swing that somebody has put where the sea is. */
function addSeaThings({ add }: Builder) {
  const wood = 0x8d7768;
  const poles = Array.from({ length: 9 }, (_, i) => facing(14 + i * 6.5, 9 + i * 0.8));
  const turn = Math.atan2(poles[1].x - poles[0].x, poles[1].z - poles[0].z);
  poles.forEach((spot, i) => {
    add(new THREE.CylinderGeometry(0.09, 0.13, 6.4, 7).translate(0, 3.1, 0), wood, spot);
    add(box(1.7, 0.12, 0.12, 0, 5.7, 0), wood, spot, turn);
    const next = poles[i + 1];
    if (!next) return;
    for (const side of [-0.75, 0.75]) {
      const across = { x: Math.cos(turn) * side, z: -Math.sin(turn) * side };
      const wire = new THREE.QuadraticBezierCurve3(new THREE.Vector3(spot.x + across.x, 5.8, spot.z + across.z), new THREE.Vector3((spot.x + next.x) / 2 + across.x, 4.7, (spot.z + next.z) / 2 + across.z), new THREE.Vector3(next.x + across.x, 5.8, next.z + across.z));
      add(new THREE.TubeGeometry(wire, 10, 0.022, 4), 0x75645c);
    }
  });

  const swing = facing(17.5, 3.8);
  const [frame, way] = [0xf4ece0, OUT.turn + 0.35];
  for (const side of [-1, 1]) for (const lean of [-1, 1]) add(new THREE.CylinderGeometry(0.06, 0.06, 3.5, 6).translate(0, -1.75, 0).rotateX(lean * 0.3).translate(side * 1.3, 3.3, 0), frame, swing, way);
  add(new THREE.CylinderGeometry(0.06, 0.06, 2.8, 6).rotateZ(Math.PI / 2).translate(0, 3.3, 0), frame, swing, way);
  const seat = (shape: THREE.BufferGeometry, paint: number) => add(shape.translate(0, -3.3, 0).rotateX(0.12).translate(0, 3.3, 0), paint, swing, way, 0, 0);
  seat(box(0.75, 0.07, 0.34, 0, 0.75, 0), 0xf08a72);
  for (const side of [-0.33, 0.33]) seat(new THREE.CylinderGeometry(0.018, 0.018, 2.55, 4).translate(side, 2.03, 0), 0x9c8f86);
}

/** Dunes with a little grass on them, on the side of the land. */
function addDunes({ add, random }: Builder) {
  for (let i = 0; i < 22; i++) {
    const spot = facing(-15 - 15 * random(), (i - 10.5) * 5.2 + 2 * random());
    const [wide, tall] = [5 + 3 * random(), 1 + 1.5 * random()];
    add(new THREE.SphereGeometry(1, 18, 7, 0, Math.PI * 2, 0, Math.PI / 2).scale(wide, tall, wide * 0.6), 0xf0d6b2, spot, OUT.turn + 0.5 * (random() - 0.5), -0.05, 0);
    for (let k = 0; k < 9; k++) {
      const at = { x: spot.x + (random() - 0.5) * 3, z: spot.z + (random() - 0.5) * 3 };
      add(new THREE.ConeGeometry(0.05, 0.9, 3).translate(0, 0.45, 0).rotateX((random() - 0.5) * 0.9), 0xa9b184, at, random() * 6, tall * 0.85, 0);
    }
  }
}

/** What is up on the platforms and under them: a thatched roof, a rope along the edge, and mats that keep the shade in. */
function addHut({ add, random }: Builder) {
  const straw = [0xdcbc84, 0xcda86d];
  const top = pen.decks[pen.decks.length - 1];
  for (let i = 0; i < 4; i++) add(new THREE.CylinderGeometry(0.07, 0.08, 2.5, 8).translate(0, 1.25, top.radius - 0.2), 0x9b7a59, top, top.turn + ((i + 0.5) / 4) * Math.PI * 2, top.y, 0);
  for (const [wide, tall, y] of [[3.15, 1.15, 2.3], [2.3, 1, 2.85], [1.35, 0.95, 3.4]]) {
    const roof = new THREE.ConeGeometry(wide, tall, 40, 1, true).translate(0, y + tall / 2, 0);
    const position = roof.getAttribute('position');
    // A ragged edge.
    for (let v = 0; v < position.count; v++) if (position.getY(v) < y + 0.01) position.setY(v, y - 0.16 * random());
    add(roof, straw[wide > 2 && wide < 3 ? 1 : 0], top, 0, top.y, 0);
  }

  // Knee-high posts with a rope between them, all along the outside.
  for (const { x, z, turn, radius, y } of pen.decks) {
    const posts = Array.from({ length: 6 }, (_, i) => turn + (i / 5 - 0.5) * 1.9).map((way) => new THREE.Vector3(x + Math.sin(way) * (radius - 0.12), y, z + Math.cos(way) * (radius - 0.12)));
    posts.forEach((post, i) => {
      add(new THREE.CylinderGeometry(0.055, 0.065, 0.75, 7).translate(0, 0.375, 0), 0xb39270, post, 0, y, 0);
      const next = posts[i + 1];
      if (!next) return;
      const sag = post.clone().lerp(next, 0.5).setY(y + 0.42);
      add(new THREE.TubeGeometry(new THREE.QuadraticBezierCurve3(post.clone().setY(y + 0.68), sag, next.clone().setY(y + 0.68)), 6, 0.03, 5), 0xe8d6b5, undefined, 0, 0, 0);
    });
  }

  const [slats, wrap] = [34, 3.7];
  for (let i = 0; i < slats; i++) add(box(0.25, 2.45, 0.05, 0, 1.22, 2.15), straw[i % 2], SHADE, SHADE.turn + (i / (slats - 1) - 0.5) * wrap);
  add(new THREE.CylinderGeometry(1.7, 1.75, 0.06, 32).translate(0, 0.03, 0), 0xf3dfba, SHADE, 0, 0, 0);
}

function createSandTexture(): THREE.Texture {
  const size = 256;
  const canvas = new OffscreenCanvas(size, size);
  const paint = canvas.getContext('2d')!;
  const random = seeded(11);
  paint.fillStyle = '#f7f1ea';
  paint.fillRect(0, 0, size, size);
  for (let i = 0; i < 6500; i++) {
    paint.fillStyle = `hsl(${28 + random() * 14} 30% ${86 + random() * 13}%)`;
    paint.fillRect(random() * size, random() * size, 1 + random() * 1.4, 1 + random() * 1.4);
  }
  return new THREE.CanvasTexture(canvas);
}

function createSand(): THREE.Mesh {
  const [shade, trodden, wet] = [new THREE.Color(0xe4ccab), new THREE.Color(0xd9be9b), new THREE.Color(0xb7987c)];
  return createGround(ringsAround(pen.track), createSandTexture(), 3, (colour, x, z, radius, turn) => {
    colour.set(0xf5e4c9).lerp(shade, 0.4 + 0.3 * Math.sin(x * 0.5 + 1) * Math.sin(z * 0.45) + 0.2 * Math.sin(x * 0.21 - z * 0.33));
    colour.lerp(trodden, 0.7 * (1 - smoothstep(0.1, 0.8, Math.abs(radius - pen.track) + 0.14 * Math.sin(turn * 11))));
    colour.lerp(wet, 0.75 * smoothstep(SHORE - 2.4, SHORE - 0.4, seaward({ x, z })));
  });
}

/** A calm sea that comes and goes at the edge. It mirrors the sky, and the low sun glitters on it. */
function createSea(uTime: { value: number }): THREE.Mesh {
  const sun = polar(SUN.at, 1);
  const material = new THREE.ShaderMaterial({
    uniforms: { uTime, uSun: { value: new THREE.Vector3(sun.x, Math.tan((SUN.up * Math.PI) / 180), sun.z).normalize() }, uOut: { value: new THREE.Vector2(OUT.x, OUT.z) }, uAlong: { value: new THREE.Vector2(ALONG.x, ALONG.z) } },
    transparent: true,
    depthWrite: false,
    vertexShader: 'varying vec3 vAt;\nvoid main() { vAt = (modelMatrix * vec4(position, 1.0)).xyz; gl_Position = projectionMatrix * viewMatrix * vec4(vAt, 1.0); }',
    fragmentShader: `
      uniform float uTime;
      uniform vec3 uSun;
      uniform vec2 uOut;
      uniform vec2 uAlong;
      varying vec3 vAt;
      const vec3 HORIZON = vec3(1.0, 0.875, 0.776);
      void main() {
        vec2 p = vec2(dot(vAt.xz, uOut), dot(vAt.xz, uAlong));
        float t = uTime;
        // How far out from where the water ends just now.
        float d = p.x - ${SHORE.toFixed(2)} - 0.25 * sin(p.y * 0.45 + t * 0.3) - 0.12 * sin(p.y * 1.3 - t * 0.4) + 0.55 * sin(t * 0.5 + p.y * 0.08);
        vec3 view = cameraPosition - vAt;
        float away = length(view);
        view /= away;
        float calm = 1.0 / (1.0 + 0.05 * away);
        vec2 ripple = vec2(sin(p.x * 2.1 + t * 1.1 + 1.4 * sin(p.y * 0.7 + 0.3 * t)) + 0.6 * sin(p.x * 4.7 - p.y * 2.9 + t * 1.9), sin(p.y * 1.6 - t * 0.7 + 1.2 * sin(p.x * 0.9)) + 0.6 * sin(p.y * 4.1 + p.x * 3.3 - t * 1.6));
        vec3 normal = normalize(vec3(0.0, 1.0, 0.0) + calm * 0.075 * (ripple.x * vec3(uOut.x, 0.0, uOut.y) + ripple.y * vec3(uAlong.x, 0.0, uAlong.y)));
        vec3 mirrored = reflect(-view, normal);
        vec3 sky = mix(HORIZON, mix(vec3(0.93, 0.74, 0.8), vec3(0.6, 0.7, 0.86), smoothstep(0.25, 0.8, mirrored.y)), smoothstep(0.02, 0.35, mirrored.y));
        vec3 water = mix(vec3(0.68, 0.88, 0.84), vec3(0.4, 0.68, 0.76), smoothstep(0.0, 11.0, d));
        water = mix(water, sky, 0.08 + 0.62 * pow(1.0 - max(dot(normal, view), 0.0), 4.0));
        float shine = max(dot(mirrored, uSun), 0.0);
        water += vec3(1.0, 0.8, 0.55) * (0.8 * pow(shine, 320.0) + 0.1 * pow(shine, 24.0));
        // Foam at the edge, and lines of it on their way there.
        float lace = 0.5 + 0.5 * sin(p.y * 5.0 + 2.0 * sin(p.x * 4.0 + t * 0.6)) * sin(p.x * 6.0 - t * 0.5 + 2.0 * sin(p.y * 2.3));
        float line = abs(fract(d * 0.3 + t * 0.06 + 0.06 * sin(p.y * 0.9)) - 0.5);
        float foam = smoothstep(0.42, 0.0, abs(d - 0.12)) * (0.55 + 0.45 * lace) + 0.6 * smoothstep(0.075, 0.0, line) * lace * smoothstep(0.2, 1.0, d) * (1.0 - smoothstep(2.0, 8.0, d));
        water = mix(water, vec3(1.0, 0.98, 0.95), clamp(foam, 0.0, 1.0));
        water = mix(water, HORIZON, smoothstep(22.0, 72.0, away));
        // The sand is dark and shiny where the water has just been.
        vec4 wet = vec4(mix(vec3(0.62, 0.45, 0.34), sky, 0.35), 0.45 * smoothstep(-1.5, -0.1, d));
        gl_FragColor = d < 0.0 ? wet : vec4(water, max(mix(0.5, 0.97, smoothstep(0.0, 3.5, d)), foam));
      }`,
  });
  const sea = new THREE.Mesh(new THREE.PlaneGeometry(180, 80).rotateX(-Math.PI / 2).translate(0, 0, -40 - (SHORE - 2.4)).rotateY(OUT.turn + Math.PI), material);
  sea.position.y = 0.03;
  sea.renderOrder = 1;
  return sea;
}

/** It hums, it glows, and it is always stocked. */
function createMachine() {
  const spot = polar(MACHINE.at, MACHINE.away);
  const canvas = new OffscreenCanvas(256, 480);
  const paint = canvas.getContext('2d')!;
  paint.fillStyle = '#f7fbff';
  paint.fillRect(0, 0, 256, 480);
  paint.fillStyle = '#ef7f6b';
  paint.fillRect(0, 0, 256, 84);
  paint.fillStyle = '#fffaf0';
  paint.font = 'bold 40px sans-serif';
  paint.textAlign = 'center';
  paint.fillText('COLD DRINKS', 128, 57, 230);
  const cans = ['#7dbfc6', '#f5cf7a', '#f3a994', '#a9c98a', '#c6b2dd', '#fbf3e6'];
  for (let i = 0; i < 18; i++) {
    const [x, y] = [18 + (i % 6) * 38, 108 + Math.floor(i / 6) * 88];
    paint.fillStyle = cans[(i * 5 + Math.floor(i / 6)) % 6];
    paint.beginPath();
    paint.roundRect(x, y, 29, 56, 7);
    paint.fill();
    paint.fillStyle = '#ffffff99';
    paint.fillRect(x + 5, y + 6, 5, 42);
    paint.fillStyle = '#c9d3dc';
    paint.fillRect(x, y + 62, 29, 7);
  }
  paint.fillStyle = '#49505c';
  paint.fillRect(28, 398, 200, 52);
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  const seeThrough = createSeeThrough(new THREE.MeshLambertMaterial({ color: 0, emissive: 0xffffff, map, emissiveMap: map }), 'false');
  const front = new THREE.Mesh(new THREE.PlaneGeometry(1.12, 2.1).rotateY(spot.turn + Math.PI).translate(spot.x - Math.sin(spot.turn) * 0.46, 1.17, spot.z - Math.cos(spot.turn) * 0.46), seeThrough.material);
  const light = new THREE.Mesh(new THREE.PlaneGeometry(4.6, 4.6).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial(createGlow(0xfff4e2, 0.5)));
  const lit = polar(MACHINE.at, MACHINE.away - 1.3);
  light.position.set(lit.x, 0.035, lit.z);
  light.renderOrder = 2;
  return { spot, front, light, look: seeThrough.look };
}

/** The sun, with the haze round it, and a few flat clouds. They go wherever the viewer goes. */
function createSky() {
  const far = 74;
  const group = new THREE.Group();
  const put = (material: THREE.SpriteMaterialParameters, at: number, up: number, wide: number, tall: number) => {
    const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ fog: false, depthWrite: false, transparent: true, toneMapped: false, ...material }));
    const { x, z } = polar(at, far);
    sprite.position.set(x, Math.tan((up * Math.PI) / 180) * far, z);
    sprite.scale.set(wide, tall, 1);
    group.add(sprite);
  };
  const soft = { ...createGlow(0xffffff, 1), blending: THREE.NormalBlending };
  for (const [at, up, wide, tall, colour, opacity] of [[232, 12, 46, 2.6, 0xfff0e6, 0.75], [196, 16.5, 34, 2, 0xffe3df, 0.6], [215, 8.6, 60, 1.5, 0xfff3e2, 0.7], [70, 11, 50, 3, 0xffeee8, 0.6], [330, 14, 44, 2.6, 0xffe9e4, 0.6], [130, 9, 40, 2, 0xfff0e6, 0.6]]) {
    put({ ...soft, color: colour, opacity }, at, up, wide, tall);
  }
  put({ ...soft, color: 0xffc793, opacity: 0.75 }, SUN.at, SUN.up, 44, 40);
  const canvas = new OffscreenCanvas(128, 128);
  const paint = canvas.getContext('2d')!;
  const fade = paint.createRadialGradient(64, 64, 52, 64, 64, 62);
  fade.addColorStop(0, '#fff7e4');
  fade.addColorStop(1, '#fff7e400');
  paint.fillStyle = fade;
  paint.fillRect(0, 0, 128, 128);
  const disc = new THREE.CanvasTexture(canvas);
  disc.colorSpace = THREE.SRGBColorSpace;
  put({ map: disc }, SUN.at, SUN.up, 8.4, 8.4);
  return group;
}

export const beach: Space = {
  name: 'Quiet beach',
  pen,
  mood: {
    sky: 'linear-gradient(#8fb0dc calc(var(--horizon) - 58%), #c9bbdc calc(var(--horizon) - 34%), #f3c3cb calc(var(--horizon) - 15%), #ffdfc6 var(--horizon))',
    haze: HAZE,
    fog: [9, 52],
    ambient: [0xfdf1f2, 0xe6cdb8, 2.15],
    sun: [0xffdcb8, 1.45],
    // From over the sea, though a good deal higher than it looks.
    from: [polar(SUN.at, 7).x, 8.5, polar(SUN.at, 7).z],
  },
  build() {
    const builder = createBuilder();
    for (const part of [addThings, addSunshades, addSeaThings, addDunes]) part(builder);
    addLogs(builder, pen);
    const machine = createMachine();
    builder.add(box(1.28, 2.4, 0.9, 0, 1.2, 0), 0xf6eee2, machine.spot, machine.spot.turn, 0, 0.15);
    const seeThrough = createSeeThrough(new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }), 'away > 12.5');
    const things = new THREE.Mesh(builder.build(), seeThrough.material);
    things.receiveShadow = true;
    const tiers = createTiers(pen, { legs: 'posts', side: 0xb89a7c, floor: [0xe0c19a, 0xd3b088], plank: [0xdcbb92, 0xb99368] }, addHut);

    const rubber = createSeeThrough(new THREE.MeshPhongMaterial({ vertexColors: true, shininess: 60, specular: 0x777766 }), 'false');
    const duck = new THREE.Mesh(createRubberDuck().geometry, rubber.material);
    duck.scale.setScalar(8);
    const float = facing(21, -1.5);

    const patches: Patch[] = [
      [machine.spot, 2.4, 2.2, machine.spot.turn],
      [polar(CASTLE.at, CASTLE.away), 2.7, 2.7, 0],
      [polar(BALL.at, BALL.away), 1.3, 1.3, 0],
      ...underTiers(pen),
    ];
    const uTime = { value: 0 };
    const sky = createSky();
    return {
      objects: [createSand(), createContactShadows(patches, pen, '116 78 58'), createSea(uTime), things, tiers.mesh, machine.front, machine.light, duck, sky],
      update(dt, pig, camera) {
        const time = (uTime.value += dt);
        // The duck drifts about, and always ends up looking at the guinea pig.
        const off = Math.atan2(pig.x - duck.position.x, pig.z - duck.position.z) - duck.rotation.y;
        duck.rotation.y += Math.atan2(Math.sin(off), Math.cos(off)) * (1 - Math.exp(-0.7 * dt));
        duck.position.set(float.x + 0.7 * Math.sin(time * 0.21), -0.35 + 0.07 * Math.sin(time * 1.1), float.z + 0.7 * Math.cos(time * 0.17));
        duck.rotation.z = 0.05 * Math.sin(time * 0.9);
        sky.position.copy(camera.position);
        for (const one of [seeThrough, tiers, machine, rubber]) one.look(pig, camera);
      },
    };
  },
};
