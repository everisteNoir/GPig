import * as THREE from 'three';
import { FIGHT } from '../behavior/fight';
import type { Stand } from '../behavior/pen';
import { smoothstep } from '../character/math';

const PUFFS = 11;
/** Stars that fly off at each blow, and that circle over each head afterwards. */
const SPARKS = 5;
const DIZZY = 3;
const FLIGHT = 0.55;
const BLOWS = [...FIGHT.butts, ...FIGHT.blows];

function star(): THREE.BufferGeometry {
  const points = Array.from({ length: 10 }, (_, i) => {
    const [turn, out] = [(i * Math.PI) / 5, i % 2 ? 0.45 : 1];
    return new THREE.Vector2(Math.sin(turn) * out, Math.cos(turn) * out);
  });
  return new THREE.ShapeGeometry(new THREE.Shape(points));
}

/**
 * The cloud of dust and the stars of a cartoon squabble. All of it is flat and faces the viewer.
 * Behind each pale disc lies a slightly larger dark one: together they draw one line round the whole cloud.
 */
export function createBrawl(scene: THREE.Scene) {
  const puffs = new THREE.InstancedMesh(new THREE.CircleGeometry(1, 28), new THREE.MeshBasicMaterial(), PUFFS * 2);
  const [pale, dark] = [new THREE.Color(0xf7eedd), new THREE.Color(0x8a6f4e)];
  for (let i = 0; i < PUFFS * 2; i++) puffs.setColorAt(i, i < PUFFS ? pale : dark);
  // Strokes that make it look like a whirl.
  const curls = new THREE.InstancedMesh(new THREE.RingGeometry(0.93, 1, 20, 1, 0.4, 2.1), new THREE.MeshBasicMaterial({ color: 0xc9b08a }), PUFFS);
  const stars = new THREE.InstancedMesh(star(), new THREE.MeshBasicMaterial({ color: 0xffcf2e, side: THREE.DoubleSide }), BLOWS.length * SPARKS + 2 * DIZZY);
  const all = new THREE.Group().add(puffs, curls, stars);
  for (const one of [puffs, curls, stars]) one.frustumCulled = false;
  all.visible = false;
  scene.add(all);
  const one = new THREE.Object3D();
  const [centre, right, up, near] = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];

  /** Call every frame: `t` is how many seconds they have been at it, or null when they get along. */
  return (t: number | null, places: readonly Stand[], camera: THREE.Camera) => {
    all.visible = t !== null;
    if (t === null) return;
    const middle = { x: (places[0].x + places[1].x) / 2, z: (places[0].z + places[1].z) / 2 };
    const size = smoothstep(FIGHT.cloud - 0.2, FIGHT.cloud + 0.1, t) * (1 - smoothstep(FIGHT.over - 0.1, FIGHT.over + 0.4, t));
    puffs.visible = curls.visible = size > 0;
    camera.matrixWorld.extractBasis(right, up, near);
    // Drawn anew twelve times a second, like a cartoon.
    const beat = Math.floor(t * 12);
    for (let i = 0; i < PUFFS; i++) {
      // One in the middle and the others round it.
      const turn = (i / (PUFFS - 1)) * Math.PI * 2 + beat * 0.12;
      const out = i === PUFFS - 1 ? 0 : 0.92 + 0.13 * Math.sin(beat * 2.1 + i * 1.7);
      const radius = (out ? 0.47 + 0.09 * Math.sin(beat * 2.7 + i * 2.3) : 0.95) * size;
      const put = (mesh: THREE.InstancedMesh, index: number, scale: number, depth: number, spin = 0) => {
        centre.set(middle.x, 0.95, middle.z).addScaledVector(right, Math.cos(turn) * out * 1.25 * size).addScaledVector(up, Math.sin(turn) * out * 0.72 * size);
        one.position.copy(centre).addScaledVector(near, depth);
        one.quaternion.copy(camera.quaternion);
        one.rotateZ(spin);
        one.scale.setScalar(scale);
        one.updateMatrix();
        mesh.setMatrixAt(index, one.matrix);
      };
      put(puffs, i, radius, 1);
      put(puffs, i + PUFFS, radius + 0.045 * size, 0.98);
      put(curls, i, radius * 0.7, 1.02, turn + beat * 0.5);
    }
    puffs.instanceMatrix.needsUpdate = curls.instanceMatrix.needsUpdate = true;

    let n = 0;
    const put = (x: number, y: number, z: number, scale: number, spin: number) => {
      one.position.set(x, y, z);
      one.quaternion.copy(camera.quaternion);
      one.rotateZ(spin);
      one.scale.setScalar(scale);
      one.updateMatrix();
      stars.setMatrixAt(n++, one.matrix);
    };
    BLOWS.forEach((at, blow) => {
      const age = (t - at) / FLIGHT;
      for (let i = 0; i < SPARKS; i++) {
        const turn = (i / SPARKS) * Math.PI * 2 + blow * 1.3;
        const out = 0.3 + 1.7 * age;
        put(middle.x + Math.sin(turn) * out, 1 + 1.3 * age - 0.9 * age * age + 0.15 * (i % 3), middle.z + Math.cos(turn) * out, age > 0 && age < 1 ? 0.17 * (1 - age * age) : 0, turn + age * 4);
      }
    });
    const seeing = smoothstep(FIGHT.over, FIGHT.over + 0.3, t) * (1 - smoothstep(FIGHT.length - 0.4, FIGHT.length, t));
    for (const { x, z, heading } of places) {
      for (let i = 0; i < DIZZY; i++) {
        const turn = (i / DIZZY) * Math.PI * 2 + t * 5;
        put(x + Math.sin(heading) * 1.05 + Math.sin(turn) * 0.42, 1.72 + 0.05 * Math.sin(turn * 2), z + Math.cos(heading) * 1.05 + Math.cos(turn) * 0.42, 0.1 * seeing, t * 3);
      }
    }
    stars.instanceMatrix.needsUpdate = true;
  };
}
