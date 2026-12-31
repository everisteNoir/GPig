import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { roll, type Rolling } from '../behavior/ball';
import type { Pen, Stand } from '../behavior/pen';
import { TRAIN } from '../behavior/play';
import { painted } from '../character/accessories';
import { smoothstep } from '../character/math';

const ROWS = 18;

/** A blade of grass, as a ribbon that always shows its broad side. It is laid from one point to another by way of a third. */
function createRibbon(scene: THREE.Scene, wide: number, [from, to]: [number, number], pointed: [boolean, boolean]) {
  const position = new THREE.BufferAttribute(new Float32Array((ROWS + 1) * 6), 3);
  const [colours, normals, index]: number[][] = [[], [], []];
  const [root, tip, colour] = [new THREE.Color(from), new THREE.Color(to), new THREE.Color()];
  for (let row = 0; row <= ROWS; row++) {
    colour.copy(root).lerp(tip, row / ROWS);
    for (let side = 0; side < 2; side++) {
      colours.push(colour.r * (side ? 1 : 0.86), colour.g * (side ? 1 : 0.86), colour.b * (side ? 1 : 0.86));
      normals.push(0, 1, 0);
    }
    const v = row * 2;
    // Both ways round, as its back is lit like its front.
    if (row < ROWS) index.push(v, v + 1, v + 2, v + 1, v + 3, v + 2, v + 2, v + 1, v, v + 2, v + 3, v + 1);
  }
  const geometry = new THREE.BufferGeometry().setIndex(index);
  geometry.setAttribute('position', position);
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colours, 3));
  geometry.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  const mesh = new THREE.Mesh(geometry, new THREE.MeshLambertMaterial({ vertexColors: true }));
  mesh.castShadow = true;
  mesh.frustumCulled = false;
  mesh.visible = false;
  scene.add(mesh);
  const [at, along, side, look] = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
  return {
    mesh,
    lay(a: THREE.Vector3, middle: THREE.Vector3, b: THREE.Vector3, camera: THREE.Camera) {
      for (let row = 0; row <= ROWS; row++) {
        const t = row / ROWS;
        const [p, q, r] = [(1 - t) ** 2, 2 * t * (1 - t), t * t];
        at.set(0, 0, 0).addScaledVector(a, p).addScaledVector(middle, q).addScaledVector(b, r);
        along.copy(middle).sub(a).multiplyScalar(1 - t).addScaledVector(look.copy(b).sub(middle), t);
        side.crossVectors(along, look.copy(camera.position).sub(at)).normalize();
        const half = (wide / 2) * (pointed[0] ? smoothstep(-0.02, 0.25, t) : 1) * (pointed[1] ? 1 - smoothstep(0.55, 1.03, t) : 1);
        for (const [i, way] of [-1, 1].entries()) position.setXYZ(row * 2 + i, at.x + side.x * half * way, at.y + side.y * half * way, at.z + side.z * half * way);
      }
      position.needsUpdate = true;
    },
  };
}

/** The long blade of grass that they pull at. Whoever has won it drags it along by one end. */
export function createBlade(scene: THREE.Scene) {
  const ribbon = createRibbon(scene, 0.11, [0x8ccb3f, 0xb4e066], [true, true]);
  const LONG = 1.5;
  /** How much of it there is between two mouths. */
  const TAUT = 0.66;
  const BITTEN = 0.17;
  const [end, speed, middle, pull] = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
  /** Call every frame with the mouths that hold it. `left` is how much of it there still is. */
  return (dt: number, mouths: THREE.Vector3[], left: number, camera: THREE.Camera, time: number) => {
    ribbon.mesh.visible = mouths.length > 0 && left > 0.03;
    if (!ribbon.mesh.visible) return;
    const [mouth, other] = mouths;
    if (other) {
      // Slack hangs down; pulled tight, it hums.
      const slack = Math.max(0, TAUT - mouth.distanceTo(other));
      middle.copy(mouth).lerp(other, 0.5).y += -0.9 * slack + (slack ? 0 : 0.02 * Math.sin(time * 70));
      speed.copy(mouth).sub(other).multiplyScalar(3);
      end.copy(other);
    } else {
      const long = LONG * left;
      speed.y -= 12 * dt;
      speed.multiplyScalar(Math.exp(-3.2 * dt));
      end.addScaledVector(speed, dt);
      pull.copy(end).sub(mouth);
      if (pull.length() > long) {
        middle.copy(mouth).addScaledVector(pull.normalize(), long);
        // What the mouth drags it along by is kept as speed.
        if (dt > 0) speed.addScaledVector(middle.sub(end), Math.min(1 / dt, 12)).clampLength(0, 7);
        end.copy(mouth).addScaledVector(pull, long);
      }
      if (end.y < 0.03) [end.y, speed.y] = [0.03, 0];
      middle.copy(mouth).lerp(end, 0.5).y += 0.22 * left;
    }
    // Its ends are between their teeth.
    const start = mouth.clone().addScaledVector(pull.copy(middle).sub(mouth).normalize(), -BITTEN);
    ribbon.lay(start, middle, other ? end.addScaledVector(pull.copy(end).sub(middle).normalize(), BITTEN) : end, camera);
  };
}

/** The furry head of timothy grass, along +Z. */
function seedHead(): THREE.BufferGeometry {
  const bristles: THREE.BufferGeometry[] = [];
  for (let i = 0; i < 90; i++) {
    const [turn, along] = [i * 2.4, i / 90];
    const round = Math.sin(Math.PI * Math.min(1, 0.12 + 0.86 * along)) ** 0.5;
    const one = new THREE.ConeGeometry(0.017, 0.075, 4).translate(0, 0.03, 0).rotateX(0.75).translate(0, 0.036 * round, along * 0.36).rotateZ(turn);
    bristles.push(painted(one, i % 3 ? 0xa9b76a : 0xc9c98a));
  }
  return mergeGeometries(bristles);
}

/** A stalk of timothy grass that the user holds out by one end. */
export function createStalk(scene: THREE.Scene) {
  const stem = createRibbon(scene, 0.035, [0x7f9d45, 0x9cb558], [false, false]);
  const leaf = createRibbon(scene, 0.07, [0x6f9a3c, 0x93bb52], [false, true]);
  const head = new THREE.Mesh(seedHead(), new THREE.MeshLambertMaterial({ vertexColors: true }));
  head.castShadow = true;
  head.visible = false;
  scene.add(head);
  const [middle, a, b, c] = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
  /** Call every frame: from the `hand` to the `tip`, or null when there is none. */
  return (hand: THREE.Vector3 | null, tip: THREE.Vector3, left: number, camera: THREE.Camera) => {
    const shown = hand !== null && left > 0.02;
    stem.mesh.visible = leaf.mesh.visible = head.visible = shown;
    if (!shown) return;
    middle.copy(hand).lerp(tip, 0.55).y += 0.3 * hand.distanceTo(tip);
    stem.lay(hand, middle, tip, camera);
    // One leaf grows out of the stem and bends down.
    a.copy(hand).lerp(middle, 0.5);
    b.copy(a).lerp(tip, 0.35).y += 0.3 * left;
    c.copy(a).lerp(tip, 0.75).y -= 0.12;
    leaf.lay(a, b, c, camera);
    // It is eaten from the tip.
    const size = smoothstep(0.35, 1, left);
    head.visible = size > 0.02;
    head.position.copy(tip);
    head.lookAt(b.copy(tip).multiplyScalar(2).sub(middle));
    head.scale.set(1, 1, Math.max(0.02, size));
    head.translateZ(-0.3 * size);
  };
}

/** How large the ball is. */
export const BALL = 0.42;
/** A ball with six stripes, so that it can be seen to roll. */
export function createBall(scene: THREE.Scene) {
  const stripes = [0xf0675a, 0xfff6e6, 0xf7c548, 0xfff6e6, 0x58a9c9, 0xfff6e6];
  const sphere = new THREE.SphereGeometry(BALL, 36, 24).toNonIndexed();
  const [position, colours, colour, at] = [sphere.getAttribute('position'), [] as number[], new THREE.Color(), new THREE.Vector3()];
  for (let v = 0; v < position.count; v += 3) {
    at.set(0, 0, 0);
    for (let i = 0; i < 3; i++) at.x += position.getX(v + i), at.y += position.getY(v + i), at.z += position.getZ(v + i);
    const part = Math.floor(((Math.atan2(at.x, at.z) / Math.PI + 1) * 3) % 6);
    colour.set(Math.abs(at.y) / 3 > BALL * 0.93 ? 0xfff6e6 : stripes[part]);
    for (let i = 0; i < 3; i++) colours.push(colour.r, colour.g, colour.b);
  }
  sphere.setAttribute('color', new THREE.Float32BufferAttribute(colours, 3));
  const mesh = new THREE.Mesh(sphere, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.45 }));
  mesh.castShadow = mesh.receiveShadow = true;
  mesh.visible = false;
  scene.add(mesh);
  const [before, axis, turn] = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Quaternion()];
  let squash = 0;
  let falling = 0;
  /** Call every frame. Tells how hard it has just hit the floor, from 0 to 1. */
  return (dt: number, ball: Rolling | null): number => {
    mesh.visible = ball !== null;
    if (!ball) return 0;
    before.copy(mesh.position);
    mesh.position.set(ball.x, ball.y, ball.z);
    const [dx, dz] = [ball.x - before.x, ball.z - before.z];
    const moved = Math.hypot(dx, dz);
    if (moved > 1e-5 && moved < 1) mesh.quaternion.premultiply(turn.setFromAxisAngle(axis.set(dz / moved, 0, -dx / moved), moved / BALL));
    // It gives a little when it hits the floor.
    const hit = falling < -1.2 && ball.vy >= 0 ? Math.min(1, -falling / 7) : 0;
    squash = Math.max(squash, 0.25 * hit);
    falling = ball.vy;
    squash *= Math.exp(-14 * dt);
    mesh.scale.setScalar(1 - squash * 0.4);
    mesh.position.y -= squash * 0.3;
    return hit;
  };
}

const ORANGE = { radius: 0.21, flat: 0.8 };
const TALL = 2 * ORANGE.radius * ORANGE.flat * 0.96;
/** How deep the lowest one lies in the fur. */
const SUNK = 0.04;
/** Seconds it takes one to fall, and to be forgotten once it lies on the floor. */
const DROP = 0.36;
const LYING = 5;
const MOST = 28;

function mandarin(): THREE.BufferGeometry {
  const { radius, flat } = ORANGE;
  const peel = new THREE.SphereGeometry(radius, 20, 14);
  const position = peel.getAttribute('position');
  for (let v = 0; v < position.count; v++) {
    const [x, y, z] = [position.getX(v), position.getY(v), position.getZ(v)];
    // A dimple on top, where the stalk was.
    const out = Math.hypot(x, z) / radius;
    position.setY(v, y * flat * (1 - 0.16 * Math.exp(-(out * out) / 0.05)));
  }
  peel.computeVertexNormals();
  const leaf = new THREE.SphereGeometry(0.07, 8, 5).scale(1, 0.12, 0.45).translate(0.075, 0, 0).rotateZ(0.25).translate(0, radius * flat * 0.86, 0);
  const stalk = new THREE.CylinderGeometry(0.012, 0.016, 0.05, 5).translate(0, radius * flat * 0.88, 0);
  return mergeGeometries([painted(peel, 0xf58a1f), painted(leaf, 0x4f8c34), painted(stalk, 0x6b7a35)]);
}

interface Stack {
  /** The middle of every orange in it. */
  at: THREE.Vector3[];
  /** Seconds since one was let go of above it, if any. */
  dropping: number | null;
  /** How many it will put up with, and how long ago the last one came. */
  limit: number;
  since: number;
}
/** Oranges on their heads: one stack for each of them. */
export function createOranges(scene: THREE.Scene, heads: number) {
  const mesh = new THREE.InstancedMesh(mandarin(), new THREE.MeshPhongMaterial({ vertexColors: true, shininess: 25, specular: 0x33251a }), MOST);
  mesh.castShadow = mesh.receiveShadow = true;
  mesh.frustumCulled = false;
  mesh.count = 0;
  scene.add(mesh);
  const fresh = (): Stack => ({ at: [], dropping: null, limit: 4 + Math.floor(Math.random() * 5), since: 0 });
  const stacks = Array.from({ length: heads }, fresh);
  let loose: (Rolling & { age: number; turn: THREE.Quaternion })[] = [];
  const [up, spot, one, axis, spin] = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Object3D(), new THREE.Vector3(), new THREE.Quaternion()];

  return {
    /** How many lie on that head. */
    count: (head: number) => stacks[head].at.length,
    /** How high the highest stack is. */
    get height() {
      return TALL * Math.max(...stacks.map(({ at }) => at.length));
    },
    /** Lets go of one above that head, unless one is still falling. */
    drop(head: number): boolean {
      if (stacks[head].dropping !== null) return false;
      stacks[head].dropping = 0;
      return true;
    },
    clear() {
      stacks.forEach((_, i) => (stacks[i] = fresh()));
      loose = [];
      mesh.count = 0;
    },
    /**
     * Call every frame with the top of each head, and whether it `balances` what is on that. Tells which
     * heads an orange has just landed on, which of them have had enough, and how many oranges have hit the floor.
     */
    update(dt: number, crowns: THREE.Matrix4[], balances: boolean[], pen: Pen, bodies: Stand[]) {
      const [landed, enough]: number[][] = [[], []];
      let n = 0;
      const draw = (at: THREE.Vector3, turn: THREE.Quaternion, size = 1) => {
        if (n >= MOST) return;
        one.position.copy(at);
        one.quaternion.copy(turn);
        one.scale.setScalar(size);
        one.updateMatrix();
        mesh.setMatrixAt(n++, one.matrix);
      };
      stacks.forEach((stack, head) => {
        const crown = crowns[head];
        up.setFromMatrixColumn(crown, 1).normalize();
        spot.setFromMatrixPosition(crown).addScaledVector(up, -TALL / 2 - SUNK);
        one.quaternion.identity();
        spin.setFromUnitVectors(axis.set(0, 1, 0), up);
        stack.at.forEach((at, i) => {
          // Each sits on the one below it, and is a little late for every movement of that.
          spot.addScaledVector(up, TALL);
          const late = 1 - Math.exp((-26 / (1 + 0.45 * i)) * dt);
          at.x += (spot.x - at.x) * late;
          at.z += (spot.z - at.z) * late;
          at.y = spot.y;
          spot.copy(at);
          if (balances[head]) draw(at, spin);
        });
        stack.since += dt;
        if (stack.at.length && !balances[head]) {
          // Off they go.
          stack.at.forEach((at, i) => {
            const [turn, speed] = [i * 2.4 + Math.random(), 1.6 + Math.random() * 1.8];
            loose.push({ x: at.x, y: at.y, z: at.z, vx: Math.sin(turn) * speed, vy: 1 + Math.random() * 2, vz: Math.cos(turn) * speed, radius: ORANGE.radius * 0.85, age: 0, turn: new THREE.Quaternion() });
          });
          stacks[head] = { ...fresh(), dropping: stack.dropping };
        } else if (stack.dropping === null && stack.at.length && (stack.at.length > stack.limit ? stack.since > 0.9 : stack.since > 14)) enough.push(head);
        if (stack.dropping === null) return;
        stack.dropping += dt;
        spot.addScaledVector(up, TALL);
        if (stack.dropping >= DROP) {
          stacks[head].at.push(spot.clone());
          Object.assign(stacks[head], { dropping: null, since: 0 });
          landed.push(head);
          draw(spot, spin);
        } else draw(spot.setY(spot.y + 1.3 * (1 - (stack.dropping / DROP) ** 2)), spin);
      });
      loose = loose.filter((orange) => (orange.age += dt) < LYING);
      let dropped = 0;
      for (const orange of loose) {
        const { x, z, vy } = orange;
        roll(orange, dt, pen, bodies);
        if (vy < -1.2 && orange.vy >= 0) dropped++;
        const [dx, dz] = [orange.x - x, orange.z - z];
        const moved = Math.hypot(dx, dz);
        if (moved > 1e-5) orange.turn.premultiply(spin.setFromAxisAngle(axis.set(dz / moved, 0, -dx / moved), moved / orange.radius));
        draw(spot.set(orange.x, orange.y, orange.z), orange.turn, 1 - smoothstep(LYING - 0.6, LYING, orange.age));
      }
      mesh.count = n;
      mesh.instanceMatrix.needsUpdate = true;
      return { landed, enough, dropped };
    },
  };
}

const PUFFS = 12;
/** Seconds between two puffs, in time with the noise they make, and how long each can be seen. */
const CHUFF = (TRAIN.toot / 14) * 2;
const DRIFT = 1.25;
/** A little cloud: a few discs in a heap, on top of the same ones a bit larger and darker. */
const cloud = () => {
  const heap = [[0, 0, 0.62], [-0.58, -0.16, 0.42], [0.58, -0.12, 0.46], [-0.24, 0.4, 0.44], [0.3, 0.36, 0.5]];
  return mergeGeometries([0x8a6f4e, 0xfffaf0].flatMap((colour, layer) => heap.map(([x, y, radius]) => painted(new THREE.CircleGeometry(radius + (layer ? 0 : 0.09), 20).translate(x, y, layer * 0.05), colour))));
};
/** The smoke of the train: flat puffs with a dark outline, as in a cartoon. */
export function createSmoke(scene: THREE.Scene) {
  const mesh = new THREE.InstancedMesh(cloud(), new THREE.MeshBasicMaterial({ vertexColors: true, fog: false }), PUFFS);
  mesh.frustumCulled = false;
  mesh.visible = false;
  scene.add(mesh);
  const puffs = Array.from({ length: PUFFS }, () => ({ at: new THREE.Vector3(), age: Infinity }));
  const [one, near] = [new THREE.Object3D(), new THREE.Vector3()];
  let next = 0;
  let last = 0;
  /** Call every frame with where the engine is and for how long it has been going, or null when there is none. */
  return (dt: number, engine: Stand | null, shown: number, camera: THREE.Camera) => {
    if (engine && Math.floor(shown / CHUFF) !== Math.floor(last / CHUFF)) {
      const { x, y = 0, z, heading } = engine;
      Object.assign(puffs[next++ % PUFFS], { age: 0 }).at.set(x + Math.sin(heading) * 0.75, y + 1.75, z + Math.cos(heading) * 0.75);
    }
    last = shown;
    mesh.visible = puffs.some(({ age }) => age < DRIFT);
    if (!mesh.visible) return;
    camera.getWorldDirection(near).negate();
    puffs.forEach((puff, i) => {
      puff.age += dt;
      const f = Math.min(1, puff.age / DRIFT);
      puff.at.y += 0.9 * dt * (1 - 0.5 * f);
      one.position.copy(puff.at).addScaledVector(near, i * 0.004);
      one.quaternion.copy(camera.quaternion);
      one.scale.setScalar(Math.max(1e-4, (0.1 + 0.2 * Math.sqrt(f)) * (1 - smoothstep(0.65, 1, f))));
      one.updateMatrix();
      mesh.setMatrixAt(i, one.matrix);
    });
    mesh.instanceMatrix.needsUpdate = true;
  };
}
