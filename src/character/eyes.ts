import * as THREE from 'three';
import { shapePoint, type BodyShape } from './bodyShape';
import type { Coat } from './coat';
import { EYE_RADIUS, EYEBALL_RADIUS, LANDMARKS, type Point } from './guineaPigConfig';

const BLINK_MS = 220;

/** What its eyes are doing. */
export interface Look {
  /** How far the lids are down, from 0 to 1. */
  left: number;
  right: number;
  /** Rolls both eyes so far that the white shows: 1 to its left, -1 to its right. */
  gaze: number;
  /** Opens them wide with fright, from 0 to 1. */
  wide: number;
}

/** Natural blinking every few seconds: how far the eyes are closed at time `now` (milliseconds). */
export function createBlinker(random: () => number = Math.random) {
  let next = 2000;
  return (now: number) => {
    if (now > next + BLINK_MS) next = now + 2500 + random() * 3500;
    return Math.max(0, 1 - Math.abs(now - next - BLINK_MS / 2) / (BLINK_MS / 2));
  };
}

/**
 * The eyes are painted by the coat shader, so they look the same on every coat:
 * a wet dark eyeball, a skin rim, a glint that always faces the viewer, and two
 * lids in the fur colour found just above each eye. Everything follows the
 * surface exactly, so nothing can clip through the model.
 */
export function createEyes(material: THREE.MeshStandardMaterial, geometry: THREE.BufferGeometry, base: ArrayLike<number>, coat: Coat) {
  const uv = geometry.getAttribute('uv');
  const uvAbove = (target: Point) => {
    let best = 0;
    let bestDistance = Infinity;
    for (let v = 0; v < uv.count; v++) {
      const d = Math.hypot(base[v * 3] - target[0], base[v * 3 + 1] - target[1], base[v * 3 + 2] - target[2]);
      if (d < bestDistance) [best, bestDistance] = [v, d];
    }
    return new THREE.Vector2(uv.getX(best), uv.getY(best));
  };

  const uniforms = {
    uBlink: { value: [0, 0] },
    uGaze: { value: 0 },
    uWide: { value: 0 },
    uLidRadius: { value: new THREE.Vector3(...EYE_RADIUS) },
    uBallRadius: { value: new THREE.Vector3(...EYEBALL_RADIUS) },
    uEyes: { value: [new THREE.Vector3(), new THREE.Vector3()] },
    uEyeView: { value: [new THREE.Vector3(), new THREE.Vector3()] },
    uLidUv: { value: LANDMARKS.aboveEyes.map(uvAbove) },
    uLidSpot: { value: LANDMARKS.aboveEyes.map((spot) => new THREE.Vector3(...spot)) },
  };

  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vRest;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvRest = position;');
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
        varying vec3 vRest;
        uniform float uBlink[2];
        uniform float uGaze;
        uniform float uWide;
        uniform vec3 uLidRadius;
        uniform vec3 uBallRadius;
        uniform vec3 uEyes[2];
        uniform vec3 uEyeView[2];
        uniform vec2 uLidUv[2];
        uniform vec3 uLidSpot[2];`,
      )
      .replace(
        '#include <map_fragment>',
        `#include <map_fragment>
        float lid = 0.0;
        float eyeball = 0.0;
        float glint = 0.0;
        for (int i = 0; i < 2; i++) {
          float shut = uBlink[i];
          vec3 fromBall = (vRest - uEyes[i]) / (uBallRadius * (1.0 + 0.22 * uWide));
          float reach = length(fromBall);
          float ball = 1.0 - smoothstep(0.93, 1.05, reach);
          float rim = (1.0 - smoothstep(1.18, 1.38, reach)) * (1.0 - ball);
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.13, 0.065, 0.055), 0.7 * rim);
          // Deep brown, warmer towards the bottom where light gathers in a real eye.
          vec3 iris = mix(vec3(0.085, 0.03, 0.012), vec3(0.004, 0.003, 0.003), smoothstep(-0.75, 0.15, fromBall.y));
          // Rolled to the side, the dark part leaves a crescent of white behind.
          vec3 sideways = vec3(0.7, 0.0, i == 0 ? -0.7 : 0.7);
          float white = smoothstep(0.7, 0.84, length(fromBall - 0.5 * uGaze * sideways)) * smoothstep(0.0, 0.3, abs(uGaze));
          iris = mix(iris, vec3(0.86, 0.8, 0.76) * (1.0 - 0.35 * smoothstep(0.6, 1.0, reach)), white);
          diffuseColor.rgb = mix(diffuseColor.rgb, iris, ball);
          // The glint is placed on screen, not on the surface, so it shows from every angle.
          vec2 fromCentre = -vViewPosition.xy - uEyeView[i].xy - vec2(0.012 * uGaze, 0.0);
          float spot = 1.0 - smoothstep(0.011, 0.016, length(fromCentre - vec2(0.015, 0.022)));
          spot += 0.45 * (1.0 - smoothstep(0.004, 0.008, length(fromCentre + vec2(0.016, 0.02))));
          glint = max(glint, spot * ball);
          eyeball = max(eyeball, ball);

          vec3 fromEye = (vRest - uEyes[i]) / uLidRadius;
          float inside = 1.0 - smoothstep(0.85, 1.1, length(fromEye));
          // The lids meet slightly below the middle, along a gentle upward curve.
          float curve = 0.35 * fromEye.x * fromEye.x - 0.3;
          float upper = mix(1.1, curve, shut);
          float lower = mix(-1.1, curve, shut);
          float covered = inside * max(smoothstep(upper - 0.08, upper + 0.08, fromEye.y), 1.0 - smoothstep(lower - 0.08, lower + 0.08, fromEye.y))
            * step(0.001, shut);
          // Painting the coat is costly, so only do it next to a closing eye. A bare lid is a little darker and pinker than fur.
          vec3 skin = vec3(0.0);
          if (shut > 0.0 && inside > 0.0) skin = uPattern == 0 ? texture2D(map, uLidUv[i]).rgb : coatPaint(uLidSpot[i]) * vec3(0.72, 0.6, 0.55);
          float lash = (1.0 - smoothstep(0.09, 0.24, abs(fromEye.y - upper))) * inside * step(0.15, shut)
            * (1.0 - smoothstep(0.6, 0.9, abs(fromEye.x)));
          diffuseColor.rgb = mix(diffuseColor.rgb, skin * (0.93 + 0.07 * fromEye.y), covered);
          diffuseColor.rgb = mix(diffuseColor.rgb, skin * 0.18, lash);
          lid = max(lid, covered);
        }`,
      )
      // Wet eyeball, matte lid.
      .replace(
        '#include <roughnessmap_fragment>',
        '#include <roughnessmap_fragment>\nroughnessFactor = mix(mix(roughnessFactor, 0.15, eyeball), 0.95, lid);',
      )
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += vec3(glint * (1.0 - lid));');
    // Last, so that the coat is painted before the eyes are drawn over it.
    coat.patch(shader);
  };

  // Eye centres relative to the head bone.
  const onHead = [new THREE.Vector3(), new THREE.Vector3()];
  return {
    set({ left, right, gaze, wide }: Look) {
      uniforms.uBlink.value = [left, right];
      uniforms.uGaze.value = gaze;
      uniforms.uWide.value = wide;
    },
    fit(shape: BodyShape, headPivot: THREE.Vector3) {
      uniforms.uBallRadius.value.set(...EYEBALL_RADIUS).multiplyScalar(1 + 0.12 * shape.face);
      LANDMARKS.eyes.forEach((eye, i) => {
        uniforms.uEyes.value[i].set(...shapePoint(eye, shape));
        onHead[i].copy(uniforms.uEyes.value[i]).sub(headPivot);
      });
    },
    /** Call every frame so the glints follow the head and the camera. */
    look(head: THREE.Object3D, camera: THREE.Camera) {
      head.updateWorldMatrix(true, false);
      camera.updateMatrixWorld();
      onHead.forEach((eye, i) => uniforms.uEyeView.value[i].copy(eye).applyMatrix4(head.matrixWorld).applyMatrix4(camera.matrixWorldInverse));
    },
  };
}
