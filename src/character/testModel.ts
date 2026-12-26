import { readFileSync } from 'node:fs';
import * as THREE from 'three';
import { DEFAULT_SHAPE, shapePositions } from './bodyShape';
import { applyPose, createSkeleton, fitSkeleton, type Pose } from './rig';

/** Reads the real model without a browser (tests only). */
export function readTestModel() {
  const file = readFileSync(new URL('../assets/guinea-pig/cavia.glb', import.meta.url));
  const jsonLength = file.readUInt32LE(12);
  const json = JSON.parse(file.toString('utf8', 20, 20 + jsonLength));
  const binary = file.subarray(28 + jsonLength);

  const read = (accessor: number) => {
    const { byteOffset, byteLength } = json.bufferViews[json.accessors[accessor].bufferView];
    return new Uint8Array(binary.subarray(byteOffset, byteOffset + byteLength)).slice().buffer;
  };
  const { attributes, indices } = json.meshes[0].primitives[0];
  return {
    positions: new Float32Array(read(attributes.POSITION)),
    index: new Uint16Array(read(indices)),
    bones: new Uint8Array(read(attributes.JOINTS_0)),
    weights: new Float32Array(read(attributes.WEIGHTS_0)),
  };
}

const { positions, bones: indices, weights } = readTestModel();

/** Where every vertex goes, or only the ones in `some`, which is quicker. */
export function posed(pose: Pose, shape = DEFAULT_SHAPE, some?: Set<number>): THREE.Vector3[] {
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(shapePositions(positions, shape), 3));
  geometry.setAttribute('skinIndex', new THREE.BufferAttribute(indices, 4));
  geometry.setAttribute('skinWeight', new THREE.BufferAttribute(weights, 4));
  const { bones, skeleton } = createSkeleton(DEFAULT_SHAPE);
  const mesh = new THREE.SkinnedMesh(geometry);
  mesh.add(bones.root);
  mesh.bind(skeleton, new THREE.Matrix4());
  // The animal stands on the floor inside a moved group, as in the app.
  const group = new THREE.Group().add(mesh);
  group.position.y = 0.77;
  group.updateMatrixWorld(true);
  fitSkeleton(bones, skeleton, shape);
  applyPose(bones, pose);
  group.updateMatrixWorld(true);
  return Array.from({ length: positions.length / 3 }, (_, v) => {
    const point = new THREE.Vector3().fromBufferAttribute(geometry.getAttribute('position'), v);
    return !some || some.has(v) ? mesh.applyBoneTransform(v, point) : point;
  });
}

export const lowest = (points: THREE.Vector3[]) => points.reduce((low, point) => Math.min(low, point.y), Infinity);
