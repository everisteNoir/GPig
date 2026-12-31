import * as THREE from 'three';
import type { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { roll, type Rolling } from '../behavior/ball';
import type { createHerd } from '../behavior/herd';
import type { Pen } from '../behavior/pen';
import type { Stalk } from '../behavior/play';
import type { Pet } from '../pet';
import type { Cue } from '../sound/cues';
import { BALL, createBall, createOranges, createStalk } from '../scene/toys';

/** What the user can take out to play with, and what to do with it. */
export const TOYS = {
  stalk: { title: 'Dangle some grass', hint: 'Move the grass around and they follow. Hold it up high to make them beg.' },
  ball: { title: 'Throw a ball', hint: 'Grab the ball, then flick it.' },
  oranges: { title: 'Stack oranges', hint: 'Tap a guinea pig to put an orange on its head.' },
};
export type ToyName = keyof typeof TOYS;

/** Seconds until there is a new stalk. */
const REGROW = 1.1;
/** Between which heights the tip of the stalk can be. */
const LOWEST = 0.16;
const HIGHEST = 2.75;
/** Within this distance of the middle of a guinea pig the stalk is held over it, and not somewhere behind it. */
const OVER = 2.6;
/** A finger hides what is under it, so the tip is this much of the height of the window above it. */
const FINGER = 0.18;
/** How far in front of a guinea pig the stalk stays, so that it can be seen. */
const CLEAR = 0.3;
const FASTEST = 9;

interface Toybox {
  element: HTMLElement;
  camera: THREE.Camera;
  controls: OrbitControls;
  scene: THREE.Scene;
  pets: Pet[];
  herd: ReturnType<typeof createHerd>;
  pen: () => Pen;
  /** The number of the only one that is meant, if it is not for both of them. */
  only: () => number | undefined;
  /** Called with what is taken out, or null once it is put away. */
  taken: (name: ToyName | null) => void;
}

/** Toys that the user moves with the mouse or a finger. Set this up before petting: whatever it takes hold of is not for petting. */
export function createToybox({ element, camera, controls, scene, pets, herd, pen, only, taken }: Toybox) {
  const [showStalk, showBall, oranges] = [createStalk(scene), createBall(scene), createOranges(scene, pets.length)];
  let name: ToyName | null = null;

  // Where the pointer is in the window, from -1 to 1, and the ray that goes through it.
  const pointer = new THREE.Vector2(0.25, 0.05);
  const ray = new THREE.Raycaster();
  const aim = (event: PointerEvent) => {
    const box = element.getBoundingClientRect();
    const lift = name === 'stalk' && event.pointerType === 'touch' ? FINGER : 0;
    pointer.set(((event.clientX - box.left) / box.width) * 2 - 1, 1 - ((event.clientY - box.top) / box.height) * 2 + lift);
    ray.setFromCamera(pointer, camera);
  };
  const [plane, forward, right, hand, tip, held, spot] = [new THREE.Plane(), new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
  /** The upright plane through a place that faces the viewer. */
  const upright = (at: THREE.Vector3) => plane.setFromNormalAndCoplanarPoint(camera.getWorldDirection(forward).setY(0).normalize(), at);

  const stalk: Stalk = { kind: 'stalk', at: { x: 0, y: 1, z: 0 }, left: 1 };
  let depth = 0;
  let gone = 0;
  const lag = new THREE.Vector3();
  const bulk = new THREE.Sphere(new THREE.Vector3(), 1.1);

  const ball: Rolling = { x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, radius: BALL };
  /** The pointer that holds the ball, and where the ball has been lately. */
  let grip: { id: number; at: THREE.Vector3; trail: { at: THREE.Vector3; time: number }[] } | null = null;
  /** How fast it was a moment ago. */
  let pace = 0;
  const overBall = (more: number) => name === 'ball' && ray.ray.distanceToPoint(spot.set(ball.x, ball.y, ball.z)) < BALL * more;

  element.addEventListener(
    'pointerdown',
    (event) => {
      if (!name || !event.isPrimary || event.button !== 0) return;
      const mouse = event.pointerType === 'mouse';
      aim(event);
      if (name === 'ball' && overBall(mouse ? 1.3 : 2)) {
        grip = { id: event.pointerId, at: new THREE.Vector3(ball.x, ball.y, ball.z), trail: [] };
        // (The mouse can still turn the camera while it holds a stalk; a finger cannot do both.)
      } else if (name !== 'stalk' || mouse) return;
      element.setPointerCapture(event.pointerId);
      event.stopImmediatePropagation();
    },
    { capture: true },
  );
  element.addEventListener('pointermove', (event) => name && event.isPrimary && aim(event), { capture: true });
  const release = (event: PointerEvent) => {
    if (event.pointerId !== grip?.id) return;
    const { trail } = grip;
    grip = null;
    const [from, to] = [trail[0], trail[trail.length - 1]];
    const time = from && to ? (to.time - from.time) / 1000 : 0;
    if (event.type !== 'pointerup' || time < 0.01) return;
    // Up on the screen is away from the viewer, and into the air.
    const flung = to.at.clone().sub(from.at).divideScalar(time);
    camera.getWorldDirection(forward).setY(0).normalize();
    right.crossVectors(forward, camera.up);
    const [across, rise] = [flung.dot(right), flung.y];
    spot.set(0, 0, 0).addScaledVector(right, 0.8 * across).addScaledVector(forward, 0.8 * rise).clampLength(0, FASTEST);
    Object.assign(ball, { vx: spot.x, vy: Math.min(6, 0.35 * Math.abs(rise) + 0.12 * Math.abs(across)), vz: spot.z });
  };
  for (const type of ['pointerup', 'pointercancel', 'lostpointercapture'] as const) element.addEventListener(type, release);

  function moveStalk(dt: number) {
    ray.setFromCamera(pointer, camera);
    const { origin, direction } = ray.ray;
    // Over the back of whoever is nearest, or else where it would touch the ground.
    const near = pets.filter((_, i) => only() === undefined || only() === i).map(({ place: { x, y = 0, z } }) => {
      const at = new THREE.Vector3(x, y, z);
      const hit = ray.ray.intersectPlane(upright(at), new THREE.Vector3());
      return hit ? { at, hit, aside: Math.hypot(hit.x - x, hit.z - z), up: hit.y - y } : null;
    }).filter((one) => one !== null).sort((a, b) => a.aside - b.aside)[0];
    let away = near ? near.hit.distanceTo(origin) : 8;
    const over = near && near.aside < OVER && near.up > 0.45 && near.up < HIGHEST + 0.6;
    if (!over && direction.y < -0.05) away = (0.75 - origin.y) / direction.y;
    away = Math.min(away, 26);
    // Never behind or inside of anybody.
    for (const { place: { x, y = 0, z, heading } } of pets) {
      for (const off of [-0.7, 0.7]) {
        bulk.center.set(x + Math.sin(heading) * off, y + 0.75, z + Math.cos(heading) * off);
        if (ray.ray.intersectSphere(bulk, spot)) away = Math.min(away, spot.distanceTo(origin) - CLEAR);
      }
    }
    depth = depth ? depth + (away - depth) * (1 - Math.exp(-9 * dt)) : away;
    spot.copy(origin).addScaledVector(direction, depth);
    // Not over the fence.
    const [out, most] = [Math.hypot(spot.x, spot.z), pen().roam + 0.8];
    if (out > most) spot.set((spot.x / out) * most, spot.y, (spot.z / out) * most);
    // The tip swings after the pointer.
    if (dt > 0) lag.addScaledVector(spot.sub(tip).multiplyScalar(240), dt).multiplyScalar(Math.exp(-17 * dt)).clampLength(0, 40);
    tip.addScaledVector(lag, dt);
    tip.y = Math.max(LOWEST, Math.min(HIGHEST + 0.4, tip.y));
    Object.assign(stalk.at, { x: tip.x, y: tip.y, z: tip.z });
  }

  function moveBall(dt: number, now: number) {
    if (!grip) return roll(ball, dt, pen(), pets.map(({ place }) => place));
    ray.setFromCamera(pointer, camera);
    const hit = ray.ray.intersectPlane(upright(grip.at), spot);
    if (hit) Object.assign(ball, { x: hit.x, y: Math.max(BALL, Math.min(4, hit.y)), z: hit.z });
    const [out, most] = [Math.hypot(ball.x, ball.z), pen().roam];
    if (out > most) Object.assign(ball, { x: (ball.x / out) * most, z: (ball.z / out) * most });
    Object.assign(ball, { vx: 0, vy: 0, vz: 0, lain: 0 });
    grip.trail.push({ at: new THREE.Vector3(ball.x, hit?.y ?? ball.y, ball.z), time: now });
    // Only the last bit of the movement counts.
    while (now - grip.trail[0].time > 90) grip.trail.shift();
  }

  const crowns = pets.map(() => new THREE.Matrix4());
  /** Those that get an orange as soon as they hold still. */
  const wanted = new Set<number>();
  const stack = (dt: number, balances: boolean[]) => {
    pets.forEach(({ pig }, i) => pig.crown(crowns[i]));
    return oranges.update(dt, crowns, balances, pen(), pets.map(({ place }) => place));
  };
  return {
    get name() {
      return name;
    },
    /** The ball, while it is there. */
    get ball() {
      return name === 'ball' ? ball : null;
    },
    /** How high the oranges are stacked. */
    get stack() {
      return oranges.height;
    },
    /** Whether something is in the hand, for which the camera had better hold still. */
    get held() {
      return name === 'stalk' || grip !== null;
    },
    /** Takes out one of them, near `chosen`, or puts away the one that is there. */
    take(next: ToyName | null, chosen = pets[0]) {
      name = next;
      grip = null;
      controls.enabled = true;
      element.style.cursor = '';
      oranges.clear();
      wanted.clear();
      const { x, z } = chosen.place;
      camera.getWorldDirection(forward).setY(0).normalize();
      if (name === 'stalk') {
        Object.assign(stalk, { left: 1 });
        [depth, gone] = [0, 0];
        tip.set(x, 1.6, z).addScaledVector(forward, -2);
        lag.set(0, 0, 0);
      }
      // It comes down between the guinea pig and the viewer.
      if (name === 'ball') Object.assign(ball, { x: x - forward.x * 2.2, y: 3.2, z: z - forward.z * 2.2, vx: 0, vy: 0, vz: 0, lain: 0 });
      if (!name || name === 'oranges') herd.tempt(null);
      taken(name);
    },
    /** Puts an orange on the head of `pet`, once that holds still for it. */
    crown: (pet: Pet) => void wanted.add(pets.indexOf(pet)),
    /** Call every frame instead of `update` while they pose for a picture, with the oranges still on their heads. */
    pose: (dt: number) => void stack(dt, pets.map(() => true)),
    /** Call every frame, once they have been moved. `doing` is what each of them does. Tells what can be heard. */
    update(dt: number, now: number, doing: string[]): Cue[] {
      const cues: Cue[] = [];
      if (name === 'stalk') {
        moveStalk(dt);
        gone = stalk.left > 0 || doing.some((one) => one === 'tug' || one === 'carry') ? 0 : gone + dt;
        if (gone > REGROW) stalk.left = 1;
        herd.tempt(stalk, only());
        element.style.cursor = 'none';
      }
      if (name === 'ball') {
        // It has been nudged, or thrown.
        if (Math.hypot(ball.vx, ball.vz) > pace + 1.5) cues.push({ sound: 'bounce', volume: 0.6 });
        moveBall(dt, now);
        pace = Math.hypot(ball.vx, ball.vz);
        herd.tempt({ kind: 'ball', at: ball }, only());
        ray.setFromCamera(pointer, camera);
        if (grip) element.style.cursor = 'grabbing';
        else if (overBall(1.3)) element.style.cursor = 'grab';
      }
      // Whoever has got hold of it has the tip between its teeth. The viewer holds it by the other end.
      const biter = name === 'stalk' ? pets.find(({ behavior }) => behavior.holding) : undefined;
      const end = biter ? biter.pig.mouth(held) : tip;
      camera.getWorldDirection(forward).setY(0).normalize();
      hand.copy(end).addScaledVector(right.crossVectors(forward, camera.up), 0.65).addScaledVector(forward, -1).y = Math.max(0.35, end.y - 0.45);
      showStalk(name === 'stalk' ? hand : null, end, stalk.left, camera);
      const bounce = showBall(dt, name === 'ball' ? ball : null);
      if (bounce) cues.push({ sound: 'bounce', volume: bounce });
      for (const i of wanted) if (pets[i].behavior.balance(oranges.count(i)) && oranges.drop(i)) wanted.delete(i);
      const { landed, enough, dropped } = stack(dt, doing.map((one) => one === 'balance'));
      for (const i of landed) {
        pets[i].behavior.balance(oranges.count(i));
        // A little higher each time.
        cues.push({ sound: 'plop', volume: 1, pitch: 2 ** (oranges.count(i) / 7) });
      }
      for (const i of enough) pets[i].behavior.play('shake');
      if (dropped) cues.push({ sound: 'plop', volume: 0.7, pitch: 0.8 });
      return cues;
    },
  };
}
