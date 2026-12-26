import * as THREE from 'three';
import './styles.css';
import { createHerd } from './behavior/herd';
import { isMeme, MEMES, type Meme } from './behavior/memes';
import { isSong } from './behavior/songs';
import { toShape } from './character/bodySettings';
import { BREED_NAMES, BREEDS } from './character/breeds';
import { loadModel } from './character/loadGuineaPig';
import { createPetting } from './interaction/petting';
import { createPet } from './pet';
import { createBrawl } from './scene/brawl';
import { createScene } from './scene/createScene';
import { createPointer } from './scene/pointer';
import { createAutoLevel, LEVELS, type Level, type Quality } from './scene/quality';
import { createSounds } from './sound/sounds';
import { SPACES } from './spaces';
import { loadOptions, loadSpace } from './storage/settingsStore';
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
  const herd = createHerd(SPACES[space].pen, BREED_NAMES.length);

  const container = document.querySelector<HTMLElement>('#scene')!;
  const { renderer, scene, camera, controls, setCovered, setSharpness, setGrass, enter, follow, punch } = createScene(container);
  enter(SPACES[space]);
  const model = await loadModel(renderer.capabilities.getMaxAnisotropy());
  const pets = BREED_NAMES.map((name, i) => createPet(name, model, herd.members[i], scene, i));
  /** The one that was touched last: the camera stays with it, and the panels are about it. */
  let chosen = pets[0];

  const debug = params.has('debug') ? createDebugPanel((name) => chosen.behavior.play(name)) : undefined;
  // `?debug&length=0.4` tries out another body length.
  if (debug && params.has('length')) pets[0].pig.setShape({ ...toShape(pets[0].body, BREEDS.u.face), length: Number(params.get('length')) });
  // `&angle=90` turns the camera that many degrees around the animal (0 is head-on).
  if (debug && params.has('angle')) {
    const angle = THREE.MathUtils.degToRad(Number(params.get('angle')));
    camera.position.set(controls.target.x + Math.sin(angle) * 6.5, 2.1, controls.target.z + Math.cos(angle) * 6.5);
  }

  const sounds = createSounds();
  const auto = createAutoLevel();
  const options = loadOptions();
  // `&quality=low` overrides the saved picture quality, for comparing levels.
  if (debug && Object.hasOwn(LEVELS, params.get('quality') ?? '')) options.quality = params.get('quality') as Quality;
  let level: Level | null = null;
  function applyQuality() {
    const next = options.quality === 'auto' ? auto.level : options.quality;
    if (next === level) return;
    level = next;
    for (const { pig } of pets) pig.setFur(LEVELS[level].fur);
    setSharpness(LEVELS[level].pixels);
    setGrass(LEVELS[level].grass);
  }
  setupSettingsPanel(options, ({ sound, squish }) => {
    sounds.setOn(sound);
    for (const { pig } of pets) pig.setSquish(squish);
    applyQuality();
  });
  const panels = [await setupAppearancePanel(pets), setupWardrobe(chosen), setupBodyPanel(chosen)];
  setupPanels(setCovered);
  status.hidden = true;

  const showBrawl = createBrawl(scene);
  const petting = createPetting(container, camera, controls, pets);
  /** The one the camera is with. It does not leave while a hand is on somebody. */
  let watched = chosen;
  let viewer = 0;
  /** Whether they are doing a dance or a song together. */
  let together = false;
  const bodyPanel = document.querySelector<HTMLElement>('#body-shape')!;
  // Whether food and dances are for both of them, or only for the one that is chosen. An arrow shows which one that is.
  const who = document.querySelector<HTMLSelectElement>('#who')!;
  const alone = () => who.value === 'one';
  const pointer = createPointer(scene);
  who.disabled = false;
  who.addEventListener('change', () => alone() && pointer.show());
  const treatButton = document.querySelector<HTMLButtonElement>('#treat')!;
  treatButton.addEventListener('click', () => herd.offer(viewer, alone() ? pets.indexOf(chosen) : undefined));
  const snapButton = document.querySelector<HTMLButtonElement>('#snap')!;
  snapButton.addEventListener('click', () => herd.snap(viewer, pets.indexOf(chosen), alone()));
  const [dances, songs] = ['#meme', '#song'].map((id) => document.querySelector<HTMLSelectElement>(id)!);
  for (const [name, { title }] of Object.entries(MEMES)) (isSong(name) ? songs : dances).add(new Option(title, name));
  for (const list of [dances, songs]) {
    list.addEventListener('change', () => {
      herd.perform(list.value as Meme, viewer, pets.indexOf(chosen), alone());
      // Back to the first line, so that the same one can be asked for again.
      list.value = '';
    });
  }
  setupSpacePicker(space, (name) => {
    herd.move(SPACES[name].pen);
    enter(SPACES[name]);
  });
  let frames = 0;
  let since = performance.now();
  let previous = since;
  renderer.setAnimationLoop((now) => {
    const dt = THREE.MathUtils.clamp((now - previous) / 1000, 0, 0.1);
    // Dragging a body slider is slow at any level: that is no reason to go down.
    if (options.quality === 'auto' && bodyPanel.hidden && auto.watch(now - previous)) applyQuality();
    previous = now;
    const touch = petting.update();
    if (touch && touch.pet !== chosen) {
      chosen = touch.pet;
      for (const show of panels) show(chosen);
      if (alone()) pointer.show();
    }
    if (!touch) watched = chosen;
    const states = pets.map((pet) => pet.update(dt, now, touch?.pet === pet ? touch : null, camera, pet === chosen ? debug?.pose : undefined));
    const [mine, others] = [states[pets.indexOf(watched)], states.filter((_, i) => pets[i] !== watched)];
    viewer = mine.viewer;
    for (const control of [snapButton, dances, songs, treatButton]) control.disabled = alone() ? chosen.behavior.eating : herd.eating;
    // One leaf is snapped for all of them.
    const snapped = states.findIndex(({ cues }) => cues.some(({ sound }) => sound === 'snap'));
    const cues = states.flatMap(({ cues }, i) => cues.filter(({ sound }) => sound !== 'snap' || i === snapped).map((cue) => ({ ...cue, pitch: pets[i].voice })));
    const star = [mine, ...others].find(({ show }) => show);
    // Until the last one of them is done, too.
    together = star !== undefined && isMeme(star.show!) && (together || states.every(({ name }) => name === star.show));
    sounds.update(cues, Math.max(...states.map(({ purr }) => purr)), star?.show ?? null, star?.shown ?? 0, together);
    showBrawl(star?.show === 'fight' ? star.shown : null, states.map(({ place }) => place), camera);
    if (debug) {
      debug.showTouch(touch?.region);
      debug.showBehavior(states.map(({ name }) => name).join(' / '));
      frames++;
      if (now - since > 1000) {
        debug.showFps((frames * 1000) / (now - since));
        [frames, since] = [0, now];
      }
    }
    punch(mine.punch);
    follow(dt, mine.place, others[0].place, together);
    pointer.update(dt, states[pets.indexOf(chosen)].place, camera);
    for (const { pig } of pets) pig.update(camera);
    renderer.render(scene, camera);
  });
}

start().catch((error: unknown) => {
  console.error(error);
  status.hidden = false;
  status.textContent = 'The guinea pigs could not be loaded. Check that your browser supports WebGL, then reload the page.';
});
