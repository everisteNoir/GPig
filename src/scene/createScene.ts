import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import type { Spot } from '../behavior/pen';
import type { Scenery, Space } from '../spaces/space';

/** How high above the floor the camera looks. */
const EYES = 0.7;

export function createScene(container: HTMLElement) {
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.toneMapping = THREE.NeutralToneMapping;
  container.appendChild(renderer.domElement);

  const scene = new THREE.Scene();
  const fog = (scene.fog = new THREE.Fog(0xffffff));
  const camera = new THREE.PerspectiveCamera(32, 1, 0.1, 80);
  camera.position.set(4.6, 2.7, 5.7);

  const controls = new OrbitControls(camera, renderer.domElement);
  controls.target.set(0, EYES, 0);
  controls.enablePan = false;
  controls.enableDamping = true;
  controls.minDistance = 3;
  controls.maxDistance = 17;
  controls.minPolarAngle = 0.35;
  controls.maxPolarAngle = Math.PI * 0.48;

  const ambient = new THREE.HemisphereLight();
  const sun = new THREE.DirectionalLight();
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.normalBias = 0.03;
  sun.shadow.radius = 4;
  scene.add(ambient, sun, sun.target);

  let scenery: Scenery | null = null;
  let haze: Space['mood']['fog'] = [0, 0];
  const light = new THREE.Vector3();
  let grass = 1;
  const setGrass = (amount: number) => {
    grass = amount;
    scenery?.setGrass?.(amount);
  };
  /** Takes down the space that is there and puts up another one, with the animal in its starting place. */
  const enter = ({ pen, mood, build }: Space) => {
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
    container.style.background = mood.sky;
    fog.color.set(mood.haze);
    haze = mood.fog;
    ambient.color.set(mood.ambient[0]);
    ambient.groundColor.set(mood.ambient[1]);
    ambient.intensity = mood.ambient[2];
    sun.color.set(mood.sun[0]);
    sun.intensity = mood.sun[1];
    light.set(...(mood.from ?? [6, 10, 6]));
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

  // Part of the window covered by a panel; the animal is framed in what is left.
  let covered = { right: 0, bottom: 0 };
  let closer = 0;
  /** Less than 1 where two of them side by side would not fit in the picture. */
  let room = 1;
  /** Keeps the whole animal visible on narrow windows. */
  const zoomOut = () => {
    const { clientWidth, clientHeight } = container;
    return Math.min((clientHeight - covered.bottom) / clientHeight, (clientWidth - covered.right) / clientHeight / 1.1, 1);
  };
  const resize = () => {
    const { clientWidth, clientHeight } = container;
    renderer.setSize(clientWidth, clientHeight);
    camera.aspect = clientWidth / clientHeight;
    camera.zoom = zoomOut() * (1 + closer) * room;
    camera.setViewOffset(clientWidth, clientHeight, covered.right / 2, covered.bottom / 2, clientWidth, clientHeight);
  };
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

  // The sky is the page's background, so it has to be told where the horizon is.
  const horizon = new THREE.Vector3();
  let shown = NaN;
  const placeSky = () => {
    camera.getWorldDirection(horizon).setY(0).normalize().multiplyScalar(1e4);
    const down = Math.round(50 - 50 * horizon.add(camera.position).setY(camera.position.y).project(camera).y);
    if (down !== shown) container.style.setProperty('--horizon', `${(shown = down)}%`);
  };

  /**
   * Keeps an animal in the picture wherever it goes, together with the other one when that is
   * near, and both of them in the sunlight. When they do something `together`, it makes sure that
   * both can be seen. Call every frame.
   */
  const follow = (dt: number, one: Spot, other: Spot, together = false) => {
    const { target } = controls;
    const [here, there] = [one, other].map(({ x, y = 0, z }) => new THREE.Vector3(x, y, z));
    const apart = here.distanceTo(there);
    const middle = here.clone().lerp(there, 0.5);
    const share = 1 - THREE.MathUtils.smoothstep(apart, 4, 6);
    const pig = here.lerp(middle, share);
    const step = pig.clone().setY(pig.y + EYES).sub(target).multiplyScalar(1 - Math.exp(-4.5 * dt));
    target.add(step);
    camera.position.add(step);
    controls.update();
    const across = (2 * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)) * controls.getDistance() * camera.aspect) / zoomOut();
    const fits = together ? Math.min(1, across / (apart + 3.2)) : 1;
    if (Math.abs(fits - room) > 0.001) {
      room += (fits - room) * (1 - Math.exp(-3 * dt));
      camera.zoom = zoomOut() * (1 + closer) * room;
      camera.updateProjectionMatrix();
    }
    camera.updateMatrixWorld();
    [fog.near, fog.far] = haze.map((far) => far + controls.getDistance());
    placeSky();
    sun.target.position.copy(middle);
    sun.position.copy(middle).add(light);
    const reach = apart / 2 + 2.5;
    Object.assign(sun.shadow.camera, { left: -reach, right: reach, bottom: -reach, top: reach });
    sun.shadow.camera.updateProjectionMatrix();
    scenery?.update(dt, pig, camera, [one, other]);
  };

  return { renderer, scene, camera, setCovered, setSharpness, setGrass, controls, enter, follow, punch };
}
