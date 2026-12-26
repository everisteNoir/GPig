import * as THREE from 'three';
import { FUR_DENSITIES, FUR_LENGTHS, PATTERNS, type CoatSettings } from './coatSettings';
import { FOOT_SKIN, LANDMARKS, LIP_HALF, NOSE_SKIN } from './guineaPigConfig';
import { ON_EAR } from './outfit';

const SKIN_AREAS = [NOSE_SKIN, ...FOOT_SKIN];
const NOISE_SIZE = 64;

function createNoiseTexture(): THREE.Data3DTexture {
  const data = new Uint8Array(NOISE_SIZE ** 3);
  // A fixed generator, so a saved coat looks the same after a reload.
  let state = 1;
  for (let i = 0; i < data.length; i++) {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    data[i] = state >>> 24;
  }
  const texture = new THREE.Data3DTexture(data, NOISE_SIZE, NOISE_SIZE, NOISE_SIZE);
  texture.format = THREE.RedFormat;
  texture.minFilter = texture.magFilter = THREE.LinearFilter;
  texture.wrapS = texture.wrapT = texture.wrapR = THREE.RepeatWrapping;
  texture.needsUpdate = true;
  return texture;
}

/**
 * Patterns are computed from each point's position on the original model, not
 * from its UVs, so the fragmented texture atlas does not matter and the markings
 * follow the body when it is reshaped or moved.
 */
const FRAGMENT = /* glsl */ `
uniform int uPattern;
uniform vec3 uColors[3];
uniform float uSeed;
uniform float uDressed;
uniform vec3 uAlarm; // the way the beams of the alarm light point, and whether it is on
uniform sampler2D uImage;
uniform highp sampler3D uNoise;
varying vec3 vBase;
varying float vTextured; // how much of the photo texture there is: 1 on the face, 0 on the body
varying float vSkin; // distance from the bare skin of the nose and feet: 1 at its edge
varying float vEar; // 1 on the ears

// Value noise read from a small random volume: one texture fetch instead of eight hashes.
float coatNoise(vec3 p) {
  vec3 i = floor(p);
  vec3 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return texture(uNoise, (i + f + 0.5) / ${NOISE_SIZE}.0).r;
}
float coatBlotch(vec3 p) {
  return 0.67 * coatNoise(p) + 0.33 * coatNoise(p * 2.3 + 7.0);
}
// 0 below the edge, 1 above it, over a narrow soft border.
float coatStep(float edge, float value) {
  return smoothstep(edge - 0.025, edge + 0.025, value);
}

vec3 coatPaint(vec3 p) {
  // Ragged borders, like fur of two colours meeting. Plain coats and images have none.
  vec3 q = p;
  if (uPattern >= 2 && uPattern <= 6) {
    q += 0.09 * (vec3(coatNoise(p * 14.0), coatNoise(p * 14.0 + 5.0), coatNoise(p * 14.0 + 9.0)) - 0.5);
  }
  vec3 offset = vec3(uSeed * 0.731, uSeed * 0.377, uSeed * 0.113);
  vec3 colour = uColors[0];

  if (uPattern == 0) {
    // The rest of the coat in the face's photo: a white collar, then ginger with a darker rump.
    vec3 white = vec3(0.66, 0.56, 0.45);
    // One ragged edge does for all of it, to keep the default coat cheap.
    q += 0.09 * (coatNoise(p * 14.0) - 0.5);
    vec3 edge = q + 0.22 * (coatNoise(p * 3.0) - 0.5);
    float saddle = (1.0 - coatStep(0.12, edge.z)) * coatStep(-0.42, edge.y);
    float dark = (1.0 - coatStep(-0.7, q.z)) * coatStep(-0.1, q.y);
    if (dark > 0.0) dark *= coatStep(0.5, coatBlotch(q * 1.5 + 4.0));
    colour = mix(white, vec3(0.42, 0.16, 0.035), saddle);
    colour = mix(colour, vec3(0.05, 0.03, 0.02), dark * saddle);
  } else if (uPattern == 2) {
    colour = mix(uColors[1], uColors[0], coatStep(0.0, q.z + 0.35 * (coatNoise(q * 2.0 + offset) - 0.5)));
  } else if (uPattern == 3) {
    colour = mix(colour, uColors[1], coatStep(0.54, coatBlotch(q * 1.9 + offset)));
    colour = mix(colour, uColors[2], coatStep(0.56, coatBlotch(q * 2.1 + offset + 31.0)));
  } else if (uPattern == 4) {
    // A blaze down the face, a belt behind the shoulders, colour on the cheeks and rump.
    float blaze = 0.07 + 0.3 * smoothstep(0.62, 0.95, q.z) + 0.5 * smoothstep(0.05, -0.45, q.y);
    float mask = coatStep(0.3, q.z) * coatStep(blaze, abs(q.x));
    float saddle = 1.0 - coatStep(-0.05, q.z);
    colour = mix(colour, uColors[1], max(mask, saddle));
  } else if (uPattern == 5) {
    colour = mix(colour, uColors[1], coatStep(0.52, coatBlotch(q * 2.4 + offset)));
  } else if (uPattern == 6) {
    colour = mix(colour, uColors[1], coatStep(0.66, coatNoise(q * 7.5 + offset)));
  } else if (uPattern == 7) {
    // Three flat projections blended, so an image wraps the body without seams.
    vec3 weight = pow(abs(normalize(p)), vec3(4.0));
    weight /= weight.x + weight.y + weight.z;
    colour = texture2D(uImage, p.zy * 0.6 + 0.5).rgb * weight.x
      + texture2D(uImage, p.xz * 0.6 + 0.5).rgb * weight.y
      + texture2D(uImage, p.xy * 0.6 + 0.5).rgb * weight.z;
  } else if (uPattern == 8) {
    // A warm smudge that runs from the brow down to the nose, and pale cheeks and belly.
    float across = abs(p.x) + 0.1 * (coatNoise(p * 9.0) - 0.5);
    float smudge = smoothstep(0.62, 0.9, p.z) * (1.0 - smoothstep(0.08, 0.3 - 0.1 * smoothstep(0.35, -0.1, p.y), across)) * smoothstep(-0.24, -0.1, p.y);
    colour = mix(colour, uColors[1], 0.72 * smudge);
    colour = mix(colour, mix(uColors[0], vec3(1.0), 0.45), 0.7 * smoothstep(0.1, -0.35, p.y));
  }

  // Fine streaks along the body and a slightly darker underside.
  return colour * (0.9 + 0.2 * coatNoise(p * vec3(42.0, 42.0, 11.0))) * mix(0.86, 1.0, smoothstep(-0.7, -0.2, p.y));
}

/** The alarm light sweeps over its head and shoulders. */
vec3 alarmed(vec3 colour, vec3 p) {
  vec3 from = p - vec3(0.0, 0.85, 0.55);
  float lit = (1.0 - smoothstep(0.15, 1.5, length(from))) * (0.25 + 0.75 * pow(abs(dot(normalize(from.xz + 0.001), uAlarm.xy)), 3.0));
  return mix(colour, vec3(1.0, 0.04, 0.02) * (0.35 + 0.65 * max(colour.r, colour.g)), 0.8 * lit * uAlarm.z);
}

/**
 * The nostrils, and under them the little that shows of a guinea pig's mouth: a groove that
 * parts into the line between the lips (see lipLine in guineaPigConfig.ts, where the skin is slit).
 * The photo's own mouth has lips, which are painted over with fur.
 */
vec3 muzzle(vec3 colour, vec3 fur, vec3 p) {
  float x = abs(p.x);
  vec3 dark = vec3(0.13, 0.05, 0.045);
  colour = mix(colour, fur, (1.0 - smoothstep(0.12, 0.17, x)) * smoothstep(-0.105, -0.13, p.y) * smoothstep(-0.26, -0.21, p.y));
  // The photo is spoiled on one side of the nose, so both sides are painted anew.
  vec2 nostril = vec2(x - 0.076, p.y - 0.034);
  nostril = vec2(nostril.x * 0.9 + nostril.y * 0.44, nostril.y * 0.9 - nostril.x * 0.44) / vec2(0.034, 0.02);
  vec3 skin = mix(vec3(0.5, 0.24, 0.19), colour, 0.35);
  if (uPattern == 8) skin = vec3(0.36, 0.2, 0.17);
  colour = mix(colour, skin, 1.0 - smoothstep(1.2, 2.1, length(nostril)));
  colour = mix(colour, dark, 0.85 * (1.0 - smoothstep(0.45, 1.1, length(nostril))));
  float groove = (1.0 - smoothstep(0.003, 0.011, x)) * smoothstep(-0.03, -0.06, p.y) * smoothstep(-0.155, -0.147, p.y);
  float t = min(x / ${LIP_HALF}, 1.0);
  float curve = -0.139 - 0.016 * sin(1.5708 * min(t / 0.55, 1.0)) + 0.006 * pow(max(0.0, (t - 0.55) / 0.45), 2.0);
  float mouth = (1.0 - smoothstep(0.004, 0.012, abs(p.y - curve))) * (1.0 - smoothstep(0.07, 0.095, x));
  return mix(colour, dark, 0.75 * max(0.7 * groove, mouth));
}

vec3 applyCoat(vec3 photo, vec3 p) {
  bool front = p.z > 1.1 && abs(p.x) < 0.2;
  if (uPattern == 0 && vTextured >= 1.0) return front ? muzzle(photo, vec3(0.62, 0.53, 0.44), p) : photo;
  // The face's own skin comes from the photo; the feet are plain pink.
  float fur = smoothstep(0.85, 1.15, vSkin);
  vec3 skin = mix(vec3(0.5, 0.25, 0.2), photo, vTextured);
  // A paler, browner nose goes with the honey coat.
  vec3 painted = coatPaint(p);
  if (uPattern == 8) {
    skin = mix(skin, dot(skin, vec3(0.3, 0.5, 0.2)) * vec3(1.35, 0.92, 0.82), 0.7);
    painted = mix(painted, vec3(0.4, 0.21, 0.16), 0.75 * vEar);
  } else painted = mix(painted, painted * vec3(0.82, 0.6, 0.55), vEar);
  painted = mix(skin, painted, fur);
  if (front) painted = muzzle(painted, coatPaint(p), p);
  return uPattern == 0 ? mix(painted, photo, vTextured) : painted;
}

`;

// Worked out for each vertex, not each pixel: a pixel under the fur is painted several times.
const VERTEX = /* glsl */ `
attribute vec3 basePosition;
attribute float _textured;
uniform vec3 uSkinCentres[${SKIN_AREAS.length}];
uniform vec3 uSkinRadii[${SKIN_AREAS.length}];
uniform vec3 uEarCentres[2];
varying vec3 vBase;
varying float vTextured;
varying float vSkin;
varying float vEar;
`;

/** The shader line that writes the coat colour. */
export const COAT_LINE = 'diffuseColor.rgb = applyCoat(diffuseColor.rgb, vBase);\nif (uAlarm.z > 0.0) diffuseColor.rgb = alarmed(diffuseColor.rgb, vBase);';

export interface Coat {
  /** Adds the coat colouring to a shader that declares `vBase` through this call. */
  patch(shader: THREE.WebGLProgramParametersWithUniforms): void;
  apply(settings: CoatSettings): void;
  setImage(image: ImageBitmap | null): void;
  /** Which way the beams of the alarm light point (x and z), and 1 while it is worn. */
  alarm: THREE.Vector3;
  furUniforms: {
    uFurLength: { value: number };
    uThickness: { value: number };
    /** Which way, and how strongly, a moving hand is brushing the hairs. */
    uLean: { value: THREE.Vector3 };
    /** 1 while it wears the cape: there is no need for fur under it. */
    uDressed: { value: number };
  };
}

export function createCoat(): Coat {
  const uniforms = {
    uPattern: { value: 0 },
    uColors: { value: [new THREE.Color(), new THREE.Color(), new THREE.Color()] },
    uSeed: { value: 1 },
    uImage: { value: null as THREE.Texture | null },
    uAlarm: { value: new THREE.Vector3() },
    uNoise: { value: createNoiseTexture() },
    uSkinCentres: { value: SKIN_AREAS.map((area) => new THREE.Vector3(...area.centre)) },
    uSkinRadii: { value: SKIN_AREAS.map((area) => new THREE.Vector3(...area.radii)) },
    uEarCentres: { value: LANDMARKS.earCenters.map((ear) => new THREE.Vector3(...ear)) },
  };
  const furUniforms = { uFurLength: { value: 0 }, uThickness: { value: 0 }, uLean: { value: new THREE.Vector3() }, uDressed: { value: 0 } };

  return {
    furUniforms,
    alarm: uniforms.uAlarm.value,
    patch(shader) {
      Object.assign(shader.uniforms, uniforms, { uDressed: furUniforms.uDressed });
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', `#include <common>\n${VERTEX}`)
        .replace(
          '#include <begin_vertex>',
          `#include <begin_vertex>
          vBase = basePosition;
          vTextured = _textured;
          vSkin = 2.0;
          for (int i = 0; i < ${SKIN_AREAS.length}; i++) vSkin = min(vSkin, length((basePosition - uSkinCentres[i]) / uSkinRadii[i]));
          vEar = 1.0 - smoothstep(0.1, 0.17, min(distance(basePosition, uEarCentres[0]), distance(basePosition, uEarCentres[1])));`,
        );
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <common>', `#include <common>\n${FRAGMENT}`)
        // The ears are tucked away under the hood of the cape.
        .replace('#include <map_fragment>', `if (uDressed > 0.5 && ${ON_EAR}) discard;\n#include <map_fragment>\n${COAT_LINE}`);
    },
    apply(settings) {
      uniforms.uPattern.value = PATTERNS.indexOf(settings.pattern);
      settings.colors.forEach((hex, i) => uniforms.uColors.value[i].set(hex));
      uniforms.uSeed.value = settings.seed;
      furUniforms.uFurLength.value = FUR_LENGTHS[settings.furLength];
      furUniforms.uThickness.value = FUR_DENSITIES[settings.furDensity];
    },
    setImage(image) {
      const old = uniforms.uImage.value;
      let texture: THREE.Texture | null = null;
      if (image) {
        texture = new THREE.Texture(image);
        texture.colorSpace = THREE.SRGBColorSpace;
        texture.wrapS = texture.wrapT = THREE.MirroredRepeatWrapping;
        texture.needsUpdate = true;
      }
      uniforms.uImage.value = texture;
      old?.dispose();
    },
  };
}
