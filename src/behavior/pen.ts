// Where everything stands in a space. The scene draws it from these numbers and the
// guinea pig finds its way by them. One unit is about 10 cm; the middle is (0, 0).

export interface Spot {
  x: number;
  z: number;
  /** How high the floor is there: 0, or left out, is the ground. */
  y?: number;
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
  logs: { at: number; kind: 'log' | 'snowy' | 'drift' | 'hurdle' | 'noodle' }[];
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
  /** Round platforms, one higher than the other. A ramp leads up to each from the one before, and to the first from `foot`. */
  tiers?: { foot: Where; decks: (Where & { radius: number; height: number })[] };
  /** Whether there is grass to graze on. */
  grass?: boolean;
}
/** A place on the way somewhere. `ramp` is the number of the ramp that it is at the far end of. */
export interface Step extends Spot {
  ramp?: number;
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
/** It lines up this far from the end of a ramp, and does not mind a step of this height. */
const LINE_UP = 1;
const STEP_UP = 0.35;

const facing = (turn: number) => Math.atan2(Math.sin(turn), Math.cos(turn));
const distance = (a: Spot, b: Spot) => Math.hypot(a.x - b.x, a.z - b.z);
/** The way from `a` to `b`, and how far it is. */
const towards = (a: Spot, b: Spot) => {
  const length = distance(a, b) || 1e-6;
  return { length, x: (b.x - a.x) / length, z: (b.z - a.z) / length };
};
/** Something solid, as a disc. Nothing gets round the back of it when it stands at the `edge`. */
type Solid = Spot & { radius: number; turn: number; edge?: boolean };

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

  const decks = (layout.tiers?.decks ?? []).map(({ at, away, radius, height }) => ({ ...polar(at, away), radius, y: height }));
  /** `low` and `high` are its two ends, `below` and `above` are where to line up for them. */
  const ramps = decks.map((deck, i) => {
    const from = i ? decks[i - 1] : { ...polar(layout.tiers!.foot.at, layout.tiers!.foot.away), radius: 0.15, y: 0 };
    const way = towards(from, deck);
    const at = (away: number, y: number) => ({ x: from.x + way.x * away, z: from.z + way.z * away, y });
    const [start, end] = [from.radius - 0.15, way.length - deck.radius + 0.15];
    return { low: at(start, from.y), high: at(end, deck.y), below: at(start - LINE_UP, from.y), above: at(end + LINE_UP, deck.y), way, turn: Math.atan2(way.x, way.z), run: end - start };
  });
  /** Where to sit up there: two side by side at the top, and one on every other platform, out of the way of those who go on. */
  const seats = decks.flatMap((deck, i): (Stand & { deck: number })[] => {
    const next = ramps[i + 1];
    if (!next) {
      const { way } = ramps[i];
      return [1, -1].map((side) => ({ x: deck.x + way.x * 0.2 + way.z * side * 0.95, z: deck.z + way.z * 0.2 - way.x * side * 0.95, y: deck.y, heading: facing(ramps[i].turn + Math.PI), deck: i }));
    }
    const lane = towards(ramps[i].above, next.below);
    const outside = Math.sign(lane.z * deck.x - lane.x * deck.z);
    const off = (deck.radius - 0.95) * outside;
    return [{ x: deck.x + lane.z * off, z: deck.z - lane.x * off, y: deck.y, heading: Math.atan2(lane.x, lane.z), deck: i }];
  });

  /** What there is no way over or through. */
  const walls: Solid[] = [
    ...decks.filter((deck) => !house || distance(deck, house) > 1).map(({ x, z, turn, radius }, i) => ({ x, z, turn, radius, edge: i < decks.length - 1 })),
    // The first bit of the first ramp is no higher than a step.
    ...ramps.flatMap(({ low, way, run }, i) =>
      Array.from({ length: Math.ceil(run - (i ? 0.4 : 1.3)) }, (_, k) => {
        const along = (i ? 0.4 : 1.3) + k;
        return { x: low.x + way.x * along, z: low.z + way.z * along, turn: Math.atan2(low.x + way.x * along, low.z + way.z * along), radius: 0.8, edge: true };
      }),
    ),
    ...(house ? [{ ...house, radius: 2.3 }] : []),
    ...(hay ? [hay] : []),
    ...(fire ? [fire] : []),
    ...(layout.solids ?? []).map(({ at, away, radius }) => ({ ...polar(at, away), radius })),
  ];
  const solids: Solid[] = [...walls, ...(tunnel ? [{ ...tunnel, radius: 1.75 }] : []), ...logs.map((log) => ({ ...log, radius: log.half }))];
  const inHouse = (spot: Spot) => house !== undefined && (spot.y ?? 0) < 0.1 && distance(spot, house) < house.half + 0.4;

  /** 0 is the ground, 1 and up are the platforms, and halfway in between is on a ramp. */
  function levelOf({ y = 0 }: Spot): number {
    if (y < 0.02) return 0;
    const on = decks.findIndex((deck) => Math.abs(deck.y - y) < 0.02);
    return on >= 0 ? on + 1 : decks.findIndex((deck) => deck.y > y) + 0.5;
  }
  /** How high the floor is under somebody whose feet were at `y` a moment ago. */
  function floorAt({ x, z, y = 0 }: Spot): number {
    let floor = y < STEP_UP ? 0 : -Infinity;
    const step = (height: number) => Math.abs(height - y) < STEP_UP && (floor = Math.max(floor, height));
    for (const deck of decks) if (distance({ x, z }, deck) < deck.radius) step(deck.y);
    for (const { low, high, way, run } of ramps) {
      const [dx, dz] = [x - low.x, z - low.z];
      const along = (dx * way.x + dz * way.z) / run;
      if (along >= 0 && along <= 1 && Math.abs(dx * way.z - dz * way.x) < 0.8) step(low.y + (high.y - low.y) * along);
    }
    return floor === -Infinity ? y : floor;
  }
  /** The nearest place with something under its feet, for somebody who is up there, or in the middle of the `ramp` it is going to take. */
  function footing(spot: Spot, ramp?: number): Spot {
    const level = levelOf(spot);
    const options: Spot[] = [];
    decks.forEach((deck, i) => {
      if (ramp !== undefined || Math.abs(level - i - 1) >= 1) return;
      const out = towards(deck, spot);
      const away = Math.min(out.length, deck.radius - 0.8);
      options.push({ x: deck.x + out.x * away, z: deck.z + out.z * away });
    });
    ramps.forEach(({ below, way, run }, i) => {
      if (ramp === undefined ? Math.abs(level - i - 0.5) > 0.5 : i !== ramp) return;
      const [dx, dz] = [spot.x - below.x, spot.z - below.z];
      const along = Math.min(run + 2 * LINE_UP, Math.max(0, dx * way.x + dz * way.z));
      const across = Math.min(0.1, Math.max(-0.1, dx * way.z - dz * way.x));
      options.push({ x: below.x + way.x * along + way.z * across, z: below.z + way.z * along - way.x * across });
    });
    return options.reduce((a, b) => (distance(b, spot) < distance(a, spot) ? b : a));
  }

  /** The nearest spot where the animal has room to stand. */
  function freeSpot({ x, z }: Spot, things = solids): Spot {
    const spot = { x, z };
    let moved = true;
    // Making way for one thing can bring it close to another.
    for (let pass = 0; moved && pass < 40; pass++) {
      moved = false;
      for (const solid of things) {
        const away = distance(spot, solid);
        const least = solid.radius + WIDTH + 0.05;
        if (away >= least - 1e-6) continue;
        // Towards the middle of the pen when it is dead centre.
        let [dx, dz] = away > 0.01 ? [(spot.x - solid.x) / away, (spot.z - solid.z) / away] : [-Math.sin(solid.turn), -Math.cos(solid.turn)];
        // There is only room on the inner side of what stands at the edge.
        const out = dx * Math.sin(solid.turn) + dz * Math.cos(solid.turn);
        if (solid.edge && out > -0.35) {
          [dx, dz] = [dx - (out + 1) * Math.sin(solid.turn), dz - (out + 1) * Math.cos(solid.turn)];
          const length = Math.hypot(dx, dz);
          [dx, dz] = [dx / length, dz / length];
        }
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
    // Wedged in between two things: there is more room further in.
    return moved ? freeSpot({ x: x * 0.8, z: z * 0.8 }, things) : spot;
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

  /** The place nearest to `from` with free ground for `half` its length each way, along the `heading` or as near to that as can be. */
  function lane(from: Spot, heading: number, half: number): Stand {
    let best = { x: from.x, z: from.z, heading, off: Infinity };
    for (let away = 0; away <= 2 * roam; away += 0.8) {
      for (let i = 0; i < (away ? 12 : 1); i++) {
        const [x, z] = [from.x + Math.sin((i * Math.PI) / 6) * away, from.z + Math.cos((i * Math.PI) / 6) * away];
        for (const turn of [0, 0.3, -0.3, 0.6, -0.6, 0.9, -0.9, 1.3, -1.3]) {
          const off = away + 2.5 * Math.abs(turn);
          if (off >= best.off) continue;
          const way = heading + turn;
          const free = [-1, -0.5, 0, 0.5, 1].every((f) => {
            const spot = { x: x + Math.sin(way) * half * f, z: z + Math.cos(way) * half * f };
            return distance(spot, freeSpot(spot)) < 0.05;
          });
          if (free) best = { x, z, heading: way, off };
        }
      }
    }
    const { off, ...spot } = best;
    return spot;
  }

  /** Whether it can go straight from `a` to `b`. Something it is already moving away from is not in the way, and it may pass as close as it already is. */
  function clear(a: Spot, b: Spot, things: (Spot & { radius: number })[] = solids): boolean {
    const length = distance(a, b) || 1e-6;
    const [ux, uz] = [(b.x - a.x) / length, (b.z - a.z) / length];
    return things.every((solid) => {
      const [dx, dz] = [solid.x - a.x, solid.z - a.z];
      const along = dx * ux + dz * uz;
      return along <= 0 || Math.hypot(dx - ux * Math.min(along, length), dz - uz * Math.min(along, length)) >= Math.min(solid.radius + WIDTH, Math.hypot(dx, dz) - 0.1);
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
   * The places to go through on the way from `from` to `to`, ending with `to`: up or down
   * the ramps that lie in between, and the shortest way round everything on the ground.
   */
  function route(from: Spot, to: Spot, running: boolean, others: Spot[] = []): Step[] {
    let [level, goal] = [levelOf(from), levelOf(to)];
    if (level === goal) return level ? [{ x: to.x, z: to.z, y: to.y }] : onGround(from, to, running, others);
    const way: Step[] = [];
    /** Whether it stands in the mouth of a ramp already, between `near` and `end`, and need not go back to `near` first: somebody may be sitting there. */
    const between = (near: Spot, end: Spot) => {
      const long = distance(near, end);
      const [x, z] = [(end.x - near.x) / long, (end.z - near.z) / long];
      const [dx, dz] = [from.x - near.x, from.z - near.z];
      return !way.length && dx * x + dz * z > -0.3 && dx * x + dz * z < long && Math.abs(dx * z - dz * x) < 1.2;
    };
    for (; level < goal; level = Math.floor(level) + 1) {
      const ramp = Math.floor(level);
      const { below, above } = ramps[ramp];
      // It is on that ramp already when the level is not a whole number.
      if (level === 0) way.push(...onGround(from, { x: below.x, z: below.z }, running, others));
      else if (level === ramp && !between(below, above)) way.push(below);
      way.push({ ...above, ramp });
    }
    for (; level > goal; level = Math.ceil(level) - 1) {
      const ramp = Math.ceil(level) - 1;
      const { below, above } = ramps[ramp];
      if (level === ramp + 1 && !between(above, below)) way.push(above);
      way.push({ ...below, ramp });
    }
    return goal ? [...way, { x: to.x, z: to.z, y: to.y }] : [...way, ...onGround(ramps[0].below, to, running, others)];
  }

  /**
   * The way on the ground. A runner also jumps logs, a walker never does. `others` are
   * lying about somewhere, and have to be gone round as well.
   */
  function onGround(from: Spot, to: Spot, running: boolean, others: Spot[]): Spot[] {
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
    const straight = passable(start, goal);
    while (open.size && !straight) {
      const here = [...open].reduce((best, i) => (left[i] < left[best] ? i : best));
      open.delete(here);
      if (left[here] === Infinity) break;
      for (const i of open) {
        // Not worth a closer look: even the straight line is no shorter.
        if (left[here] + distance(places[i], places[here]) >= left[i] && !(running && i >= corners.length)) continue;
        let step = far(i, here);
        // It would rather jump than go round.
        if (running && jumps.some((jump) => jump.from === places[i] && jump.to === places[here])) step = (TAKEOFF + LANDING) / 2;
        if (left[here] + step < left[i]) [left[i], next[i]] = [left[here] + step, here];
      }
    }

    const way: Spot[] = [];
    if (!straight) {
      const total = places.map((place, i) => left[i] + (passable(start, place) ? distance(start, place) : Infinity));
      const nearest = Math.min(...total);
      // When they have shut it in, it has to squeeze past.
      if (nearest === Infinity && others.length) return onGround(from, to, running, []);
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
    roam, track, gaps, logs, tunnel, house, hay, spout, fire, walls, solids, door, stands, decks, ramps, seats,
    grass: layout.grass ?? false,
    /** Everything it meets on the track. */
    obstacles: tunnel ? [...logs, tunnel] : logs,
    /** Where it starts from: the middle, or as near to it as there is room. */
    home: freeSpot({ x: 0, z: 0 }),
    levelOf, floorAt, footing, inHouse, freeSpot, beside, lane, route, trackGap, atGap, alongTrack, logAhead,
  };
}
