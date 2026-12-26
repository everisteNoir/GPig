import { describe, expect, it } from 'vitest';
import { SPACES } from '../spaces';
import { LANDING, TAKEOFF, type Spot } from './pen';

const distance = (a: Spot, b: Spot) => Math.hypot(a.x - b.x, a.z - b.z);

describe.each(Object.entries(SPACES))('the pen of the %s', (_, { pen }) => {
  const spots = Array.from({ length: 300 }, (_, i) => {
    const [way, far] = [i * 2.4, pen.roam * Math.sqrt((i + 0.5) / 300)];
    return pen.freeSpot({ x: Math.sin(way) * far, z: Math.cos(way) * far });
  });
  const { hide, ...outside } = pen.stands;

  it('finds room to stand anywhere', () => {
    let closest = Infinity;
    for (const spot of [...spots, pen.home, ...[...Object.values(outside), pen.door].filter((stand) => stand !== undefined)]) {
      closest = Math.min(closest, ...pen.solids.map((solid) => distance(spot, solid) - solid.radius));
      expect(Math.hypot(spot.x, spot.z)).toBeLessThan(pen.roam + 0.01);
    }
    expect(closest).toBeGreaterThan(0.8);
  });

  it('leads round everything solid', () => {
    let closest = Infinity;
    spots.forEach((from, i) => {
      const to = spots[(i * 7 + 13) % spots.length];
      const way = [from, ...pen.route(from, to, false)];
      expect(way.at(-1)).toEqual(to);
      for (let leg = 1; leg < way.length; leg++) {
        for (let part = 0; part <= 1; part += 0.05) {
          const at = { x: way[leg - 1].x + (way[leg].x - way[leg - 1].x) * part, z: way[leg - 1].z + (way[leg].z - way[leg - 1].z) * part };
          closest = Math.min(closest, ...pen.solids.map((solid) => distance(at, solid) - solid.radius));
        }
      }
    });
    // Half as wide as the animal is.
    expect(closest).toBeGreaterThan(0.5);
  });

  it('leads up the ramps to every seat and down again', () => {
    expect(pen.seats.length).toBeGreaterThan(pen.decks.length);
    for (const seat of pen.seats) {
      expect(distance(seat, pen.decks[seat.deck])).toBeLessThan(pen.decks[seat.deck].radius - 0.7);
      const [up, down] = [pen.route(pen.home, seat, false), pen.route(seat, pen.home, false)];
      expect(up.at(-1)).toMatchObject({ x: seat.x, y: seat.y, z: seat.z });
      expect(up.flatMap(({ ramp }) => ramp ?? [])).toEqual(pen.ramps.slice(0, seat.deck + 1).map((_, i) => i));
      expect(down.flatMap(({ ramp }) => ramp ?? [])).toEqual(pen.ramps.slice(0, seat.deck + 1).map((_, i) => i).reverse());
      // The floor rises evenly under its feet, and is as high as the seat at the end.
      let [at, highest] = [{ ...pen.home, y: 0 }, 0];
      for (const to of up) {
        const from = at;
        for (let part = 0; part <= 1; part += 0.02) {
          const next = { x: from.x + (to.x - from.x) * part, y: at.y, z: from.z + (to.z - from.z) * part };
          next.y = pen.floorAt(next);
          highest = Math.max(highest, Math.abs(next.y - at.y));
          at = next;
        }
      }
      expect(at.y).toBeCloseTo(seat.y!);
      expect(highest).toBeLessThan(0.15);
    }
  });

  it('takes a runner square over a log in its way', () => {
    const [log] = pen.logs;
    const across = { x: Math.cos(log.turn), z: -Math.sin(log.turn) };
    const from = { x: log.x - across.x * 5, z: log.z - across.z * 5 };
    const to = { x: log.x + across.x * 4, z: log.z + across.z * 4 };
    const path = pen.route(from, to, true);
    const middle = path.findIndex((spot) => Math.abs(distance(spot, log) - LANDING - 0.2) < 0.01);
    expect(distance(path[middle - 1], log)).toBeCloseTo(TAKEOFF + 1);
    expect(pen.route(from, to, false).every((spot) => distance(spot, log) > log.half + 0.8)).toBe(true);
  });

  it.runIf(hide)('goes in and out of the house by the door', () => {
    const door = { x: pen.door!.x, z: pen.door!.z };
    expect(pen.inHouse(hide!)).toBe(true);
    expect(pen.route({ x: 0, z: 3 }, hide!, true).slice(-2)[0]).toEqual(door);
    expect(pen.route(hide!, { x: 0, z: 3 }, true)[0]).toEqual(door);
  });

  it('joins the track where nothing stands', () => {
    for (const spot of spots) {
      const gap = pen.trackGap(spot);
      for (const log of pen.logs) expect(distance(gap, log)).toBeGreaterThan(TAKEOFF + 0.7);
    }
  });
});
