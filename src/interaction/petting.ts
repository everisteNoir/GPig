import * as THREE from 'three';
import type { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import type { GuineaPig } from '../character/loadGuineaPig';
import type { Touch } from './reactions';
import { regionAt } from './regions';

/**
 * A drag that starts on the guinea pig pets it; a drag that starts anywhere else
 * turns the camera. Works the same for mouse, pen and finger.
 */
export function createPetting(element: HTMLElement, camera: THREE.Camera, controls: OrbitControls, pig: GuineaPig) {
  const raycaster = new THREE.Raycaster();
  const pointer = new THREE.Vector2();
  let pettingId: number | null = null;
  // The latest pointer position that still has to be looked at.
  let pending: PointerEvent | null = null;
  let touch: Touch | null = null;
  // Kept until the next frame, so a tap shorter than a frame is not lost.
  let tapped: Touch | null = null;

  function pick(event: PointerEvent): Touch | null {
    const box = element.getBoundingClientRect();
    pointer.set(((event.clientX - box.left) / box.width) * 2 - 1, 1 - ((event.clientY - box.top) / box.height) * 2);
    raycaster.setFromCamera(pointer, camera);
    const hit = pig.pick(raycaster);
    return hit && { region: regionAt(hit.base), ...hit };
  }

  // In the capture phase, so the camera controls are already off when they see the event.
  element.addEventListener(
    'pointerdown',
    (event) => {
      if (!event.isPrimary || event.button !== 0) return;
      const hit = pick(event);
      if (!hit) return;
      pettingId = event.pointerId;
      controls.enabled = false;
      element.setPointerCapture(event.pointerId);
      touch = tapped = hit;
    },
    { capture: true },
  );

  element.addEventListener('pointermove', (event) => {
    const hovering = pettingId === null && event.pointerType === 'mouse' && event.buttons === 0;
    if (hovering || event.pointerId === pettingId) pending = event;
  });

  const release = (event: PointerEvent) => {
    if (event.pointerId !== pettingId) return;
    pettingId = null;
    pending = null;
    touch = null;
    controls.enabled = true;
  };
  for (const type of ['pointerup', 'pointercancel', 'lostpointercapture'] as const) element.addEventListener(type, release);

  return {
    /** What is being touched right now. Call once per frame. */
    update(): Touch | null {
      if (pending) {
        const hit = pick(pending);
        pending = null;
        if (pettingId === null) element.style.cursor = hit ? 'pointer' : '';
        else touch = hit;
      }
      const current = touch ?? tapped;
      tapped = null;
      return current;
    },
  };
}
