import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import {
  createDisguise, createDonut, createFriedEgg, createGooglyEyes, createHeartGlasses, createPropellerCap, createRubberDuck,
  createSantaHat, createScarf, createSiren, createSunglasses, createTrafficCone, createWatermelon, createWing, NECK, painted, WAIST, type Accessory,
} from './accessories';
import { shapePoint, type BodyShape } from './bodyShape';
import type { Coat } from './coat';
import { LANDMARKS, type Point } from './guineaPigConfig';
import type { BoneName } from './rig';
import type { SoftBody } from './softBody';

export const HATS = {
  none: 'None', santa: 'Santa hat', cape: 'Hamster cape', propeller: 'Propeller cap', egg: 'Fried egg',
  watermelon: 'Watermelon helmet', cone: 'Traffic cone', duck: 'Rubber duck', siren: 'Alarm light',
} as const;
export const GLASSES = { none: 'None', sun: 'Sunglasses', hearts: 'Heart glasses', disguise: 'Disguise', googly: 'Googly eyes' } as const;
export const EXTRAS = { none: 'None', scarf: 'Winter scarf', donut: 'Donut ring', wings: 'Angel wings' } as const;
export interface Outfit {
  /** What it wears on its head. The cape has a hood, so it cannot go with a hat. */
  hat: keyof typeof HATS;
  glasses: keyof typeof GLASSES;
  /** What it wears round its body. */
  extra: keyof typeof EXTRAS;
}
export const NO_OUTFIT: Outfit = { hat: 'none', glasses: 'none', extra: 'none' };

/** Reads a saved outfit; anything missing or unknown is left off. */
export function parseOutfit(json: string | null): Outfit {
  try {
    const saved = JSON.parse(json ?? '') as Record<string, unknown>;
    const known = <T extends object>(names: T, value: unknown) => (typeof value === 'string' && Object.hasOwn(names, value) ? value : 'none') as keyof T;
    // There used to be only sunglasses, on or off.
    return { hat: known(HATS, saved.hat), glasses: saved.glasses === true ? 'sun' : known(GLASSES, saved.glasses), extra: known(EXTRAS, saved.extra) };
  } catch {
    return { ...NO_OUTFIT };
  }
}

/**
 * Where the cape is, at a point of the original model: how far inside its edge, or
 * negative outside it. It leaves the face free and ends above the legs.
 */
export const GARMENT = /* glsl */ `
float capeEdge(vec3 p) {
  float face = 0.8 - 0.2 * (1.0 - smoothstep(-0.4, 0.2, p.y)) - p.z;
  float hem = p.y + 0.3 + 0.025 * cos((p.z + p.x) * 17.0) - 0.12 * (1.0 - smoothstep(-1.45, -1.0, p.z));
  return min(face, hem);
}
`;

/** What the real ears take up, which is cut out under the hood and patched over. */
const [EAR_X, EAR_Y, EAR_Z] = LANDMARKS.earCenters[0];
const FROM_EAR = `distance(vec3(abs(vBase.x), vBase.yz), vec3(${EAR_X}, ${EAR_Y}, ${EAR_Z}))`;
export const ON_EAR = `${FROM_EAR} < 0.185`;
const CLOTH = new THREE.Color(0.72, 0.27, 0.05);

/** What the cape's hood carries: round ears and a sleepy little face, and the patches over the real ears. */
function createHood() {
  const [pieces, patches]: THREE.BufferGeometry[][] = [[], []];
  for (const side of [-1, 1]) {
    const patch = new THREE.SphereGeometry(1, 24, 16).scale(0.215, 0.235, 0.1).rotateX(-0.6).rotateY(side * 1.35).translate(side * 0.448, 0.54, 0.667);
    patches.push(painted(patch, CLOTH.clone().multiplyScalar(0.96)));
    const ear = (size: number, forward: number) =>
      new THREE.SphereGeometry(size, 20, 14).scale(1, 1, 0.42).translate(0, 0, forward).rotateX(-0.25).rotateY(side * 0.35).translate(side * 0.38, 0.79, 0.52);
    pieces.push(painted(ear(0.145, 0), 0xd98a3d), painted(ear(0.1, 0.035), 0xfbe6c8));
    pieces.push(painted(new THREE.SphereGeometry(0.034, 14, 10).translate(side * 0.15, 0.735, 0.715), 0x2a1a14));
    pieces.push(painted(new THREE.SphereGeometry(0.011, 8, 6).translate(side * 0.15 + 0.012, 0.762, 0.733), 0xffffff));
    pieces.push(painted(new THREE.SphereGeometry(0.045, 12, 8).scale(1, 0.35, 0.8).translate(side * 0.25, 0.722, 0.755), 0xf3a08c));
  }
  pieces.push(painted(new THREE.SphereGeometry(0.026, 12, 8).scale(1.2, 0.8, 1).translate(0, 0.715, 0.775), 0xd9776c));
  return [mergeGeometries(pieces), mergeGeometries(patches)];
}

/** The cape is the body's own surface once more, a little further out, so it moves and stretches with it. */
function createCape(mesh: THREE.SkinnedMesh, coat: Coat, softBody: SoftBody, uBreeze: { value: THREE.Vector3 }): THREE.SkinnedMesh {
  const material = new THREE.MeshLambertMaterial({ side: THREE.DoubleSide });
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, { uBreeze, uFurLength: coat.furUniforms.uFurLength });
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>\nattribute vec3 basePosition;\nuniform vec3 uBreeze;\nuniform float uFurLength;\nvarying vec3 vBase;\n${GARMENT}`)
      .replace(
        '#include <beginnormal_vertex>',
        `#include <beginnormal_vertex>
        // It falls in folds towards the hem, wherever it hangs free.
        float loose = (1.0 - smoothstep(0.0, 0.42, basePosition.y + 0.3)) * (1.0 - smoothstep(0.3, 0.6, basePosition.z));
        float fold = (basePosition.z + basePosition.x * 0.8) * 17.0;
        objectNormal = normalize(objectNormal - vec3(0.55, 0.0, 0.7) * cos(fold) * 0.6 * loose);`,
      )
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        vBase = basePosition;
        // Tight round the ears, so that the edge there stays under the patch.
        transformed += normal * (uFurLength * 0.7 + 0.03) * smoothstep(0.17, 0.34, ${FROM_EAR});
        transformed += vec3(normal.x, 0.0, normal.z) * loose * (0.05 + 0.022 * sin(fold));
        // Its hem lags behind and flaps.
        transformed.y += loose * uBreeze.x * (0.7 + 0.3 * sin(uBreeze.z * 11.0 + basePosition.z * 5.0));
        transformed.z -= loose * uBreeze.y;`,
      );
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\nvarying vec3 vBase;\n${GARMENT}`)
      .replace(
        '#include <map_fragment>',
        `float inside = capeEdge(vBase);
        if (inside < 0.0 || ${ON_EAR}) discard;
        vec3 cream = vec3(0.93, 0.79, 0.58);
        vec3 cloth = vec3(${CLOTH.toArray().join(', ')});
        // A darker stripe down the back, as a hamster has, and a pale muzzle on the hood.
        cloth = mix(cloth, vec3(0.42, 0.13, 0.03), 0.75 * (1.0 - smoothstep(0.05, 0.1, abs(vBase.x))) * smoothstep(0.3, 0.4, vBase.y) * (1.0 - smoothstep(0.35, 0.42, vBase.z)));
        cloth = mix(cloth, cream, 1.0 - smoothstep(0.13, 0.16, length((vBase - vec3(0.0, 0.6, 0.79)) * vec3(0.7, 1.0, 1.0))));
        cloth = mix(cream, cloth, smoothstep(0.045, 0.055, inside));
        // Plush: a soft irregular nap.
        float nap = fract(sin(dot(floor(vBase * 130.0), vec3(12.9898, 78.233, 37.719))) * 43758.5453);
        diffuseColor.rgb = cloth * (0.86 + 0.2 * nap) * (gl_FrontFacing ? 1.0 : 0.6);`,
      );
    softBody.patch(shader);
  };
  const cape = new THREE.SkinnedMesh(mesh.geometry, material);
  cape.bind(mesh.skeleton, mesh.bindMatrix);
  cape.receiveShadow = true;
  cape.frustumCulled = false;
  // Before the fur, which it hides.
  cape.renderOrder = -100;
  return cape;
}

/** Something made of cloth or rubber: the loose part of it hangs on a spring in the world, and is late for everything. */
function createLoose({ geometry, tip }: Accessory, reach: number, shine = 0) {
  const uTip = { value: new THREE.Vector3() };
  const material = shine
    ? new THREE.MeshPhongMaterial({ vertexColors: true, shininess: shine, specular: 0x8890a0, side: THREE.DoubleSide })
    : new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide });
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uTip = uTip;
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute float sway;\nuniform vec3 uTip;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\ntransformed += uTip * sway;');
  };
  const mesh = new THREE.Mesh(geometry, material);
  mesh.castShadow = true;
  const rest = new THREE.Vector3();
  const at = new THREE.Vector3(Infinity, 0, 0);
  const speed = new THREE.Vector3();
  const pull = new THREE.Vector3();
  const turn = new THREE.Quaternion();
  return {
    mesh,
    update(dt: number) {
      if (!mesh.visible) return;
      mesh.updateWorldMatrix(true, false);
      rest.copy(tip).applyMatrix4(mesh.matrixWorld);
      if (!(at.distanceTo(rest) < 1)) {
        at.copy(rest);
        speed.set(0, 0, 0);
      }
      const steps = Math.ceil(dt * 240);
      for (let i = 0; i < steps; i++) {
        pull.copy(rest).sub(at).multiplyScalar(170).addScaledVector(speed, -5);
        speed.addScaledVector(pull, dt / steps);
        at.addScaledVector(speed, dt / steps);
      }
      uTip.value.copy(at).sub(rest).clampLength(0, reach).applyQuaternion(mesh.getWorldQuaternion(turn).invert());
    },
  };
}

/** Everything it can put on. */
export function createOutfit(mesh: THREE.SkinnedMesh, bones: Record<BoneName, THREE.Bone>, coat: Coat, softBody: SoftBody) {
  const uBreeze = { value: new THREE.Vector3() };
  const cloth = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide });
  // All of it is made in the original model's space, then hung on the head.
  const onHead = new THREE.Group();
  const { cap, propeller, height } = createPropellerCap();
  const siren = createSiren();
  const place = (loose: ReturnType<typeof createLoose>, y: number, z: number, [x, turn, lean]: Point) => {
    loose.mesh.position.set(0, y, z);
    loose.mesh.rotation.set(x, turn, lean);
    return loose;
  };
  const hats = {
    santa: place(createLoose(createSantaHat(), 0.26), 0.7, 0.55, [0.12, 0, -0.1]),
    propeller: place(createLoose(cap, 0), 0.63, 0.56, [0.12, 0, -0.06]),
    egg: place(createLoose(createFriedEgg(), 0.09, 60), 0.73, 0.55, [0.14, 0.5, 0]),
    watermelon: place(createLoose(createWatermelon(), 0, 30), 0.6, 0.5, [-0.05, 0, 0]),
    cone: place(createLoose(createTrafficCone(), 0.2), 0.74, 0.54, [0.08, 0.35, -0.12]),
    duck: place(createLoose(createRubberDuck(), 0.16, 50), 0.7, 0.55, [0.06, 0, 0.05]),
    siren: place(createLoose(siren.socket, 0, 40), 0.69, 0.55, [0.08, 0, 0]),
  };
  const rotor = new THREE.Mesh(propeller, cloth);
  rotor.position.y = height;
  hats.propeller.mesh.add(rotor);
  const lamp = new THREE.MeshPhongMaterial({ color: 0xc4100c, emissive: 0xff1408, shininess: 90, specular: 0xffb0a0, transparent: true, opacity: 0.8 });
  const dome = new THREE.Mesh(siren.dome, lamp);
  const beams = new THREE.Mesh(siren.beams, new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, side: THREE.DoubleSide, fog: false }));
  dome.renderOrder = 11;
  beams.renderOrder = 12;
  hats.siren.mesh.add(dome, beams);
  const glasses = {
    sun: createLoose(createSunglasses(), 0, 90),
    hearts: createLoose(createHeartGlasses(), 0, 90),
    disguise: createLoose(createDisguise(), 0, 12),
    googly: createLoose(createGooglyEyes(), 0.085, 90),
  };
  const [hood, patches] = createHood().map((geometry) => new THREE.Mesh(geometry, cloth));
  onHead.add(hood, patches, ...[...Object.values(hats), ...Object.values(glasses)].map((loose) => loose.mesh));
  bones.head.add(onHead);
  const cape = createCape(mesh, coat, softBody, uBreeze);
  mesh.add(cape);

  // The rest goes round its middle, its neck and on its back.
  const donut = createLoose(createDonut(), 0, 40);
  bones.hips.add(donut.mesh);
  const scarf = createLoose(createScarf(), 0.24);
  bones.chest.add(scarf.mesh);
  const back = new THREE.Group();
  const wing = createWing();
  const wings = [1, -1].map((side) => {
    const one = new THREE.Mesh(wing, cloth);
    one.scale.x = side;
    one.position.x = side * 0.1;
    one.castShadow = true;
    back.add(one);
    return { side, one };
  });
  bones.chest.add(back);
  const loose = [...Object.values(hats), ...Object.values(glasses), donut, scarf];

  let lift = 0;
  let flap = 0;
  let sweep = 0;

  const wear = (outfit: Outfit) => {
    for (const [name, { mesh: hat }] of Object.entries(hats)) hat.visible = outfit.hat === name;
    for (const [name, { mesh: pair }] of Object.entries(glasses)) pair.visible = outfit.glasses === name;
    hood.visible = patches.visible = cape.visible = outfit.hat === 'cape';
    donut.mesh.visible = outfit.extra === 'donut';
    scarf.mesh.visible = outfit.extra === 'scarf';
    back.visible = outfit.extra === 'wings';
    coat.furUniforms.uDressed.value = outfit.hat === 'cape' ? 1 : 0;
    coat.alarm.set(0, 0, 0);
  };
  wear(NO_OUTFIT);

  const onTop = [...Object.values(hats).map((hat) => hat.mesh), hood].map((mesh) => ({ mesh, y: mesh.position.y }));
  /** Puts a ring that was made for the original body round the body it has now. */
  const encircle = (ring: THREE.Object3D, { x, y, z }: { x: number; y: number; z: number }, shape: BodyShape, bone: THREE.Bone) => {
    const [side, top, bottom] = ([[x, 0, z], [0, y, z], [0, -y, z]] as Point[]).map((point) => shapePoint(point, shape));
    ring.scale.set(side[0] / x, (top[1] - bottom[1]) / (2 * y), 1);
    ring.position.set(0, (top[1] + bottom[1]) / 2, side[2]).sub(bone.userData.pivot as THREE.Vector3);
  };

  return {
    wear,
    fit(shape: BodyShape, headPivot: THREE.Vector3) {
      // The face keeps its shape and only moves along with a longer body.
      const [, , z] = shapePoint(LANDMARKS.nose, shape);
      onHead.position.set(0, 0, z - LANDMARKS.nose[2] + 0.12 * shape.face).sub(headPivot);
      // A silly face has a higher forehead, lower ears, and its eyes are further apart.
      patches.position.y = -0.1 * shape.face;
      patches.scale.x = 1 + 0.18 * shape.face;
      for (const { mesh: hat, y } of onTop) hat.position.y = y + 0.1 * shape.face;
      for (const { mesh: pair } of Object.values(glasses)) pair.scale.set(1 + 0.34 * shape.face, 1 + 0.12 * shape.face, 1);
      encircle(donut.mesh, WAIST, shape, bones.hips);
      encircle(scarf.mesh, NECK, shape, bones.chest);
      back.position.set(...shapePoint([0, 0.66, 0.02], shape)).sub(bones.chest.userData.pivot as THREE.Vector3);
    },
    /** Call every frame. `forward` is how fast it goes, `up` how far its belly has swung up. */
    update(dt: number, forward: number, up: number) {
      const flying = Math.min(1, forward / 4.8);
      if (cape.visible) {
        lift += (0.1 * flying - lift) * (1 - Math.exp(-5 * dt));
        uBreeze.value.set(lift + 0.9 * up, 0.7 * lift, uBreeze.value.z + dt);
      }
      // Both turn lazily at rest and in earnest on a run.
      if (hats.propeller.mesh.visible) rotor.rotation.y += dt * (1.5 + 32 * flying);
      if (hats.siren.mesh.visible) {
        sweep += dt * 7;
        beams.rotation.y = sweep;
        // Two beams go round, so the light passes any one spot twice in a turn.
        const flash = 0.6 + 0.4 * Math.sin(sweep * 2);
        lamp.emissiveIntensity = 0.25 + 0.9 * flash;
        coat.alarm.set(Math.sin(sweep), Math.cos(sweep), 1);
      }
      if (back.visible) {
        flap += dt * (1.6 + 24 * flying);
        for (const { side, one } of wings) one.rotation.set(0.1, side * (0.75 - 0.25 * flying), side * ((0.1 + 0.4 * flying) * Math.sin(flap) - 0.05 + 0.12 * flying));
      }
      for (const one of loose) one.update(dt);
    },
  };
}
