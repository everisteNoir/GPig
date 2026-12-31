import * as THREE from 'three';
import './styles.css';
import { createHerd } from './behavior/herd';
import { FIGHT } from './behavior/fight';
import { MEMES, type Meme } from './behavior/memes';
import { isSong } from './behavior/songs';
import { toShape } from './character/bodySettings';
import { BREED_NAMES, BREEDS } from './character/breeds';
import { loadModel } from './character/loadGuineaPig';
import { createPetting } from './interaction/petting';
import { createToybox, TOYS, type ToyName } from './interaction/toybox';
import { createPet, type Pet } from './pet';
import { createPhotoMode } from './photo/photoMode';
import { createBrawl } from './scene/brawl';
import { createScene } from './scene/createScene';
import { createPointer } from './scene/pointer';
import { createBlade, createSmoke } from './scene/toys';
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
  const view = createScene(container);
  const { renderer, scene, camera, controls, setCovered, setSharpness, setGrass, enter, follow, punch } = view;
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
  let photo: ReturnType<typeof createPhotoMode> | null = null;
  const panels = [await setupAppearancePanel(pets), setupWardrobe(chosen), setupBodyPanel(chosen)];
  setupPanels((right, bottom) => {
    setCovered(right, bottom);
    photo?.setCovered(right, bottom);
  });
  status.hidden = true;

  const showBrawl = createBrawl(scene);
  const [showBlade, showSmoke] = [createBlade(scene), createSmoke(scene)];
  // The toys come first: what they take hold of is not for petting.
  const [toyBar, toyHint] = ['#toy', '#toy-hint'].map((id) => document.querySelector<HTMLElement>(id)!);
  const toybox = createToybox({
    element: container, camera, controls, scene, pets, herd,
    pen: () => pen,
    only: () => (alone() ? pets.indexOf(chosen) : undefined),
    taken(name) {
      petting.chooseOnly(name === 'oranges');
      toyBar.hidden = name === null;
      if (name) toyHint.textContent = TOYS[name].hint;
    },
  });
  document.querySelector('#toy-away')!.addEventListener('click', () => toybox.take(null));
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
  const games = document.querySelector<HTMLSelectElement>('#game')!;
  games.add(new Option('Tug of war', 'tug'));
  games.add(new Option('Choo-choo train', 'train'));
  for (const [name, { title }] of Object.entries(TOYS)) games.add(new Option(title, name));
  games.addEventListener('change', () => {
    const [{ value }, first] = [games, pets.indexOf(chosen)];
    games.value = '';
    toybox.take(Object.hasOwn(TOYS, value) ? (value as ToyName) : null, chosen);
    if (value === 'tug') herd.tug(viewer, first);
    if (value === 'train') herd.ride(first);
  });
  let { pen } = SPACES[space];
  setupSpacePicker(space, (name) => {
    toybox.take(null);
    ({ pen } = SPACES[name]);
    herd.move(pen);
    enter(SPACES[name]);
  });
  const choose = (pet: Pet) => {
    chosen = pet;
    for (const show of panels) show(chosen);
    if (alone() || photo?.on) pointer.show();
    if (photo?.on) photo.changed();
  };
  photo = createPhotoMode({
    view, pets, choose,
    chosen: () => chosen,
    pen: () => pen,
    toggled(on) {
      // The oranges stay where they are: that is a picture worth having.
      if (toybox.name !== 'oranges') toybox.take(null);
      petting.chooseOnly(on || toybox.name === 'oranges');
      sounds.update([], 0, null, 0, false);
    },
    posed() {
      showBrawl(null, [], camera);
      showBlade(0, [], 0, camera, 0);
    },
    finely(shoot) {
      pointer.hide();
      const { fur } = LEVELS[level!];
      if (fur !== 'high') for (const { pig } of pets) pig.setFur('high');
      const picture = shoot();
      if (fur !== 'high') for (const { pig } of pets) pig.setFur(fur);
      return picture;
    },
  });
  document.querySelector('#photo-take')!.addEventListener('click', () => {
    void photo!.take();
    sounds.update([{ sound: 'shutter', volume: 1 }], 0, null, 0, false);
  });
  let frames = 0;
  let since = performance.now();
  let previous = since;
  renderer.setAnimationLoop((now) => {
    const dt = THREE.MathUtils.clamp((now - previous) / 1000, 0, 0.1);
    // Dragging a body slider is slow at any level: that is no reason to go down.
    if (options.quality === 'auto' && bodyPanel.hidden && !photo?.on && auto.watch(now - previous)) applyQuality();
    previous = now;
    const pointed = petting.update();
    // A hand that holds a stalk of grass or puts oranges on heads does not pet.
    const playing = toybox.name === 'stalk' || toybox.name === 'oranges';
    const touch = playing && !photo?.on ? null : pointed;
    if (pointed && toybox.name === 'oranges' && !photo?.on) toybox.crown(pointed.pet);
    if (pointed && toybox.name !== 'stalk' && pointed.pet !== chosen) choose(pointed.pet);
    if (photo?.on) {
      pointer.update(dt, photo.update(dt), camera);
      for (const { pig } of pets) pig.update(camera);
      toybox.pose(dt);
      renderer.render(scene, camera);
      return;
    }
    if (!touch) watched = chosen;
    const states = pets.map((pet) => pet.update(dt, now, touch?.pet === pet ? touch : null, camera, pet === chosen ? debug?.pose : undefined));
    const [mine, others] = [states[pets.indexOf(watched)], states.filter((_, i) => pets[i] !== watched)];
    viewer = mine.viewer;
    for (const control of [snapButton, dances, songs, treatButton]) control.disabled = alone() ? chosen.behavior.eating : herd.eating;
    games.disabled = herd.eating;
    herd.update(dt, viewer);
    const noises = toybox.update(dt, now, states.map(({ name }) => name));
    // One leaf is snapped for all of them.
    const snapped = states.findIndex(({ cues }) => cues.some(({ sound }) => sound === 'snap'));
    const cues = [...states.flatMap(({ cues }, i) => cues.filter(({ sound }) => sound !== 'snap' || i === snapped).map((cue) => ({ ...cue, pitch: pets[i].voice }))), ...noises];
    const star = [mine, ...others].find(({ show }) => show);
    // Until the last one of them is done, too.
    together = star !== undefined && star.show !== 'fight' && (together || states.every(({ name }) => name === star.show));
    sounds.update(cues, Math.max(...states.map(({ purr }) => purr)), star?.show ?? null, star?.shown ?? 0, together);
    const loser = states.find(({ dizzy }) => dizzy >= 0);
    // Whoever has lost a tug of war sees the same stars as after a fight.
    if (loser) showBrawl(FIGHT.over + 0.41 + 0.8 * loser.dizzy, [loser.place, loser.place], camera);
    else showBrawl(star?.show === 'fight' ? star.shown : null, states.map(({ place }) => place), camera);
    const holders = pets.filter((_, i) => states[i].blade > 0);
    showBlade(dt, holders.map(({ pig }) => pig.mouth(new THREE.Vector3())), Math.max(...states.map(({ blade }) => blade)), camera, now / 1000);
    const engine = states.find((state) => state.engine);
    showSmoke(dt, engine?.place ?? null, engine?.shown ?? 0, camera);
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
    follow(dt, mine.place, others[0].place, { together, still: toybox.held, toy: toybox.ball, stack: toybox.stack });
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
