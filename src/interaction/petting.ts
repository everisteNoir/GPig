import * as THREE from 'three';
import type { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import type { Pet } from '../pet';
import type { Touch } from './reactions';
import { regionAt } from './regions';

/** A touch, and which of them it is on. */
export type Contact = Touch & { pet: Pet };

/**
 * A drag that starts on a guinea pig pets it; a drag that starts anywhere else
 * turns the camera. Works the same for mouse, pen and finger.
 */
export function createPetting(element: HTMLElement, camera: THREE.Camera, controls: OrbitControls, pets: Pet[]) {
  const raycaster = new THREE.Raycaster();
  const pointer = new THREE.Vector2();
  let pettingId: number | null = null;
  // The latest pointer position that still has to be looked at.
  let pending: PointerEvent | null = null;
  let touch: Contact | null = null;
  // Kept until the next frame, so a tap shorter than a frame is not lost.
  let tapped: Contact | null = null;
  let choosing = false;
  /** What the pointer went down on, while that only chooses. */
  let aimed: { hit: Contact; x: number; y: number } | null = null;

  function pick(event: PointerEvent): Contact | null {
    const box = element.getBoundingClientRect();
    pointer.set(((event.clientX - box.left) / box.width) * 2 - 1, 1 - ((event.clientY - box.top) / box.height) * 2);
    raycaster.setFromCamera(pointer, camera);
    let nearest: Contact | null = null;
    let away = Infinity;
    for (const pet of pets) {
      if (!pet.pig.object.visible) continue;
      const hit = pet.pig.pick(raycaster);
      if (hit && hit.away < away) [nearest, away] = [{ region: regionAt(hit.base), base: hit.base, at: hit.at, pet }, hit.away];
    }
    return nearest;
  }

  // In the capture phase, so the camera controls are already off when they see the event.
  element.addEventListener(
    'pointerdown',
    (event) => {
      if (!event.isPrimary || event.button !== 0) return;
      const hit = pick(event);
      if (!hit) return;
      if (choosing) {
        aimed = { hit, x: event.clientX, y: event.clientY };
        return;
      }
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
    // It was a tap and not a drag.
    if (aimed && event.type === 'pointerup' && Math.hypot(event.clientX - aimed.x, event.clientY - aimed.y) < 6) tapped = aimed.hit;
    aimed = null;
    if (event.pointerId !== pettingId) return;
    pettingId = null;
    pending = null;
    touch = null;
    controls.enabled = true;
  };
  for (const type of ['pointerup', 'pointercancel', 'lostpointercapture'] as const) element.addEventListener(type, release);

  return {
    /** While pictures are taken or oranges stacked, a tap only chooses one of them, and every drag turns the camera. */
    chooseOnly: (on: boolean) => void (choosing = on),
    /** What is being touched right now. Call once per frame. */
    update(): Contact | null {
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
