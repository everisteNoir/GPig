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
