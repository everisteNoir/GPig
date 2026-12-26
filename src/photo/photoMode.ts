import type { Pen, Stand } from '../behavior/pen';
import type { Pet } from '../pet';
import type { createScene } from '../scene/createScene';
import { setupPhotoPanel } from '../ui/photoPanel';
import { arrange, overlap, sideBySide, spread } from './arrange';
import { POSTURES, type Posture, type Stance } from './postures';
import { decorate, fontAt, layOut } from './print';

/** Out of the picture, and without its food. */
const AWAY: Stance = { turn: 0, pose: {} };

interface Studio {
  view: ReturnType<typeof createScene>;
  pets: Pet[];
  chosen: () => Pet;
  choose: (pet: Pet) => void;
  pen: () => Pen;
  /** Called with whether pictures are being taken now. */
  toggled: (on: boolean) => void;
  /** Called when they are put in a pose: nothing of what they were doing is left. */
  posed: () => void;
  /** Draws them as finely as possible while `shoot` runs. */
  finely: <T>(shoot: () => T) => T;
}

const element = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;

/** Everything stands still, they strike a pose, and pictures are taken of that. */
export function createPhotoMode({ view, pets, chosen, choose, pen, toggled, posed, finely }: Studio) {
  const { camera, controls } = view;
  const [viewfinder, flash, result, image, save, share] = [
    element<HTMLCanvasElement>('viewfinder'), element('flash'), element<HTMLDialogElement>('photo'), element<HTMLImageElement>('photo-image'),
    element<HTMLAnchorElement>('photo-save'), element<HTMLButtonElement>('photo-share'),
  ];
  const [toggle, panelToggle] = [element<HTMLButtonElement>('photo-toggle'), element<HTMLButtonElement>('picture-toggle')];
  let on = false;
  let covered = { right: 0, bottom: 0 };
  /** What each of them does, and where; null for just as it was. */
  let stances: (Stance | null)[] = pets.map(() => null);
  let stands: Stand[] = pets.map((pet) => pet.place);
  let file: File | null = null;

  const { settings, show } = setupPhotoPanel((picked) => {
    const posture: Posture | null = settings.posture && POSTURES[settings.posture];
    if (picked === 'other') return choose(pets.find((pet) => pet !== chosen())!);
    if (picked === 'backdrop') view.setStudio(settings.backdrop);
    if (picked !== 'posture' && picked !== 'who' && picked !== 'frameOn' && picked !== 'backdrop') return fit();
    // What takes two cannot be done alone.
    if (posture?.stances.length === 2 && picked === 'who' && settings.who === 'one') settings.posture = 'look';
    compose();
  });

  /** Fetches the font of the words, which happens only once it is needed. */
  const fetchFont = () => document.fonts.load(fontAt(settings.fonts[settings.style], 20));
  // (document.fonts.check also says yes to a font that has never been used.)
  const fetched = new Set<string>();

  /** Shows what will be in the picture, as large as there is room for. */
  function fit() {
    if (!on) return;
    const font = settings.fonts[settings.style];
    if (settings.style !== 'plain' && !fetched.has(font)) {
      fetched.add(font);
      void fetchFont().then(fit, () => fetched.delete(font));
    }
    const { clientWidth, clientHeight } = view.renderer.domElement.parentElement!;
    const below = Math.min(clientHeight - covered.bottom, document.querySelector('.toolbar')!.getBoundingClientRect().top);
    const print = layOut(settings.shape, settings.style);
    const room = { width: clientWidth - covered.right - 24, height: below - 24 };
    const scale = Math.max(0.02, Math.min(room.width / print.width, room.height / print.height));
    const card = { x: 12 + (room.width - print.width * scale) / 2, y: 12 + (room.height - print.height * scale) / 2 };
    const { x, y, width, height } = print.picture;
    view.setFrame({ x: card.x + x * scale, y: card.y + y * scale, width: width * scale, height: height * scale });

    const fine = scale * window.devicePixelRatio;
    [viewfinder.width, viewfinder.height] = [Math.round(print.width * fine), Math.round(print.height * fine)];
    Object.assign(viewfinder.style, { left: `${card.x}px`, top: `${card.y}px`, width: `${print.width * scale}px`, height: `${print.height * scale}px` });
    const paint = viewfinder.getContext('2d')!;
    paint.setTransform(fine, 0, 0, fine, 0, 0);
    if (settings.style !== 'polaroid') {
      // What is left of it as a round profile picture. This is not in the picture itself.
      paint.beginPath();
      paint.arc(print.width / 2, print.height / 2, Math.min(print.width, print.height) / 2 - 4, 0, Math.PI * 2);
      paint.strokeStyle = 'rgb(255 255 255 / 55%)';
      paint.lineWidth = 1.5 / scale;
      paint.setLineDash([14 / scale, 10 / scale]);
      paint.stroke();
      paint.setLineDash([]);
    }
    decorate(paint, print, settings.style, settings);
  }

  /** Two of them, just so far apart that they touch: how far that is depends on how fat they are. */
  function touching(both: [Stance, Stance], order: Pet[]): [Stance, Stance] {
    const stands = arrange(both, { x: 0, z: 0 }, 0, null);
    const [first, second] = both.map((stance, i) => order[i].outline(stance, stands[i], false, 3));
    const [x, z] = [stands[1].x - stands[0].x, stands[1].z - stands[0].z];
    const apart = Math.hypot(x, z);
    return spread(both, Math.max(0, overlap(first, second, x / apart, z / apart)));
  }

  /** Puts them in their places and points the camera at them. */
  function compose() {
    const one = chosen();
    const order = [one, ...pets.filter((pet) => pet !== one)];
    let posture: Posture | null = settings.posture && POSTURES[settings.posture];
    if (posture?.stances.length === 2) settings.who = 'both';
    for (const pet of pets) pet.pig.object.visible = settings.who === 'both' || pet === one;
    const shown = order.filter((pet) => pet.pig.object.visible);
    if (posture) {
      posed();
      const [first] = posture.stances;
      const taken = shown.length > 1 ? touching(posture.stances.length === 2 ? posture.stances : sideBySide(first), order) : [first];
      const from = Math.atan2(camera.position.x - controls.target.x, camera.position.z - controls.target.z);
      const ground = pen();
      const { place } = one;
      const level = ground.levelOf(place);
      // On a ramp, in the house, or up on a platform with somebody else, there is no room for it.
      const cramped = settings.backdrop === null && (ground.inHouse(place) || level % 1 !== 0 || (level > 0 && taken.length > 1));
      const spots = arrange(taken, cramped ? ground.home : place, from, settings.backdrop !== null || (level > 0 && !cramped) ? null : ground);
      stances = pets.map((pet) => taken[order.indexOf(pet)] ?? AWAY);
      stands = pets.map((pet) => spots[order.indexOf(pet)] ?? pet.place);
    } else {
      stances = pets.map((pet) => (pet.pig.object.visible ? null : AWAY));
      stands = pets.map((pet) => pet.place);
    }
    // They bounce into the pose, but the camera is already where they will be.
    const close = posture?.lens !== undefined || settings.frameOn === 'face';
    const spots = shown.map((pet) => stands[pets.indexOf(pet)]);
    // Too far apart, the picture is only of the one that is chosen.
    const near = shown.filter((_, i) => Math.hypot(spots[i].x - spots[0].x, spots[i].z - spots[0].z) < 5);
    view.shootAt(near.flatMap((pet) => pet.outline(stances[pets.indexOf(pet)], stands[pets.indexOf(pet)], close)), posture?.lens);
    fit();
  }

  async function take() {
    if (settings.style !== 'plain') await fetchFont().catch(() => {});
    const print = layOut(settings.shape, settings.style);
    const picture = finely(() => view.takePicture(print.picture.width, print.picture.height));
    const canvas = document.createElement('canvas');
    [canvas.width, canvas.height] = [print.width, print.height];
    const paint = canvas.getContext('2d')!;
    paint.drawImage(picture, print.picture.x, print.picture.y);
    decorate(paint, print, settings.style, settings);
    flash.classList.remove('going');
    void flash.offsetWidth;
    flash.classList.add('going');
    canvas.toBlob((blob) => {
      if (!blob) return;
      URL.revokeObjectURL(image.src);
      file = new File([blob], `cavia-${new Date().toISOString().slice(0, 19).replace(/\D/g, '')}.jpg`, { type: blob.type });
      image.src = save.href = URL.createObjectURL(blob);
      save.download = file.name;
      share.hidden = !navigator.canShare?.({ files: [file] });
      result.showModal();
    }, 'image/jpeg', 0.93);
  }

  function setOn(next: boolean) {
    on = next;
    document.body.classList.toggle('photo', on);
    if (on) {
      settings.posture = null;
      show();
      stances = pets.map(() => null);
      stands = pets.map((pet) => pet.place);
    } else {
      view.setFrame(null);
      for (const { pig } of pets) pig.object.visible = true;
    }
    toggled(on);
    // Its panel is open from the start, and closes with all the others.
    const open = document.querySelector<HTMLButtonElement>('[data-panel][aria-expanded=true]');
    if (on ? open !== panelToggle : open) (on ? panelToggle : open!).click();
    fit();
  }
  toggle.addEventListener('click', () => setOn(true));
  toggle.disabled = false;
  element('photo-done').addEventListener('click', () => setOn(false));
  element('photo-again').addEventListener('click', () => result.close());
  share.addEventListener('click', () => void navigator.share({ files: [file!] }).catch(() => {}));

  return {
    get on() {
      return on;
    },
    take,
    /** Somebody else has been chosen. */
    changed() {
      if (settings.who === 'one' || settings.posture) compose();
    },
    /** How much of the window is covered by a panel. */
    setCovered(right: number, bottom: number) {
      covered = { right, bottom };
      fit();
    },
    /** Call every frame while it is on, instead of everything else. */
    update(dt: number) {
      pets.forEach((pet, i) => pet.pose(dt, stances[i], stands[i]));
      const spots = pets.map((pet, i) => (stances[i] ? stands[i] : pet.place));
      const spot = spots[pets.indexOf(chosen())];
      const [a, b] = pets.map(({ pig }, i) => (pig.object.visible ? spots[i] : spot));
      view.hold(spot, a, b);
      return spot;
    },
  };
}
