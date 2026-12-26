import * as THREE from 'three';
import type { createBehavior } from './behavior/behavior';
import { createFood } from './behavior/food';
import type { Stand } from './behavior/pen';
import { toShape } from './character/bodySettings';
import { BREEDS, type BreedName } from './character/breeds';
import { createBlinker } from './character/eyes';
import { createGuineaPig, type loadModel } from './character/loadGuineaPig';
import { REST_POSE, type Pose } from './character/rig';
import { createSprings } from './character/springs';
import { createReactions, type Touch } from './interaction/reactions';
import { createCues } from './sound/cues';
import type { Stance } from './photo/postures';
import { loadBody, loadCoat, loadOutfit } from './storage/settingsStore';

const STILL = new THREE.Vector3();
/** How far its face reaches from the middle of its head. */
const FACE = [-0.75, 0.75].flatMap((r) => [new THREE.Vector3(r, 0, 0), new THREE.Vector3(0, r, 0), new THREE.Vector3(0, 0, r)]);

/** One of the guinea pigs: how it looks, what it does by itself and how it answers to a touch. */
export function createPet(name: BreedName, model: Awaited<ReturnType<typeof loadModel>>, behavior: ReturnType<typeof createBehavior>, scene: THREE.Scene, index: number) {
  const breed = BREEDS[name];
  const [body, coat, outfit] = [loadBody(name), loadCoat(name), loadOutfit(name)];
  const pig = createGuineaPig(model, breed, toShape(body, breed.face));
  pig.wear(outfit);
  scene.add(pig.object);

  const blink = createBlinker();
  const react = createReactions();
  const spring = createSprings();
  // They do not all call in the same breath.
  const hear = createCues(index * 0.4);
  const showFood = createFood(scene);
  const mouth = new THREE.Vector3();
  let place: Stand = behavior.seen.place;
  /** What it was last doing, for a picture of that. */
  let last = { pose: REST_POSE, lids: 0, tilt: 0, meal: null as ReturnType<typeof behavior.update>['meal'], eating: false };

  return {
    name, pig, body, coat, outfit, behavior,
    voice: breed.voice,
    /** Call every frame. `extra` is added to its pose, for the debug panel. */
    update(dt: number, now: number, touch: Touch | null, camera: THREE.Camera, extra?: Pose & { blink: number }) {
      const viewer = Math.atan2(camera.position.x - place.x, camera.position.z - place.z);
      const { pose, blink: pleased, lean } = react(dt, touch);
      const idle = behavior.update(dt, touch !== null, viewer);
      for (const key of Object.keys(pose) as (keyof Pose)[]) pose[key] += idle.pose[key];
      const { cues, purr } = hear(dt, { behavior: idle.name, pose, meal: idle.meal, region: touch?.region });
      if (extra) for (const key of Object.keys(pose) as (keyof Pose)[]) pose[key] += extra[key];
      const { meal } = idle;
      const eating = meal !== null && (meal.tuft ? meal.tuft.left < 1 : meal.reach > 0);
      const lids = Math.max(extra ? extra.blink : blink(now + index * 900), pleased, idle.blink);
      last = { pose: { ...pose }, lids, tilt: idle.place.tilt, meal, eating };

      const moved = Math.hypot(idle.place.x - place.x, idle.place.z - place.z);
      // Further than a step means it has been taken to another space.
      const speed = dt > 0 && moved < 1.5 ? moved / dt : 0;
      place = idle.place;
      pig.place(place.x, place.z, place.heading, place.y, idle.place.tilt);
      spring(dt, pose);
      pig.setPose(pose);
      pig.flutter(dt, speed, pig.jiggle(dt), eating);
      pig.setEyes({ left: lids, right: lids, gaze: 0, wide: 0 });
      pig.feel(dt, touch?.at ?? null, lean);
      showFood(dt, idle.meal, pig.mouth(mouth), place.heading);
      return { ...idle, viewer, cues, purr };
    },
    /** Where it is, whatever it does for a picture. */
    get place() {
      return place;
    },
    /** What has to be in the picture when it is in a `stance` at `at`: all of it, or only its face when the camera is `close`. */
    outline(stance: Stance | null, at: Stand, close: boolean, step = 16): THREE.Vector3[] {
      const pose = stance ? { ...REST_POSE, ...stance.pose } : last.pose;
      const { x, y = 0, z, heading } = stance ? at : place;
      pig.place(x, z, heading, y);
      pig.setPose(pose);
      if (!close) return pig.outline(step);
      const face = pig.face(new THREE.Vector3());
      return FACE.map((edge) => edge.clone().add(face));
    },
    /** Call every frame instead of `update` to keep it still for a picture: in a `stance` at `at`, or just as it was. */
    pose(dt: number, stance: Stance | null, at: Stand) {
      const pose = stance ? { ...REST_POSE, ...stance.pose } : { ...last.pose };
      const { x, y, z, heading } = stance ? at : place;
      pig.place(x, z, heading, y, stance ? 0 : last.tilt);
      // Its fat and its clothes still swing on for a moment.
      spring(dt, pose);
      pig.setPose(pose);
      pig.flutter(dt, stance?.wind ?? 0, pig.jiggle(dt), !stance && last.eating);
      pig.setEyes(stance ? { left: 0, right: 0, gaze: 0, wide: 0, ...stance.eyes } : { left: last.lids, right: last.lids, gaze: 0, wide: 0 });
      pig.feel(dt, null, STILL);
      showFood(dt, stance ? null : last.meal, pig.mouth(mouth), heading);
    },
  };
}
export type Pet = ReturnType<typeof createPet>;
