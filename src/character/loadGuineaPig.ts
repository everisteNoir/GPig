import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import modelUrl from '../assets/guinea-pig/cavia.glb?url';
import type { Breed } from './breeds';
import { shapePoint, shapePositions, weldedNormals, weldIds, type BodyShape } from './bodyShape';
import { createCoat } from './coat';
import type { CoatSettings } from './coatSettings';
import { createEyes, type Look } from './eyes';
import { createFur, furAmounts, type FurQuality } from './fur';
import { LANDMARKS, type Point } from './guineaPigConfig';
import { createOutfit, type Outfit } from './outfit';
import { applyPose, BONE_NAMES, createSkeleton, fitSkeleton, settled, type Pose } from './rig';
import { createSoftBody, lumpsOf, sagOf, softnessOf } from './softBody';
import { createWhiskers } from './whiskers';

export interface GuineaPig {
  object: THREE.Object3D;
  setShape(shape: BodyShape): void;
  setPose(pose: Pose): void;
  /** Call every frame once it is posed and placed: its fat jiggles. Returns how far the belly has swung up. */
  jiggle(dt: number): number;
  wear(outfit: Outfit): void;
  /** Call every frame once it is posed and placed: clothes flutter at `forward` units per second. What it holds in its mouth is put away while it is `eating`. */
  flutter(dt: number, forward: number, up: number, eating: boolean): void;
  setEyes(look: Look): void;
  /** Call every frame, before rendering. */
  update(camera: THREE.Camera): void;
  /** Puts the animal on the floor at `x`, `z`, facing `heading` radians from +Z. The floor may be up at `y`, and rise by `tilt` radians. */
  place(x: number, z: number, heading: number, y?: number, tilt?: number): void;
  /** Where the mouth is in the world right now, written into `target`. */
  mouth(target: THREE.Vector3): THREE.Vector3;
  /** The same for the middle of its head. */
  face(target: THREE.Vector3): THREE.Vector3;
  /** The top of its head, or of its hat, in the world: where that is and which way is up. */
  crown(target: THREE.Matrix4): THREE.Matrix4;
  /** Points all over it, as it is posed right now, in the world: one in every `step` of its mesh. */
  outline(step: number): THREE.Vector3[];
  /**
   * Where a ray touches the animal, if it does: `base` is the spot on the original
   * model, `at` the same spot as it is shaped now, in the mesh's own space, and `away`
   * how far along the ray it is.
   */
  pick(raycaster: THREE.Raycaster): { base: Point; at: THREE.Vector3; away: number } | null;
  /**
   * Call every frame with the spot being touched, if any: the soft body gives there,
   * and the hairs under the hand lie down and follow `lean`.
   */
  feel(dt: number, at: THREE.Vector3 | null, lean: THREE.Vector3): void;
  /** The squish can be turned off on weaker devices. */
  setSquish(on: boolean): void;
  setFur(quality: FurQuality): void;
  setCoat(settings: CoatSettings): void;
  /** The picture used by the 'custom' pattern. */
  setCoatImage(image: ImageBitmap | null): void;
}

type Part = THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>;
export interface Model {
  skin: Part;
  /** The inside of the mouth. */
  mouth: Part;
}

/** Loads the model that every guinea pig is made from. */
export async function loadModel(anisotropy: number): Promise<Model> {
  const gltf = await new GLTFLoader().loadAsync(modelUrl);
  const [skin, mouth] = ['GuineaPig', 'Mouth'].map((name) => gltf.scene.getObjectByName(name) as Part);
  // The file has no normals, which the loader takes to mean flat facets. They are worked out for each animal instead.
  skin.material.flatShading = mouth.material.flatShading = false;
  if (skin.material.map) skin.material.map.anisotropy = anisotropy;
  return { skin, mouth };
}

/** The lining of the mouth, the teeth and the tongue. */
function createInside({ geometry: { attributes, index }, material }: Part) {
  const base = attributes.position.array as Float32Array;
  const weld = weldIds(base);
  const geometry = new THREE.BufferGeometry().setIndex(index);
  for (const name of ['color', 'skinIndex', 'skinWeight']) geometry.setAttribute(name, attributes[name]);
  const mesh = new THREE.SkinnedMesh(geometry, material);
  mesh.frustumCulled = false;
  mesh.receiveShadow = true;
  return {
    mesh,
    fit(shape: BodyShape) {
      const shaped = shapePositions(base, shape);
      geometry.setAttribute('position', new THREE.BufferAttribute(shaped, 3));
      geometry.setAttribute('normal', new THREE.BufferAttribute(weldedNormals(weld, shaped, index!.array), 3));
    },
  };
}

export function createGuineaPig(model: Model, breed: Breed, shape: BodyShape): GuineaPig {
  const [geometry, material] = [model.skin.geometry.clone(), model.skin.material.clone()];
  // These positions are never changed: every deformation is derived from them.
  const base = geometry.getAttribute('position').array as Float32Array;
  const weld = weldIds(base);
  const index = geometry.getIndex()!.array;
  const positions = new THREE.BufferAttribute(new Float32Array(base.length), 3);
  const normals = new THREE.BufferAttribute(new Float32Array(base.length), 3);
  geometry.setAttribute('basePosition', new THREE.BufferAttribute(base, 3));
  geometry.setAttribute('position', positions);
  geometry.setAttribute('normal', normals);
  geometry.setAttribute('furAmount', new THREE.BufferAttribute(furAmounts(base, breed.fluff), 1));
  const [carriers, weights] = [geometry.getAttribute('skinIndex').array, geometry.getAttribute('skinWeight').array];
  geometry.setAttribute('sag', new THREE.BufferAttribute(sagOf(base, carriers, weights), 2));
  geometry.setAttribute('lumps', new THREE.BufferAttribute(lumpsOf(base, carriers, weights), 3));
  geometry.setAttribute('softness', new THREE.BufferAttribute(softnessOf(base), 1));

  const coat = createCoat();
  const eyes = createEyes(material, geometry, base, coat);
  const softBody = createSoftBody();
  const paint = material.onBeforeCompile;
  material.onBeforeCompile = (shader, renderer) => {
    paint.call(material, shader, renderer);
    softBody.patch(shader);
  };
  const whiskers = createWhiskers(base);

  const { bones, skeleton } = createSkeleton(shape);
  const mesh = new THREE.SkinnedMesh(geometry, material);
  mesh.add(bones.root);
  mesh.bind(skeleton, new THREE.Matrix4());
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  mesh.frustumCulled = false;
  // The shadow has to dent with the skin, or the hollow would lie in its own shadow.
  mesh.customDepthMaterial = new THREE.MeshDepthMaterial();
  mesh.customDepthMaterial.onBeforeCompile = softBody.patch;
  bones.head.add(whiskers.mesh);
  const inside = createInside(model.mouth);
  inside.mesh.bind(skeleton, new THREE.Matrix4());
  mesh.add(inside.mesh);
  const outfit = createOutfit(mesh, bones, coat, softBody);
  // The mouth relative to the head bone.
  const mouth = new THREE.Vector3();
  const face = new THREE.Vector3();
  // It turns about the middle of its body, this far along Z from the model's origin.
  let middle = 0;

  /** Rebuilds everything that depends on the body's shape, always from the original model. */
  function setShape(next: BodyShape) {
    const shaped = shapePositions(base, next);
    positions.array.set(shaped);
    normals.array.set(weldedNormals(weld, shaped, index));
    positions.needsUpdate = normals.needsUpdate = true;
    geometry.computeBoundingBox();
    geometry.computeBoundingSphere();
    const { min, max } = geometry.boundingBox!;
    middle = (min.z + max.z) / 2;

    fitSkeleton(bones, skeleton, next);
    softBody.fatten(next);
    // The head bone's resting place in the mesh's own space.
    const headPivot = new THREE.Vector3().setFromMatrixPosition(skeleton.boneInverses[BONE_NAMES.indexOf('head')].clone().invert());
    eyes.fit(next, headPivot);
    whiskers.fit(shaped, headPivot);
    inside.fit(next);
    outfit.fit(next, headPivot);
    mouth.set(...shapePoint(LANDMARKS.mouth, next)).sub(headPivot);
    face.set(...shapePoint([0, 0.2, 0.85], next)).sub(headPivot);
  }
  setShape(shape);

  // Rays are tested against the un-posed surface: it is cheap, and a head that turns
  // towards the hand cannot change what the hand is touching.
  const surface = new THREE.Mesh(geometry);

  const object = new THREE.Group();
  object.position.y = -LANDMARKS.groundY;
  object.add(mesh);

  /** Every coat of fur it has had. They share one shader, which would take a second to build again if all were gone. */
  const furs = new Map<FurQuality, THREE.Group>();
  let squish = true;
  return {
    object,
    setShape,
    setPose(pose) {
      applyPose(bones, { ...pose, earLeft: pose.earLeft + breed.droop, earRight: pose.earRight + breed.droop });
      whiskers.twitch(pose.nose);
      inside.mesh.visible = pose.gape > 0.01 || pose.chew > 0.05 || pose.tongue > 0.01;
      softBody.settle(settled(pose));
    },
    jiggle: (dt) => softBody.jiggle(dt, bones),
    wear: outfit.wear,
    flutter: outfit.update,
    setEyes: eyes.set,
    update: (camera) => eyes.look(bones.head, camera),
    place(x, z, heading, y = 0, tilt = 0) {
      const [lean, tall] = [Math.sin(tilt) * LANDMARKS.groundY, -Math.cos(tilt) * LANDMARKS.groundY];
      // At rest the two offsets cancel out.
      object.position.set(x + Math.sin(heading) * lean, y + tall, z + middle + Math.cos(heading) * lean);
      object.rotation.set(-tilt, heading, 0, 'YXZ');
      mesh.position.z = -middle;
    },
    mouth(target) {
      bones.head.updateWorldMatrix(true, false);
      return target.copy(mouth).applyMatrix4(bones.head.matrixWorld);
    },
    face(target) {
      bones.head.updateWorldMatrix(true, false);
      return target.copy(face).applyMatrix4(bones.head.matrixWorld);
    },
    crown: outfit.crown,
    outline(step) {
      // (Unlike updateWorldMatrix, this brings the skin along.)
      object.updateMatrixWorld(true);
      const points = [];
      for (let v = 0; v < geometry.attributes.position.count; v += step) points.push(mesh.getVertexPosition(v, new THREE.Vector3()).applyMatrix4(mesh.matrixWorld));
      return points;
    },
    pick(raycaster) {
      // The body is lower or higher than the mesh was made; the rays have to follow.
      const sunk = bones.hips.position.y - (bones.hips.userData.rest as THREE.Vector3).y;
      surface.matrixWorld.copy(mesh.matrixWorld).multiply(new THREE.Matrix4().makeTranslation(0, sunk, 0));
      const [hit] = raycaster.intersectObject(surface, false);
      if (!hit?.face || !hit.barycoord) return null;
      const { a, b, c } = hit.face;
      const { x, y, z } = hit.barycoord;
      const spot = [0, 1, 2].map((axis) => base[a * 3 + axis] * x + base[b * 3 + axis] * y + base[c * 3 + axis] * z) as unknown as Point;
      // (surface.worldToLocal would reset the matrix set above.)
      return { base: spot, at: hit.point.applyMatrix4(surface.matrixWorld.clone().invert()), away: hit.distance };
    },
    feel(dt, at, lean) {
      softBody.step(dt, squish ? at : null);
      coat.furUniforms.uLean.value.copy(lean);
    },
    setSquish: (on) => (squish = on),
    setFur(quality) {
      let fur = furs.get(quality);
      if (!fur) {
        furs.set(quality, (fur = createFur(mesh, quality, coat, softBody)));
        mesh.add(fur);
      }
      for (const other of furs.values()) other.visible = other === fur;
    },
    setCoat: (settings) => coat.apply(settings),
    setCoatImage: (image) => coat.setImage(image),
  };
}
