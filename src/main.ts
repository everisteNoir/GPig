import * as THREE from 'three';
import './styles.css';
import { createBehavior, type Food } from './behavior/behavior';
import { createFood } from './behavior/food';
import type { Spot } from './behavior/pen';
import { toShape } from './character/bodySettings';
import { createBlinker } from './character/eyes';
import { loadGuineaPig } from './character/loadGuineaPig';
import type { Pose } from './character/rig';
import { createSprings } from './character/springs';
import { createPetting } from './interaction/petting';
import { createReactions } from './interaction/reactions';
import { createScene } from './scene/createScene';
import { createAutoLevel, LEVELS, type Level, type Quality } from './scene/quality';
import { createCues } from './sound/cues';
import { createSounds } from './sound/sounds';
import { SPACES } from './spaces';
import { loadBody, loadCoat, loadOptions, loadOutfit, loadSpace } from './storage/settingsStore';
import { setupAppearancePanel } from './ui/appearancePanel';
import { setupBodyPanel } from './ui/bodyPanel';
import { createDebugPanel } from './ui/debugPanel';
import { setupPanels } from './ui/panels';
import { setupSettingsPanel } from './ui/settingsPanel';
import { setupSpacePicker } from './ui/spacePicker';
import { setupWardrobe } from './ui/wardrobe';

const status = document.querySelector<HTMLElement>('#status')!;

async function start() {
  const params = new URLSearchParams(location.search);
  const space = loadSpace();
  const behavior = createBehavior(SPACES[space].pen);
  const debug = params.has('debug') ? createDebugPanel(behavior.play) : undefined;
  // `?debug&length=0.4` tries out another body length.
  const body = loadBody();
  const shape = toShape(body);
  if (debug && params.has('length')) shape.length = Number(params.get('length'));

  const container = document.querySelector<HTMLElement>('#scene')!;
  const { renderer, scene, camera, controls, setCovered, setSharpness, setGrass, enter, follow } = createScene(container);
  enter(SPACES[space]);
  // `&angle=90` turns the camera that many degrees around the animal (0 is head-on).
  if (debug && params.has('angle')) {
    const angle = THREE.MathUtils.degToRad(Number(params.get('angle')));
    camera.position.set(controls.target.x + Math.sin(angle) * 6.5, 2.1, controls.target.z + Math.cos(angle) * 6.5);
  }
  const pig = await loadGuineaPig(shape, renderer.capabilities.getMaxAnisotropy());
  scene.add(pig.object);

  const sounds = createSounds();
  const hear = createCues();
  const auto = createAutoLevel();
  const options = loadOptions();
  // `&quality=low` overrides the saved picture quality, for comparing levels.
  if (debug && Object.hasOwn(LEVELS, params.get('quality') ?? '')) options.quality = params.get('quality') as Quality;
  let level: Level | null = null;
  function applyQuality() {
    const next = options.quality === 'auto' ? auto.level : options.quality;
    if (next === level) return;
    level = next;
    pig.setFur(LEVELS[level].fur);
    setSharpness(LEVELS[level].pixels);
    setGrass(LEVELS[level].grass);
  }
  setupSettingsPanel(options, ({ sound, squish }) => {
    sounds.setOn(sound);
    pig.setSquish(squish);
    applyQuality();
  });
  await setupAppearancePanel(pig, loadCoat());
  setupWardrobe(pig, loadOutfit());
  setupBodyPanel(pig, body);
  setupPanels(setCovered);
  status.hidden = true;

  const blink = createBlinker();
  const react = createReactions();
  const spring = createSprings();
  const petting = createPetting(container, camera, controls, pig);
  const showFood = createFood(scene);
  const mouth = new THREE.Vector3();
  const bodyPanel = document.querySelector<HTMLElement>('#body-shape')!;
  const feedButtons = [...document.querySelectorAll<HTMLButtonElement>('[data-food]')];
  for (const button of feedButtons) button.addEventListener('click', () => behavior.offer(button.dataset.food as Food));
  const snapButton = document.querySelector<HTMLButtonElement>('#snap')!;
  let viewer = 0;
  snapButton.addEventListener('click', () => behavior.snap(viewer));
  setupSpacePicker(space, (name) => {
    behavior.move(SPACES[name].pen);
    enter(SPACES[name]);
    spot = SPACES[name].pen.home;
  });
  let spot: Spot = SPACES[space].pen.home;
  let frames = 0;
  let since = performance.now();
  let previous = since;
  renderer.setAnimationLoop((now) => {
    const dt = THREE.MathUtils.clamp((now - previous) / 1000, 0, 0.1);
    // Dragging a body slider is slow at any level: that is no reason to go down.
    if (options.quality === 'auto' && bodyPanel.hidden && auto.watch(now - previous)) applyQuality();
    previous = now;
    const touch = petting.update();
    const reaction = react(dt, touch);
    viewer = Math.atan2(camera.position.x - pig.object.position.x, camera.position.z - pig.object.position.z);
    const idle = behavior.update(dt, touch !== null, viewer);
    pig.place(idle.place.x, idle.place.z, idle.place.heading);
    for (const key of Object.keys(reaction.pose) as (keyof Pose)[]) reaction.pose[key] += idle.pose[key];
    for (const button of [snapButton, ...feedButtons]) button.disabled = behavior.eating;
    const { cues, purr } = hear(dt, { behavior: idle.name, pose: reaction.pose, meal: idle.meal, region: touch?.region });
    sounds.update(cues, purr);
    if (debug) {
      for (const key of Object.keys(reaction.pose) as (keyof Pose)[]) reaction.pose[key] += debug.pose[key];
      debug.showTouch(touch?.region);
      debug.showBehavior(idle.name);
      frames++;
      if (now - since > 1000) {
        debug.showFps((frames * 1000) / (now - since));
        [frames, since] = [0, now];
      }
    }
    const speed = dt > 0 ? Math.hypot(idle.place.x - spot.x, idle.place.z - spot.z) / dt : 0;
    spot = idle.place;
    const { up, along } = spring(dt, reaction.pose, speed);
    pig.setPose(reaction.pose);
    pig.wobble(up, along);
    pig.flutter(dt, speed, up);
    pig.setBlink(Math.max(debug ? debug.pose.blink : blink(now), reaction.blink, idle.blink));
    pig.feel(dt, touch?.at ?? null, reaction.lean);
    showFood(idle.meal, pig.mouth(mouth), idle.place.heading);
    follow(dt, idle.place);
    pig.update(camera);
    renderer.render(scene, camera);
  });
}

start().catch((error: unknown) => {
  console.error(error);
  status.hidden = false;
  status.textContent = 'The guinea pig could not be loaded. Check that your browser supports WebGL, then reload the page.';
});
