import { LOG_HEIGHT, type Pen, type Spot, type Stand } from './pen';

/** Something round that is flying, bouncing or rolling about. */
export interface Rolling {
  x: number;
  y: number;
  z: number;
  /** Its speed, in units per second. */
  vx: number;
  vy: number;
  vz: number;
  radius: number;
  /** How many seconds it has been lying still. */
  lain?: number;
}

const GRAVITY = 15;
const BOUNCE = 0.58;
/** It rolls to a stop, losing this much of its speed per second. */
const DRAG = 0.85;
/** When it has been lying in some corner for this long, a breeze brings it back. */
const FORGOTTEN = 6;
/** A guinea pig from above, for a ball: how far its discs are from its middle, how wide they are, and how tall it is. */
const BODY = { discs: [-0.7, 0, 0.7], radius: 0.74, tall: 1.4 };

/** Pushes it out of something round, off which it bounces. */
function bump(one: Rolling, { x, z }: Spot, least: number, spring: number): boolean {
  const [dx, dz] = [one.x - x, one.z - z];
  const away = Math.hypot(dx, dz);
  if (away >= least) return false;
  const [nx, nz] = away > 1e-3 ? [dx / away, dz / away] : [1, 0];
  [one.x, one.z] = [x + nx * least, z + nz * least];
  const into = one.vx * nx + one.vz * nz;
  if (into < 0) {
    one.vx -= (1 + spring) * into * nx;
    one.vz -= (1 + spring) * into * nz;
  }
  return true;
}
/** The point of a line through `middle`, `half` long each way, that is nearest to it. */
const nearest = (one: Spot, middle: Spot, [ux, uz]: [number, number], half: number) => {
  const along = Math.max(-half, Math.min(half, (one.x - middle.x) * ux + (one.z - middle.z) * uz));
  return { x: middle.x + ux * along, z: middle.z + uz * along };
};

/** Moves it on by `dt` seconds. It bounces off the floor, whatever stands about, the fence, and the `bodies`. */
export function roll(one: Rolling, dt: number, pen: Pen, bodies: readonly Stand[] = []): void {
  one.lain = one.vx || one.vz ? 0 : (one.lain ?? 0) + dt;
  if (one.lain > FORGOTTEN) {
    const away = Math.hypot(one.x, one.z) || 1;
    [one.vx, one.vy, one.vz] = [(-3.2 * one.x) / away, 2.5, (-3.2 * one.z) / away];
  }
  const steps = Math.ceil(dt * 120);
  const step = dt / steps;
  for (let i = 0; i < steps; i++) {
    one.vy -= GRAVITY * step;
    one.x += one.vx * step;
    one.y += one.vy * step;
    one.z += one.vz * step;
    if (one.y < one.radius) {
      one.y = one.radius;
      one.vy = one.vy < -1 ? -BOUNCE * one.vy : 0;
      const slower = Math.exp(-DRAG * step);
      one.vx *= slower;
      one.vz *= slower;
      if (Math.hypot(one.vx, one.vz) < 0.06) one.vx = one.vz = 0;
    }
    // Not quite up against anything, or they could not get at it.
    for (const wall of pen.walls) bump(one, wall, wall.radius + one.radius + 0.25, BOUNCE);
    if (pen.tunnel) {
      const { turn, length, radius } = pen.tunnel;
      bump(one, nearest(one, pen.tunnel, [Math.cos(turn), -Math.sin(turn)], length / 2), radius + one.radius, BOUNCE);
    }
    for (const log of pen.logs) if (one.y - one.radius < LOG_HEIGHT) bump(one, nearest(one, log, [Math.sin(log.turn), Math.cos(log.turn)], log.half), 0.28 + one.radius, BOUNCE);
    for (const { x, y = 0, z, heading } of bodies) {
      if (one.y - one.radius > y + BODY.tall || one.y < y) continue;
      for (const off of BODY.discs) bump(one, { x: x + Math.sin(heading) * off, z: z + Math.cos(heading) * off }, BODY.radius + one.radius, 0.5);
    }
    // It stays where they can still get round behind it.
    const [out, edge] = [Math.hypot(one.x, one.z), pen.roam + 0.2];
    if (out > edge) {
      const [nx, nz] = [one.x / out, one.z / out];
      const into = one.vx * nx + one.vz * nz;
      [one.x, one.z] = [nx * edge, nz * edge];
      if (into > 0) [one.vx, one.vz] = [one.vx - (1 + BOUNCE) * into * nx, one.vz - (1 + BOUNCE) * into * nz];
    }
  }
}
