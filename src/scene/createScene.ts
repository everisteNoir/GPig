import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import type { Scenery, Space } from '../spaces/space';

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
  controls.target.set(0, 0.7, 0);
  controls.enablePan = false;
  controls.enableDamping = true;
  controls.minDistance = 3;
  controls.maxDistance = 17;
  controls.minPolarAngle = 0.35;
  controls.maxPolarAngle = Math.PI * 0.48;

  const ambient = new THREE.HemisphereLight();
  const sun = new THREE.DirectionalLight();
  sun.castShadow = true;
  sun.shadow.mapSize.set(1024, 1024);
  sun.shadow.camera.left = sun.shadow.camera.bottom = -2.5;
  sun.shadow.camera.right = sun.shadow.camera.top = 2.5;
  sun.shadow.normalBias = 0.03;
  sun.shadow.radius = 4;
  scene.add(ambient, sun, sun.target);

  let scenery: Scenery | null = null;
  let haze: Space['mood']['fog'] = [0, 0];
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
    scenery = build(renderer.capabilities.getMaxAnisotropy());
    scene.add(...scenery.objects);
    setGrass(grass);
    // The viewer comes along, without a journey.
    const { target } = controls;
    camera.position.x += pen.home.x - target.x;
    camera.position.z += pen.home.z - target.z;
    target.set(pen.home.x, target.y, pen.home.z);
  };

  // Part of the window covered by a panel; the animal is framed in what is left.
  let covered = { right: 0, bottom: 0 };
  const resize = () => {
    const { clientWidth, clientHeight } = container;
    renderer.setSize(clientWidth, clientHeight);
    camera.aspect = clientWidth / clientHeight;
    // Keep the whole animal visible on narrow windows.
    camera.zoom = Math.min((clientHeight - covered.bottom) / clientHeight, (clientWidth - covered.right) / clientHeight / 1.1, 1);
    camera.setViewOffset(clientWidth, clientHeight, covered.right / 2, covered.bottom / 2, clientWidth, clientHeight);
  };
  new ResizeObserver(resize).observe(container);
  resize();

  const setCovered = (right: number, bottom: number) => {
    covered = { right, bottom };
    resize();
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

  /** Keeps the animal in the picture and in the sunlight wherever it goes. Call every frame. */
  const follow = (dt: number, pig: { x: number; z: number }) => {
    const { target } = controls;
    const ease = 1 - Math.exp(-4.5 * dt);
    const [dx, dz] = [(pig.x - target.x) * ease, (pig.z - target.z) * ease];
    target.x += dx;
    target.z += dz;
    camera.position.x += dx;
    camera.position.z += dz;
    controls.update();
    camera.updateMatrixWorld();
    [fog.near, fog.far] = haze.map((far) => far + controls.getDistance());
    placeSky();
    sun.target.position.set(pig.x, 0, pig.z);
    sun.position.set(pig.x + 3, 5, pig.z + 3);
    scenery?.update(dt, pig, camera);
  };

  return { renderer, scene, camera, setCovered, setSharpness, setGrass, controls, enter, follow };
}
