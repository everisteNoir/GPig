import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import type { Spot } from '../behavior/pen';
import type { Scenery, Space } from '../spaces/space';
import { paintSky, skyCss, type Sky } from './sky';

/** How high above the floor the camera looks. */
const EYES = 0.7;
const LENS = 32;
/** How much larger a picture is than what has to be in it. */
const MARGIN = 1.2;

/** A part of the window, in CSS pixels. */
export interface Frame {
  x: number;
  y: number;
  width: number;
  height: number;
}

/** A studio in one `colour`: soft light from beside the camera, and nothing but a shadow on the floor. */
const studioMood = (colour: string): Space['mood'] => ({
  sky: [[colour]],
  haze: 0xffffff, fog: [50, 90], ambient: [0xffffff, 0xd9d2ca, 2], sun: [0xfff6ea, 1.9],
});

export function createScene(container: HTMLElement) {
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.toneMapping = THREE.NeutralToneMapping;
  container.appendChild(renderer.domElement);

  const scene = new THREE.Scene();
  const fog = (scene.fog = new THREE.Fog(0xffffff));
  const camera = new THREE.PerspectiveCamera(LENS, 1, 0.1, 80);
  camera.position.set(4.6, 2.7, 5.7);

  const controls = new OrbitControls(camera, renderer.domElement);
  controls.target.set(0, EYES, 0);
  controls.enableDamping = true;
  controls.maxDistance = 17;
  controls.minPolarAngle = 0.35;
  /** A photographer may come closer, lie down on the floor and step aside. */
  const loosen = (free: boolean) => {
    controls.enablePan = free;
    controls.minDistance = free ? 0.7 : 3;
    controls.maxPolarAngle = Math.PI * (free ? 0.497 : 0.48);
  };
  loosen(false);

  const ambient = new THREE.HemisphereLight();
  const sun = new THREE.DirectionalLight();
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.normalBias = 0.03;
  sun.shadow.radius = 4;
  // The floor of the studio is only there where a shadow falls on it.
  const studioFloor = new THREE.Mesh(new THREE.PlaneGeometry(60, 60).rotateX(-Math.PI / 2), new THREE.ShadowMaterial({ opacity: 0.22 }));
  studioFloor.receiveShadow = true;
  studioFloor.visible = false;
  scene.add(ambient, sun, sun.target, studioFloor);

  let scenery: Scenery | null = null;
  let space: Space | null = null;
  let sky: Sky = [['#ffffff']];
  let haze: Space['mood']['fog'] = [0, 0];
  const light = new THREE.Vector3();
  /** Where the horizon was when the sky was last placed. */
  let shown = NaN;
  const setMood = (mood: Space['mood']) => {
    sky = mood.sky;
    shown = NaN;
    fog.color.set(mood.haze);
    haze = mood.fog;
    ambient.color.set(mood.ambient[0]);
    ambient.groundColor.set(mood.ambient[1]);
    ambient.intensity = mood.ambient[2];
    sun.color.set(mood.sun[0]);
    sun.intensity = mood.sun[1];
    light.set(...(mood.from ?? [6, 10, 6]));
  };
  let grass = 1;
  const setGrass = (amount: number) => {
    grass = amount;
    scenery?.setGrass?.(amount);
  };
  /** Takes down the space that is there and puts up another one, with the animal in its starting place. */
  const enter = (next: Space) => {
    const { pen, mood, build } = (space = next);
    for (const object of scenery?.objects ?? []) {
      scene.remove(object);
      object.traverse((part) => {
        if (!(part instanceof THREE.Mesh || part instanceof THREE.Points || part instanceof THREE.Sprite)) return;
        if (part instanceof THREE.InstancedMesh) part.dispose();
        part.geometry.dispose();
        part.material.map?.dispose();
        part.material.dispose();
      });
    }
    setMood(mood);
    scenery = build(renderer.capabilities.getMaxAnisotropy());
    scene.add(...scenery.objects);
    setGrass(grass);
    // The viewer comes along, without a journey.
    const { target } = controls;
    camera.position.x += pen.home.x - target.x;
    camera.position.z += pen.home.z - target.z;
    camera.position.y += EYES - target.y;
    target.set(pen.home.x, EYES, pen.home.z);
  };

  /** Takes the pictures in front of a wall of one colour, or in the space again when that is null. */
  const setStudio = (colour: string | null) => {
    studioFloor.visible = colour !== null;
    for (const object of scenery?.objects ?? []) object.visible = colour === null;
    setMood(colour === null ? space!.mood : studioMood(colour));
  };

  // Part of the window covered by a panel; the animal is framed in what is left.
  let covered = { right: 0, bottom: 0 };
  /** The part of the window that a picture is taken of, if any. */
  let frame: Frame | null = null;
  let closer = 0;
  /** Less than 1 where two of them side by side would not fit in the picture. */
  let room = 1;
  /** Keeps the whole animal visible on narrow windows. */
  const zoomOut = () => {
    const { clientWidth, clientHeight } = container;
    // The lens is as wide as the shorter side of the frame.
    if (frame) return Math.min(frame.width, frame.height) / clientHeight;
    return Math.min((clientHeight - covered.bottom) / clientHeight, (clientWidth - covered.right) / clientHeight / 1.1, 1);
  };
  const resize = () => {
    const { clientWidth, clientHeight } = container;
    renderer.setSize(clientWidth, clientHeight);
    camera.aspect = clientWidth / clientHeight;
    camera.zoom = zoomOut() * (1 + closer) * room;
    camera.setViewOffset(clientWidth, clientHeight, ...aside(), clientWidth, clientHeight);
  };
  /** How far what it looks at is from the middle of the window. */
  const aside = (): [x: number, y: number] =>
    frame ? [container.clientWidth / 2 - frame.x - frame.width / 2, container.clientHeight / 2 - frame.y - frame.height / 2] : [covered.right / 2, covered.bottom / 2];
  new ResizeObserver(resize).observe(container);
  resize();

  const setCovered = (right: number, bottom: number) => {
    covered = { right, bottom };
    resize();
  };

  /** Zooms in for the drama: 0 is not at all, 1 is twice as close. */
  const punch = (amount: number) => {
    if (amount === closer) return;
    closer = amount;
    camera.zoom = zoomOut() * (1 + closer) * room;
    camera.updateProjectionMatrix();
  };

  /** Draws at most this many pixels per CSS pixel. */
  const setSharpness = (most: number) => renderer.setPixelRatio(Math.min(window.devicePixelRatio, most));

  const far = new THREE.Vector3();
  /** How far down the window the horizon is, from 0 to 1. */
  const horizon = () => {
    camera.getWorldDirection(far).setY(0).normalize().multiplyScalar(1e4);
    return 0.5 - 0.5 * far.add(camera.position).setY(camera.position.y).project(camera).y;
  };
  // The sky is the page's background.
  const placeSky = () => {
    const down = Math.round(horizon() * 100) / 100;
    if (down !== shown) container.style.background = skyCss(sky, (shown = down));
  };

  /** Everything that depends on where they are and where they are seen from. `pig` is what the viewer looks at. */
  const settle = (dt: number, pig: Spot, one: Spot, other: Spot) => {
    camera.updateMatrixWorld();
    [fog.near, fog.far] = haze.map((far) => far + controls.getDistance());
    placeSky();
    const [here, there] = [one, other].map(({ x, y = 0, z }) => new THREE.Vector3(x, y, z));
    const reach = here.distanceTo(there) / 2 + 2.5;
    // In the studio the lamp stands to the left of the camera.
    if (studioFloor.visible) light.set(-3.5, 0, 5.5).applyAxisAngle(camera.up, controls.getAzimuthalAngle()).setY(7);
    studioFloor.position.y = Math.min(here.y, there.y);
    sun.target.position.copy(here).lerp(there, 0.5);
    sun.position.copy(sun.target.position).add(light);
    Object.assign(sun.shadow.camera, { left: -reach, right: reach, bottom: -reach, top: reach });
    sun.shadow.camera.updateProjectionMatrix();
    scenery?.update(dt, pig, camera, [one, other]);
  };
  /**
   * Keeps an animal in the picture wherever it goes, together with the other one when that is
   * near, and both of them in the sunlight. When they do something `together`, it makes sure that
   * both can be seen. A `toy` that they are after has to be in the picture instead of the other one,
   * and so has a `stack` of that height on a head. It lets them go a bit further before it follows
   * when it had better hold `still`. Call every frame.
   */
  const follow = (dt: number, one: Spot, other: Spot, { together = false, still = false, toy = null as Spot | null, stack = 0 } = {}) => {
    const { target } = controls;
    const [here, there] = [one, toy ?? other].map(({ x, y = 0, z }) => new THREE.Vector3(x, y, z));
    const apart = here.distanceTo(there);
    const middle = here.clone().lerp(there, 0.5);
    const share = 1 - THREE.MathUtils.smoothstep(apart, 4, 6);
    const pig = here.lerp(middle, share);
    const step = pig.clone().setY(pig.y + EYES + 0.45 * stack).sub(target);
    step.multiplyScalar(1 - Math.exp(-(still ? 2 * THREE.MathUtils.smoothstep(step.length(), 1.6, 4) : 4.5) * dt));
    target.add(step);
    camera.position.add(step);
    controls.update();
    const high = (2 * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)) * controls.getDistance()) / zoomOut();
    const fits = Math.min(1, together || toy ? (high * camera.aspect) / (apart + 3.2) : 1, stack ? high / (2.8 + stack) : 1);
    if (Math.abs(fits - room) > 0.001) {
      room += (fits - room) * (1 - Math.exp(-3 * dt));
      camera.zoom = zoomOut() * (1 + closer) * room;
      camera.updateProjectionMatrix();
    }
    settle(dt, pig, one, other);
  };

  // Where the camera was before pictures were taken.
  const [spot, aim] = [new THREE.Vector3(), new THREE.Vector3()];
  /** For taking pictures: `next` is the part of the window that is in the picture, or null when that is over. */
  const setFrame = (next: Frame | null) => {
    if (next && !frame) {
      spot.copy(camera.position);
      aim.copy(controls.target);
      [closer, room] = [0, 1];
    } else if (!next && frame) {
      camera.position.copy(spot);
      controls.target.copy(aim);
      camera.fov = LENS;
      setStudio(null);
    }
    frame = next;
    loosen(frame !== null);
    resize();
  };

  /** Goes as near as all the `points` still fit in the picture, seen from the same side as now, through a lens of `lens` degrees. */
  const shootAt = (points: THREE.Vector3[], lens = LENS) => {
    camera.fov = lens;
    const turn = new THREE.Matrix4().lookAt(camera.position, controls.target, camera.up);
    const back = turn.clone().transpose();
    const seen = points.map((point) => point.clone().applyMatrix4(back));
    const middle = new THREE.Box3().setFromPoints(seen).getCenter(new THREE.Vector3());
    const slope = Math.tan(THREE.MathUtils.degToRad(lens / 2));
    const away = Math.max(...seen.map(({ x, y, z }) => (MARGIN * Math.max(Math.abs(x - middle.x), Math.abs(y - middle.y))) / slope + z - middle.z));
    controls.target.copy(middle).applyMatrix4(turn);
    camera.position.set(middle.x, middle.y, middle.z + away).applyMatrix4(turn);
    resize();
  };

  /** Call every frame while pictures are taken, instead of `follow`: only the viewer moves. */
  const hold = (pig: Spot, one: Spot, other: Spot) => {
    controls.update();
    settle(0, pig, one, other);
  };

  /** What is in the frame, sky and all, as a picture of `width` by `height` pixels. */
  const takePicture = (width: number, height: number): HTMLCanvasElement => {
    const { clientWidth, clientHeight } = container;
    const part = frame ?? { x: 0, y: 0, width: clientWidth, height: clientHeight };
    const picture = document.createElement('canvas');
    [picture.width, picture.height] = [width, height];
    const paint = picture.getContext('2d')!;
    const scale = height / part.height;
    paintSky(paint, sky, horizon(), -part.y * scale, clientHeight * scale);
    const sharpness = renderer.getPixelRatio();
    renderer.setPixelRatio(1);
    renderer.setSize(width, height, false);
    const [x, y] = aside();
    camera.setViewOffset(clientWidth, clientHeight, x + part.x, y + part.y, part.width, part.height);
    renderer.render(scene, camera);
    // It has to be copied at once: the canvas is wiped as soon as it has been shown.
    paint.drawImage(renderer.domElement, 0, 0);
    renderer.setPixelRatio(sharpness);
    resize();
    renderer.render(scene, camera);
    return picture;
  };

  return { renderer, scene, camera, setCovered, setSharpness, setGrass, controls, enter, follow, punch, setStudio, setFrame, shootAt, hold, takePicture };
}
