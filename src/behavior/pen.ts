// Where everything stands in a space. The scene draws it from these numbers and the
// guinea pig finds its way by them. One unit is about 10 cm; the middle is (0, 0).

export interface Spot {
  x: number;
  z: number;
}
/** Where to stand to do something, and the way to face. */
export interface Stand extends Spot {
  heading: number;
}
/** A direction from the middle, in degrees from +Z towards +X, and how far to go. */
interface Where {
  at: number;
  away: number;
}

export interface Layout {
  /** How far from the middle the animal itself goes. */
  roam: number;
  /** It runs laps on a round track of this radius, over the logs and through the tunnel. */
  track: number;
  /** The directions of places on the track with nothing in the way, for joining and leaving it. */
  gaps: number[];
  /** Low things that lie across the track, to jump over. */
  logs: { at: number; kind: 'log' | 'snowy' | 'hurdle' | 'noodle' }[];
  /** Everything from here on is only in some of the spaces. */
  tunnel?: number;
  /** Its door looks towards the middle. */
  house?: Where;
  hay?: Where;
  /** The tip of the water bottle's spout. */
  spout?: Where;
  /** `side` is the direction from the fire to where it lies down to get warm. */
  fire?: Where & { side: number };
  /** Anything else to go round. */
  solids?: (Where & { radius: number })[];
  /** Whether there is grass to graze on. */
  grass?: boolean;
}

/** A spot that is some way from the middle, in a direction given in degrees from +Z towards +X. */
export const polar = (degrees: number, radius: number) => {
  const turn = (degrees * Math.PI) / 180;
  return { x: Math.sin(turn) * radius, z: Math.cos(turn) * radius, turn };
};

export const LOG_HEIGHT = 0.5;
/** How far a runner has to be from a log to take off, and how far behind it it lands. */
export const TAKEOFF = 2.1;
export const LANDING = 2.1;
const WIDTH = 0.9;

const facing = (turn: number) => Math.atan2(Math.sin(turn), Math.cos(turn));
const distance = (a: Spot, b: Spot) => Math.hypot(a.x - b.x, a.z - b.z);

export type Pen = ReturnType<typeof createPen>;

export function createPen(layout: Layout) {
  const { roam, track } = layout;
  const place = <T extends object>(where: Where | undefined, more: T) => where && { ...polar(where.at, where.away), ...more };
  /** `turn` is the way their ends point. */
  const logs = layout.logs.map(({ at, kind }) => ({ ...polar(at, track), half: 1.15, kind }));
  const tunnel = place(layout.tunnel === undefined ? undefined : { at: layout.tunnel, away: track }, { length: 2.8, radius: 1.25 });
  const house = place(layout.house, { half: 1.75 });
  const hay = place(layout.hay, { radius: 1.05 });
  const spout = place(layout.spout, { height: 1.2 });
  const fire = place(layout.fire, { radius: 0.8 });
  const gaps = layout.gaps.map((degrees) => polar(degrees, track));

  /** In front of something, looking at it. */
  const before = (where: Where | undefined, gap: number): Stand | undefined => {
    if (!where) return undefined;
    const { x, z, turn } = polar(where.at, where.away - gap);
    return { x, z, heading: facing(turn) };
  };
  /** Just outside the door. */
  const door = before(layout.house, 3.3);
  const bed = before(layout.house, 0.7);
  /** Where it goes for the things it can only do in one place. In the house it lies with its head out. */
  const stands: { hide?: Stand; hay?: Stand; drink?: Stand; warm?: Stand } = {
    hide: bed && { ...bed, heading: facing(bed.heading + Math.PI) },
    hay: before(layout.hay, 2.45),
    drink: before(layout.spout, 1.3),
  };
  if (fire && layout.fire) {
    const { x, z, turn } = polar(layout.fire.side, 3.1);
    stands.warm = { x: fire.x + x, z: fire.z + z, heading: facing(turn + Math.PI) };
  }

  /** What there is no way over or through. */
  const walls = [
    ...(house ? [{ ...house, radius: 2.3 }] : []),
    ...(hay ? [hay] : []),
    ...(fire ? [fire] : []),
    ...(layout.solids ?? []).map(({ at, away, radius }) => ({ ...polar(at, away), radius })),
  ];
  const solids = [...walls, ...(tunnel ? [{ ...tunnel, radius: 1.75 }] : []), ...logs.map((log) => ({ ...log, radius: log.half }))];
  const inHouse = (spot: Spot) => house !== undefined && distance(spot, house) < house.half + 0.4;

  /** The nearest spot where the animal has room to stand. */
  function freeSpot({ x, z }: Spot, things = solids): Spot {
    const spot = { x, z };
    // Making way for one thing can bring it close to another.
    for (let pass = 0, moved = true; moved && pass < 40; pass++) {
      moved = false;
      for (const solid of things) {
        const away = distance(spot, solid);
        const least = solid.radius + WIDTH + 0.05;
        if (away >= least - 1e-6) continue;
        // Towards the middle of the pen when it is dead centre.
        const [dx, dz] = away > 0.01 ? [(spot.x - solid.x) / away, (spot.z - solid.z) / away] : [-Math.sin(solid.turn), -Math.cos(solid.turn)];
        spot.x = solid.x + dx * least;
        spot.z = solid.z + dz * least;
        moved = true;
      }
      const out = Math.hypot(spot.x, spot.z);
      if (out > roam + 1e-6) {
        spot.x *= roam / out;
        spot.z *= roam / out;
        moved = true;
      }
    }
    return spot;
  }

  /** Room for another one next to somebody who stands at `spot` and faces that way, looking the same way. */
  function beside(spot: Spot, heading: number, gap = 2.3): Stand {
    const options = [1, -1, 1.35, -1.35, 0.6, -0.6, 2, -2].map((turn) => {
      const way = heading + (turn * Math.PI) / 2;
      const wish = { x: spot.x + Math.sin(way) * gap, z: spot.z + Math.cos(way) * gap };
      const free = freeSpot(wish);
      return { ...free, heading, off: distance(wish, free) + Math.max(0, gap - distance(spot, free)) * 3 };
    });
    const { off, ...best } = options.find((option) => option.off < 0.05) ?? options.reduce((a, b) => (b.off < a.off ? b : a));
    return best;
  }

  /** Whether it can go straight from `a` to `b`. Something it is already moving away from is not in the way. */
  function clear(a: Spot, b: Spot, things: (Spot & { radius: number })[] = solids): boolean {
    const length = distance(a, b) || 1e-6;
    const [ux, uz] = [(b.x - a.x) / length, (b.z - a.z) / length];
    return things.every((solid) => {
      const [dx, dz] = [solid.x - a.x, solid.z - a.z];
      const along = dx * ux + dz * uz;
      return along <= 0 || Math.hypot(dx - ux * Math.min(along, length), dz - uz * Math.min(along, length)) >= solid.radius + WIDTH;
    });
  }

  /** Corners to turn: a ring of spots round everything solid, where there is room. */
  const corners = solids.flatMap((solid) =>
    Array.from({ length: 12 }, (_, i) => {
      const away = solid.radius + WIDTH + 0.2;
      return { x: solid.x + Math.sin((i * Math.PI) / 6) * away, z: solid.z + Math.cos((i * Math.PI) / 6) * away };
    }),
  ).filter((corner) => distance(corner, freeSpot(corner)) < 0.01);

  /** Each log can be jumped both ways, from a spot square in front of it to one behind it. */
  const jumps = logs.flatMap((log) =>
    [1, -1].map((side) => {
      const [nx, nz] = [Math.cos(log.turn) * side, -Math.sin(log.turn) * side];
      const [ahead, after] = [TAKEOFF + 1, LANDING + 0.2];
      return { from: { x: log.x - nx * ahead, z: log.z - nz * ahead }, to: { x: log.x + nx * after, z: log.z + nz * after } };
    }),
  ).filter(({ from, to }) => distance(from, freeSpot(from)) < 0.01 && distance(to, freeSpot(to)) < 0.01);

  const fixed: Spot[] = [...corners, ...jumps.flatMap((jump) => [jump.from, jump.to])];
  const distances = fixed.map((a) => fixed.map((b) => (clear(a, b) ? distance(a, b) : Infinity)));

  /**
   * The places to go through on the way from `from` to `to`, ending with `to`: the
   * shortest way round everything. A runner also jumps logs, a walker never does.
   * `others` are lying about somewhere, and have to be gone round as well.
   */
  function route(from: Spot, to: Spot, running: boolean, others: Spot[] = []): Spot[] {
    const start = door && inHouse(from) ? door : from;
    const goal = door && inHouse(to) ? door : to;
    // It may still go right up to one of them.
    const bodies = others.map((other) => ({ x: other.x, z: other.z, radius: Math.min(1.9, distance(other, goal) - 0.1) - WIDTH }));
    const round = bodies.flatMap((body) => Array.from({ length: 12 }, (_, i) => ({ x: body.x + Math.sin((i * Math.PI) / 6) * 2.25, z: body.z + Math.cos((i * Math.PI) / 6) * 2.25 })));
    const places = [...fixed, ...round.filter((spot) => distance(spot, freeSpot(spot)) < 0.01)];
    const far = (i: number, j: number) => {
      const [a, b] = [places[i], places[j]];
      const away = i < fixed.length && j < fixed.length ? distances[i][j] : clear(a, b) ? distance(a, b) : Infinity;
      return away < Infinity && clear(a, b, bodies) ? away : Infinity;
    };
    const passable = (a: Spot, b: Spot) => clear(a, b) && clear(a, b, bodies);
    // Worked out backwards from the goal, so that each place knows where to go next.
    const left = places.map((place) => (passable(place, goal) ? distance(place, goal) : Infinity));
    const next = places.map(() => -1);
    const open = new Set(places.keys());
    while (open.size) {
      const here = [...open].reduce((best, i) => (left[i] < left[best] ? i : best));
      open.delete(here);
      for (const i of open) {
        let step = far(i, here);
        // It would rather jump than go round.
        if (running && jumps.some((jump) => jump.from === places[i] && jump.to === places[here])) step = (TAKEOFF + LANDING) / 2;
        if (left[here] + step < left[i]) [left[i], next[i]] = [left[here] + step, here];
      }
    }

    const way: Spot[] = [];
    if (!passable(start, goal)) {
      const total = places.map((place, i) => left[i] + (passable(start, place) ? distance(start, place) : Infinity));
      const nearest = Math.min(...total);
      // When they have shut it in, it has to squeeze past.
      if (nearest === Infinity && others.length) return route(from, to, running);
      for (let i = total.indexOf(nearest); i >= 0; i = next[i]) way.push(places[i]);
    }
    return [...(start === from ? [] : [start]), ...way, goal, ...(goal === to ? [] : [to])].map(({ x, z }) => ({ x, z }));
  }

  /** The nearest place to get on the track. */
  function trackGap(from: Spot): Spot {
    return gaps.reduce((best, spot) => (distance(from, spot) < distance(from, best) ? spot : best));
  }
  const atGap = ({ x, z }: Spot) => gaps.some(({ turn }) => Math.abs(facing(Math.atan2(x, z) - turn)) < 0.2);

  /** How far it is along the track to the next of `things`, going round clockwise or not. */
  function alongTrack({ x, z }: Spot, side: number, things: readonly { turn: number }[]): number {
    const here = Math.atan2(x, z);
    return Math.min(...things.map(({ turn }) => (((side * (turn - here)) % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2))) * track;
  }

  /** The next log a runner going straight on will have to jump: how far off it is, and the way to go to cross it squarely. */
  function logAhead(at: Spot & { heading: number }): { away: number; heading: number } | null {
    const [hx, hz] = [Math.sin(at.heading), Math.cos(at.heading)];
    let nearest: { away: number; heading: number } | null = null;
    for (const log of logs) {
      const [nx, nz] = [Math.cos(log.turn), -Math.sin(log.turn)];
      const square = hx * nx + hz * nz;
      if (Math.abs(square) < 0.7) continue;
      const away = ((log.x - at.x) * nx + (log.z - at.z) * nz) / square;
      const across = (at.x + hx * away - log.x) * Math.sin(log.turn) + (at.z + hz * away - log.z) * Math.cos(log.turn);
      if (away > 0 && away < 7 && Math.abs(across) < log.half + 0.6 && (!nearest || away < nearest.away)) {
        nearest = { away, heading: Math.atan2(nx * Math.sign(square), nz * Math.sign(square)) };
      }
    }
    return nearest;
  }

  return {
    roam, track, logs, tunnel, house, hay, spout, fire, walls, solids, door, stands,
    grass: layout.grass ?? false,
    /** Everything it meets on the track. */
    obstacles: tunnel ? [...logs, tunnel] : logs,
    /** Where it starts from: the middle, or as near to it as there is room. */
    home: freeSpot({ x: 0, z: 0 }),
    inHouse, freeSpot, beside, route, trackGap, atGap, alongTrack, logAhead,
  };
}
