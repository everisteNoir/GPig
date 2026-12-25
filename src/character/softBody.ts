import * as THREE from 'three';
import { LANDMARKS } from './guineaPigConfig';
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
    const spread = Math.min(0.65, (1 - low * low) ** -0.3 - 1) * trunk * (1 - smoothstep(0.7, 0.95, z));
    result[v * 2] = x * spread;
    result[v * 2 + 1] = (z > 0 ? Math.max(0, z - 0.1) * 0.5 : Math.min(0, z + 0.9) * 0.7) * spread;
  }
  return result;
}

const VERTEX = /* glsl */ `
attribute float softness;
attribute vec2 sag;
uniform float uSettled;
uniform vec3 uWobble;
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
  const uniforms = { uDents: { value: dents.map(() => new THREE.Vector4()) }, uSettled: { value: 1 }, uWobble: { value: new THREE.Vector3() } };
  let current = dents[0];
  let pressing = false;
  let minimumLeft = 0;

  return {
    dents,
    /** 1 when it lies on the floor, 0 when it is up on its legs. */
    settle(amount: number) {
      uniforms.uSettled.value = amount;
    },
    /** How far the soft underside has swung up and along. */
    wobble(up: number, along: number) {
      uniforms.uWobble.value.set(0, up, along);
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
        if (jumped || !pressing) minimumLeft = MIN_PRESS;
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
          transformed += uWobble * softness * (0.3 + 0.7 * smoothstep(0.25, -0.45, position.y));
          vHollow = clamp(-dentHeight / ${PRESS_DEPTH}, 0.0, 1.0);`,
        );
    },
  };
}

export type SoftBody = ReturnType<typeof createSoftBody>;
