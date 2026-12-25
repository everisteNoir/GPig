import * as THREE from 'three';
import type { createBehavior } from './behavior/behavior';
import { createFood } from './behavior/food';
import type { Stand } from './behavior/pen';
import { toShape } from './character/bodySettings';
import { BREEDS, type BreedName } from './character/breeds';
import { createBlinker } from './character/eyes';
import { createGuineaPig, type loadModel } from './character/loadGuineaPig';
import type { Pose } from './character/rig';
import { createSprings } from './character/springs';
import { createReactions, type Touch } from './interaction/reactions';
import { createCues } from './sound/cues';
import { loadBody, loadCoat, loadOutfit } from './storage/settingsStore';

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

      const moved = Math.hypot(idle.place.x - place.x, idle.place.z - place.z);
      // Further than a step means it has been taken to another space.
      const speed = dt > 0 && moved < 1.5 ? moved / dt : 0;
      place = idle.place;
      pig.place(place.x, place.z, place.heading);
      const { up, along } = spring(dt, pose, speed);
      pig.setPose(pose);
      pig.wobble(up, along);
      pig.flutter(dt, speed, up);
      pig.setBlink(Math.max(extra ? extra.blink : blink(now + index * 900), pleased, idle.blink));
      pig.feel(dt, touch?.at ?? null, lean);
      showFood(idle.meal, pig.mouth(mouth), place.heading);
      return { ...idle, viewer, cues, purr };
    },
  };
}
export type Pet = ReturnType<typeof createPet>;
