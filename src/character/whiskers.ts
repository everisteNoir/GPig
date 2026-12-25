import * as THREE from 'three';
import type { Point } from './guineaPigConfig';

/**
 * Where the whiskers grow on the original model (+X side; mirrored for the other), and
 * how long they are: in rows along the muzzle, the longest at the back. The last two are eyebrows.
 */
const HAIRS: [root: Point, length: number][] = [
  [[0.12, 0, 1.32], 0.2], [[0.17, -0.01, 1.28], 0.36], [[0.21, 0, 1.24], 0.5],
  [[0.12, -0.045, 1.32], 0.18], [[0.17, -0.05, 1.285], 0.34], [[0.215, -0.045, 1.245], 0.54], [[0.25, -0.04, 1.2], 0.62],
  [[0.13, -0.09, 1.31], 0.17], [[0.18, -0.095, 1.27], 0.32], [[0.225, -0.09, 1.23], 0.52],
  [[0.15, -0.13, 1.28], 0.2], [[0.2, -0.13, 1.24], 0.36],
  [[0.19, -0.03, 1.265], 0.44], [[0.235, -0.07, 1.215], 0.58], [[0.16, -0.07, 1.295], 0.26],
  [[0.21, 0.46, 0.98], 0.24], [[0.24, 0.47, 0.95], 0.3],
];
const BROW = 0.3;
const SEGMENTS = 12;
/** Half as thick as a whisker is at its root. */
const THICKNESS = 0.0021;

/** Fine whiskers that hang from the head bone. Call `fit` to place them on a shape. */
export function createWhiskers(base: ArrayLike<number>) {
  const nearestVertex = ([x, y, z]: Point) => {
    let best = 0;
    let bestDistance = Infinity;
    for (let i = 0; i < base.length; i += 3) {
      const d = Math.hypot(base[i] - x, base[i + 1] - y, base[i + 2] - z);
      if (d < bestDistance) [best, bestDistance] = [i, d];
    }
    return best;
  };
  const roots = HAIRS.flatMap(([[x, y, z], length], hair) => [1, -1].map((side) => ({ vertex: nearestVertex([x * side, y, z]), side, y, length, hair })));

  // Each is a ribbon that always shows its flat side. Where it is thinner than a pixel it
  // is drawn a pixel wide and fainter instead, so that it never breaks up into dashes.
  const uniforms = { uHeight: { value: 1 }, uTwitch: { value: 0 } };
  const material = new THREE.ShaderMaterial({
    uniforms,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    vertexShader: /* glsl */ `
      attribute vec3 along;
      attribute vec3 hair; // which edge, how far from the root (0 to 1), and how dark
      uniform float uHeight;
      uniform float uTwitch;
      varying float vAlpha;
      varying float vDark;
      void main() {
        float t = hair.y;
        vec4 at = modelViewMatrix * vec4(position + vec3(0.0, 0.25, 1.0) * uTwitch * t * t, 1.0);
        vec3 across = normalize(cross(mat3(modelViewMatrix) * along, at.xyz));
        float thick = ${THICKNESS} * (1.0 - 0.8 * t);
        float least = -at.z * 1.1 / (projectionMatrix[1][1] * uHeight);
        at.xyz += across * max(thick, least) * hair.x;
        vAlpha = 0.8 * min(1.0, thick / least) * smoothstep(0.0, 0.1, t) * (1.0 - smoothstep(0.7, 1.0, t));
        vDark = hair.z;
        gl_Position = projectionMatrix * at;
      }`,
    fragmentShader: /* glsl */ `
      varying float vAlpha;
      varying float vDark;
      void main() {
        gl_FragColor = vec4(mix(vec3(0.95, 0.9, 0.82), vec3(0.1, 0.06, 0.04), vDark), vAlpha);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  const mesh = new THREE.Mesh(new THREE.BufferGeometry(), material);
  mesh.frustumCulled = false;
  mesh.renderOrder = 10;
  const size = new THREE.Vector2();
  mesh.onBeforeRender = (renderer) => void (uniforms.uHeight.value = renderer.getDrawingBufferSize(size).y);

  return {
    mesh,
    /** Swings them forward a little; `nose` is its twitch, from -1 to 1. */
    twitch: (nose: number) => (uniforms.uTwitch.value = 0.035 * nose),
    fit(positions: Float32Array, headPivot: THREE.Vector3) {
      const [points, alongs, hairs, index]: number[][] = [[], [], [], []];
      for (const { vertex, side, y, length, hair } of roots) {
        const start = new THREE.Vector3().fromArray(positions, vertex).sub(headPivot);
        // No two alike, nor the two sides of the face.
        const odd = Math.sin(hair * 12.9 + side * 4.1);
        const long = length * (1 + 0.12 * odd);
        const brow = y > BROW;
        // Out to the side, fanned up and down, then sweeping back and drooping at the end.
        const out = brow ? new THREE.Vector3(side * 0.55, 1, 0.35) : new THREE.Vector3(side, (y + 0.05) * 3.2 + 0.1 * odd + 0.08, 0.42 - 0.5 * length);
        out.normalize();
        const middle = start.clone().addScaledVector(out, long * 0.5);
        const tip = start.clone().addScaledVector(out, long * 0.86).add(new THREE.Vector3(0, brow ? -0.05 : -0.2 * long, -0.42 * long));
        const curve = new THREE.QuadraticBezierCurve3(start, middle, tip);
        const first = points.length / 3;
        for (let s = 0; s <= SEGMENTS; s++) {
          const [at, along] = [curve.getPoint(s / SEGMENTS), curve.getTangent(s / SEGMENTS)];
          for (const edge of [-1, 1]) {
            points.push(at.x, at.y, at.z);
            alongs.push(along.x, along.y, along.z);
            hairs.push(edge, s / SEGMENTS, hair % 5 === 3 ? 1 : 0);
          }
          const v = first + s * 2;
          if (s < SEGMENTS) index.push(v, v + 1, v + 2, v + 1, v + 3, v + 2);
        }
      }
      mesh.geometry.dispose();
      mesh.geometry = new THREE.BufferGeometry();
      mesh.geometry.setAttribute('position', new THREE.Float32BufferAttribute(points, 3));
      mesh.geometry.setAttribute('along', new THREE.Float32BufferAttribute(alongs, 3));
      mesh.geometry.setAttribute('hair', new THREE.Float32BufferAttribute(hairs, 3));
      mesh.geometry.setIndex(index);
    },
  };
}
