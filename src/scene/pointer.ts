import * as THREE from 'three';
import type { Spot } from '../behavior/pen';
import { smoothstep } from '../character/math';

/** How many seconds it is there. */
const SHOWN = 2.6;

/** A flat arrow that bobs over one of them for a moment, to say which one is meant. */
export function createPointer(scene: THREE.Scene) {
  const canvas = new OffscreenCanvas(128, 128);
  const paint = canvas.getContext('2d')!;
  paint.beginPath();
  for (const [x, y] of [[46, 14], [82, 14], [82, 60], [110, 60], [64, 114], [18, 60], [46, 60]]) paint.lineTo(x, y);
  paint.closePath();
  paint.lineJoin = 'round';
  paint.lineWidth = 14;
  paint.strokeStyle = '#8a6f4e';
  paint.stroke();
  paint.fillStyle = '#ffcf2e';
  paint.fill();
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  const arrow = new THREE.Sprite(new THREE.SpriteMaterial({ map, depthTest: false, fog: false, toneMapped: false }));
  arrow.renderOrder = 10;
  arrow.visible = false;
  scene.add(arrow);
  let left = 0;

  return {
    show: () => void (left = SHOWN),
    hide() {
      left = 0;
      arrow.visible = false;
    },
    /** Call every frame. */
    update(dt: number, { x, y = 0, z }: Spot, camera: THREE.Camera) {
      left = Math.max(0, left - dt);
      arrow.visible = left > 0;
      const size = smoothstep(0, 0.2, left) * smoothstep(0, 0.2, SHOWN - left);
      // As large on the screen from far off as from close by.
      const away = camera.position.distanceTo(arrow.position.set(x, y + 2.5 + 0.13 * Math.abs(Math.sin(left * 6)), z));
      arrow.scale.setScalar(Math.max(0.001, 0.07 * away * size));
    },
  };
}
