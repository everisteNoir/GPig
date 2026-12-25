import { describe, expect, it } from 'vitest';
import { SPACES } from '../spaces';
import { gapBetween } from './behavior';
import { createHerd } from './herd';
import { MEME_NAMES, MEMES } from './memes';

const FRAME = 1 / 60;
function seeded(seed = 1) {
  return () => (seed = (seed * 16807) % 2147483647) / 2147483647;
}
type Herd = ReturnType<typeof createHerd>;
const step = (herd: Herd) => herd.members.map((one) => one.update(FRAME, false, 0.4));

describe.each(Object.entries(SPACES))('two of them in the %s', (_, { pen }) => {
  it('get along without walking through each other or anything else', () => {
    let closest = Infinity;
    let nearest = Infinity;
    let overlap = 0;
    let furthest = 0;
    let longest = 0;
    const names = new Map<string, number>();
    const frames = 60 * 300;
    for (let seed = 1; seed <= 3; seed++) {
      const herd = createHerd(pen, 2, seeded(seed * 77));
      const still = [0, 0];
      const last = herd.members.map(({ seen }) => seen.place);
      let before = ['', ''];
      for (let i = 0; i < frames; i++) {
        const [a, b] = step(herd);
        // Where they stand: in a fight they throw themselves at each other.
        const [here, there] = herd.members.map(({ seen }) => seen.place);
        const { wide } = gapBetween(here, there);
        closest = Math.min(closest, wide);
        if (wide < 1.3) overlap++;
        [a, b].forEach(({ name, place }, k) => {
          if (name !== before[k]) names.set(name, (names.get(name) ?? 0) + 1);
          furthest = Math.max(furthest, Math.hypot(place.x, place.z));
          // Nobody gets stuck on the way to something.
          const { goal } = herd.members[k].seen;
          if (!goal || Math.hypot(place.x - last[k].x, place.z - last[k].z) > 0.4) [still[k], last[k]] = [0, place];
          else still[k] += FRAME;
          longest = Math.max(longest, still[k]);
          for (const solid of pen.solids) {
            if (pen.obstacles.some(({ x, z }) => x === solid.x && z === solid.z) || (pen.house?.x === solid.x && pen.house.z === solid.z)) continue;
            nearest = Math.min(nearest, Math.hypot(place.x - solid.x, place.z - solid.z) - solid.radius);
          }
        });
        before = [a.name, b.name];
      }
    }
    expect(closest).toBeGreaterThan(0.9);
    expect(overlap / (frames * 3)).toBeLessThan(0.002);
    expect(nearest).toBeGreaterThan(0.2);
    expect(furthest).toBeLessThan(pen.roam + 0.7);
    expect(longest).toBeLessThan(5);
    expect(names.get('greet')).toBeGreaterThan(0);
  });

  it('both come running for lettuce, and eat side by side', () => {
    for (let seed = 1; seed <= 6; seed++) {
      const herd = createHerd(pen, 2, seeded(seed));
      for (let i = 0; i < 60 * seed * 3; i++) step(herd);
      herd.snap(0.4);
      const eaten = [0, 0];
      let apart = Infinity;
      for (let i = 0; i < 60 * 25; i++) {
        const now = step(herd);
        now.forEach(({ name }, k) => (eaten[k] += name === 'eat' ? 1 : 0));
        if (now.every(({ name }) => name === 'eat')) apart = Math.min(apart, gapBetween(now[0].place, now[1].place).wide);
      }
      expect(Math.min(...eaten), `seed ${seed}`).toBeGreaterThan(60);
      expect(apart).toBeGreaterThan(1.3);
      expect(herd.eating).toBe(false);
    }
  });

  it('come together to dance, and start at the same time', () => {
    for (const meme of MEME_NAMES) {
      const herd = createHerd(pen, 2, seeded(5));
      for (let i = 0; i < 60 * 12; i++) step(herd);
      herd.perform(meme, 0.4);
      const starts = [-1, -1];
      let wait = 0;
      for (; wait < 60 * 12 && starts.includes(-1); wait++) {
        step(herd).forEach((one, k) => {
          if (one.show === meme && starts[k] < 0) starts[k] = wait;
          if (one.show === meme) expect(Math.cos(one.place.heading - 0.4)).toBeGreaterThan(0.95);
        });
      }
      expect(starts, meme).not.toContain(-1);
      expect(Math.abs(starts[0] - starts[1]), meme).toBeLessThan(3);
    }
  });
});

describe('a fight', () => {
  const { pen } = SPACES.garden;
  /** Two of them who have just begun one. */
  function squabble(seed: number) {
    const herd = createHerd(pen, 2, seeded(seed));
    for (let i = 0; i < 60 * 3; i++) step(herd);
    for (let i = 0; i < 60 * 60 && !herd.members.every(({ seen }) => seen.doing === 'fight' && seen.ready); i++) {
      // The other one may be busy.
      if (i % 480 === 0) herd.members[0].play('fight');
      step(herd);
    }
    return herd;
  }

  it('is between two, who strike in turn and then make up', () => {
    for (let seed = 1; seed <= 5; seed++) {
      const herd = squabble(seed);
      const [a, b] = step(herd);
      expect([a.name, b.name], `seed ${seed}`).toEqual(['fight', 'fight']);
      expect(herd.members[0].seen.side).toBe(-herd.members[1].seen.side);
      expect(Math.abs(a.shown - b.shown)).toBeLessThan(0.1);
      for (let i = 0; i < 60 * 6.6; i++) step(herd);
      expect(herd.members.map(({ seen }) => seen.doing)).toEqual(['greet', 'greet']);
    }
  });

  it('is over as soon as somebody steps in', () => {
    const herd = squabble(2);
    for (let i = 0; i < 60 * 2; i++) step(herd);
    for (let i = 0; i < 60; i++) herd.members.forEach((one, k) => one.update(FRAME, k === 0, 0.4));
    expect(herd.members.map(({ seen }) => seen.doing)).not.toContain('fight');
  });

  it('does not happen often', () => {
    let fights = 0;
    for (let seed = 1; seed <= 3; seed++) {
      const herd = createHerd(pen, 2, seeded(seed * 31));
      let before = false;
      for (let i = 0; i < 60 * 1200; i++) {
        const now = step(herd)[0].show === 'fight';
        if (now && !before) fights++;
        before = now;
      }
    }
    expect(fights).toBeGreaterThan(3);
    expect(fights).toBeLessThan(20);
  });
});

describe('dances', () => {
  it('end the way they began, without a jerk', () => {
    for (const [name, { length, move }] of Object.entries(MEMES)) {
      const action = { name: name as keyof typeof MEMES, t: 0, length, side: 1, size: 1, path: [], hurry: false, patience: 0 };
      let quickest = 0;
      let before = move(action) as Record<string, number>;
      for (let t = FRAME; t < length; t += FRAME) {
        const now = move({ ...action, t }) as Record<string, number>;
        for (const key of ['headRoll', 'headYaw', 'headPitch', 'rear', 'stand', 'hop']) quickest = Math.max(quickest, Math.abs((now[key] ?? 0) - (before[key] ?? 0)));
        before = now;
      }
      expect(quickest, name).toBeLessThan(0.16);
      // It has turned round a whole number of times.
      expect(Math.cos(before.turn ?? 0), name).toBeGreaterThan(0.95);
    }
  });
});
