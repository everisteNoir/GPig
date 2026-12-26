import * as THREE from 'three';
import type { BodyShape } from './bodyShape';
import { LANDMARKS, type Point } from './guineaPigConfig';
import { near, smoothstep } from './math';
import { BONE_NAMES } from './rig';

/**
 * A soft body from a few damped springs rather than a solver on every vertex: each
 * spring is one dent in the surface, and the vertex shader spreads it smoothly
 * over the points around it. The resting shape is never changed.
 */
const DENTS = 4;
const RADIUS = 0.44;
/** How deep a resting hand presses, in model units. */
export const PRESS_DEPTH = 0.11;
/** The surface never moves further than this. */
export const MAX_DEPTH = 0.15;
// Quick enough to follow a finger, damped enough not to wobble like jelly.
const STIFFNESS = 240;
const DAMPING = 2 * 0.55 * Math.sqrt(STIFFNESS);
/** Shortest press in seconds, so that a quick tap still dents. */
const MIN_PRESS = 0.15;
const pullBack = new THREE.Matrix4();

/** How much each point gives under a hand: the torso does, the face and feet stay firm. */
export function softnessOf(base: ArrayLike<number>): Float32Array {
  const result = new Float32Array(base.length / 3);
  for (let v = 0; v < result.length; v++) {
    const [x, y, z] = [base[v * 3], base[v * 3 + 1], base[v * 3 + 2]];
    let soft = (1 - smoothstep(0.3, 0.7, z)) * smoothstep(-0.8, -0.6, y);
    for (const paw of [...LANDMARKS.frontPaws, ...LANDMARKS.hindPaws]) soft *= 1 - near(x, y, z, paw, 0.18, 0.34);
    for (const ear of LANDMARKS.earCenters) soft *= 1 - near(x, y, z, ear, 0.14, 0.26);
    // The belly gives a little more than the back.
    result[v] = soft * (1 - 0.25 * smoothstep(-0.3, 0.3, y));
  }
  return result;
}

/**
 * How far each point spreads sideways (x and z) when the animal lies down: the round
 * underside goes flat on the floor and the flanks come out over the feet.
 */
export function sagOf(positions: ArrayLike<number>, bones: ArrayLike<number>, weights: ArrayLike<number>): Float32Array {
  const result = new Float32Array((positions.length / 3) * 2);
  for (let v = 0; v < result.length / 2; v++) {
    const [x, y, z] = [positions[v * 3], positions[v * 3 + 1], positions[v * 3 + 2]];
    // Legs do not sag. Knees and elbows stick out of the trunk's round section as it is: spread
    // like the rest, they would stand off as flaps.
    let trunk = 1 - smoothstep(1.02, 1.2, Math.hypot(x / 0.76, y / 0.73));
    for (let i = v * 4; i < v * 4 + 4; i++) if (/Paw|Lower/.test(BONE_NAMES[bones[i]])) trunk -= weights[i];
    trunk = Math.max(0, trunk);
    // From an ellipse to a rounded box.
    const low = Math.min(1, Math.max(0, -y / 0.76));
    // At the back it stays round: spread both ways, it would get corners.
    const corner = smoothstep(0.15, 0.6, Math.abs(x)) * (1 - smoothstep(-1.35, -0.8, z));
    const spread = Math.min(0.65, (1 - low * low) ** -0.3 - 1) * trunk * (1 - smoothstep(0.7, 0.95, z)) * (1 - 0.9 * corner);
    result[v * 2] = x * spread;
    result[v * 2 + 1] = (z > 0 ? Math.max(0, z - 0.1) * 0.5 : Math.min(0, z + 0.9) * 0.7) * spread;
  }
  return result;
}

/**
 * The fat: lumps that hang on springs from the bone that carries them, and so lag behind whatever
 * it does. `at` is their middle seen from that bone and `z` where that is along the body,
 * `rate` how many times a second they bounce, `damping` how soon that dies down and `most`
 * how far they can go.
 */
export const LUMPS: { name: string; bone: 'hips' | 'head'; at: Point; z: number; rate: number; damping: number; most: number }[] = [
  { name: 'belly', bone: 'hips', at: [0, -0.35, 0.35], z: -0.25, rate: 3.5, damping: 0.15, most: 0.17 },
  { name: 'rump', bone: 'hips', at: [0, 0.05, -0.45], z: -1.05, rate: 4.1, damping: 0.15, most: 0.13 },
  { name: 'jowls', bone: 'head', at: [0, -0.4, 0.25], z: 0.67, rate: 4.6, damping: 0.2, most: 0.075 },
];
/** A frame in which it gets further than this is no movement: it has been put somewhere else. */
const TELEPORT = 1.5;
/** How fast a hand that lands on it sets the fat going. */
const POKE = 1.3;

/** How much each point belongs to each lump. The legs, the face and the ears stay firm. */
export function lumpsOf(base: ArrayLike<number>, bones: ArrayLike<number>, weights: ArrayLike<number>): Float32Array {
  const soft = softnessOf(base);
  const result = new Float32Array(soft.length * LUMPS.length);
  for (let v = 0; v < soft.length; v++) {
    const [x, y, z] = [base[v * 3], base[v * 3 + 1], base[v * 3 + 2]];
    let flesh = 1;
    for (let i = v * 4; i < v * 4 + 4; i++) if (/Paw|Lower/.test(BONE_NAMES[bones[i]])) flesh -= weights[i];
    let throat = smoothstep(0.25, 0.5, z) * (1 - smoothstep(0.95, 1.15, z)) * (1 - smoothstep(-0.3, 0.14, y)) * smoothstep(-0.9, -0.7, y);
    for (const paw of LANDMARKS.frontPaws) throat *= 1 - near(x, y, z, paw, 0.18, 0.34);
    for (const eye of LANDMARKS.eyes) throat *= 1 - near(x, y, z, eye, 0.12, 0.3);
    result.set([soft[v] * (1 - smoothstep(-0.45, 0.4, y)) * smoothstep(-1.2, -0.7, z), soft[v] * (1 - smoothstep(-0.95, -0.4, z)) * 0.9, throat].map((amount) => Math.max(0, flesh * amount)), v * LUMPS.length);
  }
  return result;
}

const VERTEX = /* glsl */ `
attribute float softness;
attribute vec2 sag;
uniform float uSettled;
attribute vec3 lumps;
uniform vec3 uLumps[${LUMPS.length}]; // how far each is from its place
uniform vec4 uDents[${DENTS}]; // xyz: centre, w: depth
varying float vHollow;

// xyz: slope, w: height of the skin under the hand (negative is pressed in).
vec4 dentAt(vec3 p) {
  vec4 field = vec4(0.0);
  for (int i = 0; i < ${DENTS}; i++) {
    if (uDents[i].w == 0.0) continue;
    vec3 from = p - uDents[i].xyz;
    float dist = length(from);
    float t = dist / ${RADIUS};
    if (t >= 1.0) continue;
    // A soft hollow ringed by a low swell: what is pushed in comes out around it,
    // which roughly keeps the volume.
    float core = max(0.0, 1.0 - t * t / 0.4225);
    float u = (t - 0.72) / 0.28;
    float ring = max(0.0, 1.0 - u * u);
    float slope = 4.0 * t * core / 0.4225 - 4.0 * 0.33 * ring * u / 0.28;
    field.w += uDents[i].w * (0.33 * ring * ring - core * core);
    field.xyz += uDents[i].w * slope / ${RADIUS} * from / max(dist, 0.0001);
  }
  field.w = clamp(field.w, -${MAX_DEPTH}, ${MAX_DEPTH / 2});
  return field;
}
`;

export function createSoftBody() {
  const dents = Array.from({ length: DENTS }, () => ({ at: new THREE.Vector3(), depth: 0, speed: 0 }));
  const uniforms = { uDents: { value: dents.map(() => new THREE.Vector4()) }, uSettled: { value: 1 }, uLumps: { value: LUMPS.map(() => new THREE.Vector3()) } };
  const fat = LUMPS.map(() => ({ amount: 1, at: new THREE.Vector3(), was: new THREE.Vector3(), speed: new THREE.Vector3() }));
  const [middle, moving, pull] = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
  let hanging = false;
  let current = dents[0];
  let pressing = false;
  let minimumLeft = 0;

  return {
    dents,
    /** 1 when it lies on the floor, 0 when it is up on its legs. */
    settle(amount: number) {
      uniforms.uSettled.value = amount;
    },
    /** The rounder the animal, the more there is to jiggle, and the slower. */
    fatten({ fullness, belly, width, cheeks, neck }: BodyShape) {
      [fullness * 0.6 + belly * 0.4, fullness * 0.6 + width * 0.3, fullness * 0.2 + cheeks * 0.3 + neck * 0.4].forEach((extra, i) => (fat[i].amount = Math.max(0.3, 1 + extra)));
    },
    /** Call every frame once the bones are where they should be. Returns how far the belly has swung up. */
    jiggle(dt: number, bones: Record<'hips' | 'head', THREE.Bone>): number {
      const steps = Math.ceil(dt * 240);
      const step = dt / steps;
      LUMPS.forEach(({ bone, at, rate, damping, most }, i) => {
        const lump = fat[i];
        bones[bone].updateWorldMatrix(true, false);
        middle.set(...at).applyMatrix4(bones[bone].matrixWorld);
        if (!hanging || middle.distanceTo(lump.was) > TELEPORT) {
          lump.at.copy(middle);
          lump.was.copy(middle);
          lump.speed.set(0, 0, 0);
        }
        // Heavy fat swings slower.
        const stiff = (rate * Math.PI * 2) ** 2 / lump.amount;
        const drag = 2 * damping * Math.sqrt(stiff);
        if (dt > 0) moving.copy(middle).sub(lump.was).divideScalar(dt);
        for (let n = 0; n < steps; n++) {
          pull.copy(lump.was).addScaledVector(moving, n * step).sub(lump.at).multiplyScalar(stiff);
          pull.addScaledVector(moving, drag).addScaledVector(lump.speed, -drag);
          lump.speed.addScaledVector(pull, step);
          lump.at.addScaledVector(lump.speed, step);
        }
        lump.was.copy(middle);
        // Seen from the bone, and held back more and more the further it goes.
        const off = uniforms.uLumps.value[i].copy(lump.at).sub(middle);
        off.transformDirection(pullBack.copy(bones[bone].matrixWorld).invert()).multiplyScalar(most * lump.amount * Math.tanh(lump.at.distanceTo(middle) / most));
      });
      hanging = true;
      return uniforms.uLumps.value[0].y;
    },
    /** Call every frame; `at` is the touched spot on the shaped surface, or null. */
    step(dt: number, at: THREE.Vector3 | null) {
      if (at) {
        // A finger that slides drags its dent along; one that lands elsewhere starts another.
        const jumped = current.at.distanceTo(at) > RADIUS / 2;
        if (jumped) {
          const others = dents.filter((dent) => dent !== current);
          current = others.reduce((calmest, dent) => (Math.abs(dent.depth) < Math.abs(calmest.depth) ? dent : calmest));
        }
        if (jumped || !pressing) {
          minimumLeft = MIN_PRESS;
          // The fat under it is sent wobbling.
          const far = LUMPS.map(({ z }) => Math.abs(at.z - z));
          fat[far.indexOf(Math.min(...far))].speed.y += at.y < 0 ? POKE : -POKE;
        }
        current.at.copy(at);
      }
      pressing = at !== null;

      dents.forEach((dent, i) => {
        const target = dent === current && (pressing || minimumLeft > 0) ? PRESS_DEPTH : 0;
        // Small steps keep the spring stable when a frame is slow.
        for (let left = dt; left > 1e-6; left -= 1 / 240) {
          const step = Math.min(left, 1 / 240);
          dent.speed += (STIFFNESS * (target - dent.depth) - DAMPING * dent.speed) * step;
          dent.depth += dent.speed * step;
        }
        dent.depth = THREE.MathUtils.clamp(dent.depth, -MAX_DEPTH / 2, MAX_DEPTH);
        // Settle for good once what is left is too small to see.
        if (target === 0 && Math.abs(dent.depth) < PRESS_DEPTH / 100 && Math.abs(dent.speed) < PRESS_DEPTH / 5) dent.depth = dent.speed = 0;
        uniforms.uDents.value[i].set(dent.at.x, dent.at.y, dent.at.z, dent.depth);
      });
      minimumLeft -= dt;
    },
    /** Lets the vertices of a material's shader give under the hand. Needs a `softness` attribute. */
    patch(shader: THREE.WebGLProgramParametersWithUniforms) {
      Object.assign(shader.uniforms, uniforms);
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <common>', '#include <common>\nvarying float vHollow;')
        // Less light reaches into the hollow under a fingertip.
        .replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.rgb *= 1.0 - 0.22 * vHollow;');
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', `#include <common>\n${VERTEX}`)
        .replace(
          '#include <beginnormal_vertex>',
          `#include <beginnormal_vertex>
          objectNormal = normalize(objectNormal + vec3(sag.x, 0.0, sag.y) * 1.6 * uSettled);
          vec3 dentSlope = dentAt(position).xyz * softness;
          objectNormal = normalize(objectNormal - dentSlope + objectNormal * dot(dentSlope, objectNormal));`,
        )
        .replace(
          '#include <begin_vertex>',
          `#include <begin_vertex>
          float dentHeight = dentAt(position).w * softness;
          transformed += normal * dentHeight + vec3(sag.x, 0.0, sag.y) * uSettled;
          vec3 sway = uLumps[0] * lumps.x + uLumps[1] * lumps.y + uLumps[2] * lumps.z;
          // What is thrown down comes out at the sides.
          transformed += sway - vec3(position.x * 0.8 * sway.y, 0.0, 0.0);
          vHollow = clamp(-dentHeight / ${PRESS_DEPTH}, 0.0, 1.0);`,
        );
    },
  };
}

export type SoftBody = ReturnType<typeof createSoftBody>;
