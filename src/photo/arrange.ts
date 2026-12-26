import type { Vector3 } from 'three';
import type { Pen, Spot, Stand } from '../behavior/pen';
import type { Stance } from './postures';

/** How fine two bodies are compared. It leaves room for the fur between them. */
const CELL = 0.13;

/**
 * Two of them who do the same thing do it side by side. Seen from the side, the one behind is also
 * further away: the other one's back then hides nothing of its face.
 */
export function sideBySide(stance: Stance): [Stance, Stance] {
  // On its back it lies with its head where its tail would be.
  const across = Math.sin(stance.turn) * Math.cos(stance.pose.flip ?? 0);
  return [{ ...stance, right: -0.1, near: 0.08 * across }, { ...stance, right: 0.1, near: -0.08 * across }];
}

/** How far `second` has to move in the direction (x, z), which is 1 long, until it no longer is where `first` is. Below 0 there is space between them. */
export function overlap(first: readonly Vector3[], second: readonly Vector3[], x: number, z: number): number {
  const reach = new Map<string, number>();
  const cell = (point: Vector3) => [Math.round((point.z * x - point.x * z) / CELL), Math.round(point.y / CELL)];
  for (const point of first) {
    const along = point.x * x + point.z * z;
    const [side, up] = cell(point);
    for (const a of [-1, 0, 1]) {
      for (const b of [-1, 0, 1]) {
        const key = `${side + a} ${up + b}`;
        reach.set(key, Math.max(reach.get(key) ?? -Infinity, along));
      }
    }
  }
  return Math.max(...second.map((point) => (reach.get(cell(point).join(' ')) ?? -Infinity) - point.x * x - point.z * z));
}

/** Moves two of them apart, each as far as the other, by `more`. */
export function spread([first, second]: readonly [Stance, Stance], more: number): [Stance, Stance] {
  const [right, near] = [(second.right ?? 0) - (first.right ?? 0), (second.near ?? 0) - (first.near ?? 0)];
  const share = more / 2 / Math.hypot(right, near);
  const moved = (stance: Stance, by: number) => ({ ...stance, right: (stance.right ?? 0) + right * by, near: (stance.near ?? 0) + near * by });
  return [moved(first, -share), moved(second, share)];
}

/**
 * Where each of them stands, round `start`, for a camera that looks from the direction `view`.
 * In a space they stay out of the things in it: they move up together until there is room for all.
 */
export function arrange(stances: readonly Stance[], start: Spot, view: number, pen: Pen | null): Stand[] {
  const [sin, cos] = [Math.sin(view), Math.cos(view)];
  const offsets = stances.map(({ right = 0, near = 0 }) => ({ x: right * cos + near * sin, z: near * cos - right * sin }));
  const middle = { x: start.x, z: start.z };
  for (let pass = 0, moved = 1; pen && moved > 0.02 && pass < 60; pass++) {
    moved = 0;
    for (const { x, z } of offsets) {
      const free = pen.freeSpot({ x: middle.x + x, z: middle.z + z });
      const [dx, dz] = [free.x - middle.x - x, free.z - middle.z - z];
      middle.x += dx;
      middle.z += dz;
      moved = Math.max(moved, Math.hypot(dx, dz));
    }
  }
  return offsets.map(({ x, z }, i) => ({ x: middle.x + x, z: middle.z + z, y: start.y, heading: view + stances[i].turn }));
}
