import * as THREE from 'three';
import { COAT_LINE, type Coat } from './coat';
import { FOOT_SKIN, LANDMARKS, NOSE_SKIN } from './guineaPigConfig';
import { near, smoothstep } from './math';
import { GARMENT } from './outfit';
import { PRESS_DEPTH, type SoftBody } from './softBody';

export const FUR_LAYERS = { off: 0, low: 8, high: 20 } as const;
export type FurQuality = keyof typeof FUR_LAYERS;

const STRANDS_PER_UNIT = 85;

/** 0 keeps the skin bare, 1 is full-length fur. `fluff` tousles it. */
export function furAmounts(base: ArrayLike<number>, fluff = 0): Float32Array {
  const amounts = new Float32Array(base.length / 3);
  for (let v = 0; v < amounts.length; v++) {
    const [x, y, z] = [base[v * 3], base[v * 3 + 1], base[v * 3 + 2]];
    // Down to its lips it is furry, but the hairs there are short.
    let bare = 0.82 * near(x, y, z, LANDMARKS.mouth, 0.1, 0.3);
    for (const { centre, radii } of [NOSE_SKIN, ...FOOT_SKIN]) {
      const out = Math.hypot((x - centre[0]) / radii[0], (y - centre[1]) / radii[1], (z - centre[2]) / radii[2]);
      bare = Math.max(bare, 1 - smoothstep(0.95, 1.4, out));
    }
    for (const eye of LANDMARKS.eyes) bare = Math.max(bare, near(x, y, z, eye, 0.072 + 0.02 * fluff, 0.125 + 0.03 * fluff));
    for (const ear of LANDMARKS.earCenters) bare = Math.max(bare, 0.85 * near(x, y, z, ear, 0.1 + 0.08 * fluff, 0.18 + 0.09 * fluff));
    // Shorter on the face than on the body.
    const onLeg = 0.3 + 0.7 * smoothstep(-0.88, -0.62, y);
    // The low flanks have a skirt that hangs over the feet.
    const skirt = 1 + 0.7 * smoothstep(-0.25, -0.5, y) * smoothstep(-0.85, -0.65, y) * (1 - smoothstep(0.4, 0.8, z));
    let tuft = fluff * Math.sin(x * 11 + z * 4) * Math.sin(y * 13 - x * 3) * Math.sin(z * 12 + y * 5);
    for (const ear of LANDMARKS.earCenters) tuft *= 1 - near(x, y, z, ear, 0.18, 0.3);
    amounts[v] = (1 - bare) * onLeg * skirt * (1 - 0.55 * smoothstep(0.6, 1.05, z)) * (1 + 0.3 * tuft);
  }
  return amounts;
}

/**
 * Shell fur: the mesh is drawn again in thin layers pushed out along the normal,
 * each keeping only the dots where a strand is still tall enough.
 */
export function createFur(mesh: THREE.SkinnedMesh, quality: FurQuality, coat: Coat, softBody: SoftBody): THREE.Group {
  const group = new THREE.Group();
  const layers = FUR_LAYERS[quality];
  const skin = mesh.material as THREE.MeshStandardMaterial;

  for (let layer = 1; layer <= layers; layer++) {
    const height = layer / layers;
    const material = new THREE.MeshLambertMaterial({ map: skin.map });
    material.onBeforeCompile = (shader) => {
      // First, so that hidden pixels are discarded before the coat colour is worked out.
      coat.patch(shader);
      Object.assign(shader.uniforms, {
        uHeight: { value: height },
        ...coat.furUniforms,
        uDensity: { value: STRANDS_PER_UNIT },
      });
      shader.vertexShader = shader.vertexShader
        .replace(
          '#include <common>',
          `#include <common>
          attribute float furAmount;
          uniform float uHeight;
          uniform float uFurLength;
          uniform vec3 uLean;
          varying vec3 vRest;
          varying float vFur;`,
        )
        .replace(
          '#include <begin_vertex>',
          `#include <begin_vertex>
          vRest = position;
          vFur = furAmount;
          // Comb the coat towards the tail and slightly down.
          vec3 comb = vec3(0.0, -0.45 - 0.8 * max(0.0, furAmount - 1.0), -1.0);
          comb -= normal * dot(comb, normal);
          // Under the hand the hairs lie down, and lean a little the way it moves.
          float pressed = clamp(-dentAt(position).w / ${PRESS_DEPTH}, 0.0, 1.0);
          vec3 lean = uLean - normal * dot(uLean, normal);
          transformed += (normal * uHeight * (1.0 - 0.55 * pressed) + (comb * 1.4 + lean * pressed) * uHeight * uHeight) * uFurLength * furAmount;`,
        );
      shader.fragmentShader = shader.fragmentShader
        .replace(
          '#include <common>',
          `#include <common>
          uniform float uHeight;
          uniform float uDensity;
          uniform float uThickness;
          ${GARMENT}
          varying vec3 vRest;
          varying float vFur;
          float strand(vec3 cell) {
            return fract(sin(dot(cell, vec3(12.9898, 78.233, 37.719))) * 43758.5453);
          }`,
        )
        .replace(
          '#include <map_fragment>',
          `if (uDressed > 0.5 && capeEdge(vBase) > 0.03) discard;
          #include <map_fragment>
          vec3 point = vRest * uDensity;
          float tall = 0.35 + 0.65 * strand(floor(point));
          float thickness = uThickness * (1.0 - 0.6 * uHeight / tall);
          if (vFur < 0.05 || tall < uHeight || length(fract(point) - 0.5) > thickness) discard;`,
        )
        .replace(COAT_LINE, `${COAT_LINE}\ndiffuseColor.rgb *= 0.82 + 0.3 * uHeight;`);
      softBody.patch(shader);
    };

    const shell = new THREE.SkinnedMesh(mesh.geometry, material);
    shell.bind(mesh.skeleton, mesh.bindMatrix);
    shell.receiveShadow = true;
    // From the outside in: whatever is hidden under a longer hair is then never drawn. It halves the cost.
    shell.renderOrder = -layer;
    shell.frustumCulled = false;
    group.add(shell);
  }
  return group;
}

export function disposeFur(group: THREE.Group): void {
  for (const shell of group.children) ((shell as THREE.Mesh).material as THREE.Material).dispose();
  group.removeFromParent();
}
