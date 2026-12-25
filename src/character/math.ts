import type { Point } from './guineaPigConfig';

export function smoothstep(edge0: number, edge1: number, value: number): number {
  const t = Math.min(1, Math.max(0, (value - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

/** 1 inside `inner`, 0 outside `outer`, smooth in between. */
export function near(x: number, y: number, z: number, center: Point, inner: number, outer: number): number {
  return 1 - smoothstep(inner, outer, Math.hypot(x - center[0], y - center[1], z - center[2]));
}
