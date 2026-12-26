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
        [a, b].forEach(({ name }, k) => {
          const { place } = herd.members[k].seen;
          if (name !== before[k]) names.set(name, (names.get(name) ?? 0) + 1);
          // Nobody gets stuck on the way to something. At most it lets the other one come all the way down the ramps first.
          const { goal } = herd.members[k].seen;
          if (!goal || Math.hypot(place.x - last[k].x, place.z - last[k].z) > 0.4) [still[k], last[k]] = [0, place];
          else still[k] += FRAME;
          longest = Math.max(longest, still[k]);
          if (pen.levelOf(place) > 0 || herd.members[k].seen.climbing) return;
          furthest = Math.max(furthest, Math.hypot(place.x, place.z));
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
    expect(longest).toBeLessThan(10);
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

  it('come together to dance, with room between them, and one starts just after the other', () => {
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
      const [a, b] = herd.members.map(({ seen }) => seen);
      expect(Math.hypot(a.place.x - b.place.x, a.place.z - b.place.z), meme).toBeGreaterThan(3);
      expect(a.side, meme).toBe(-b.side);
      expect(starts, meme).not.toContain(-1);
      expect(Math.abs(starts[1] - starts[0] - MEMES[meme].offbeat * 60), meme).toBeLessThan(3);
    }
  });
});

describe('a fight', () => {
  const { pen } = SPACES.garden;
  /** Two of them who have just begun one. */
  function squabble(seed: number) {
    const herd = createHerd(pen, 2, seeded(seed));
    for (let i = 0; i < 60 * 3; i++) step(herd);
    for (let i = 0; i < 60 * 180 && !herd.members.every(({ seen }) => seen.doing === 'fight' && seen.ready); i++) {
      // The other one may be busy.
      if (i % 480 === 0 && herd.members[0].seen.doing !== 'fight') herd.members[0].play('fight');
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

  it('often follows when only one of them is fed, and never when both are', () => {
    const fights = { one: 0, both: 0 };
    const meals = 30;
    for (const [who, only] of [['one', 0], ['both', undefined]] as const) {
      for (let seed = 1; seed <= meals; seed++) {
        const herd = createHerd(pen, 2, seeded(seed * 13));
        for (let i = 0; i < 60 * 4; i++) step(herd);
        if (seed % 2) herd.offer(0.4, only);
        else herd.snap(0.4, 0, only === 0);
        let [fought, ate] = [false, false];
        for (let i = 0; i < 60 * 24; i++) {
          const now = step(herd);
          ate ||= now[1].name === 'eat';
          fought ||= now[0].show === 'fight';
        }
        expect(ate, `${who} ${seed}`).toBe(who === 'both');
        if (fought) fights[who]++;
      }
    }
    expect(fights.one / meals).toBeGreaterThan(0.4);
    expect(fights.one / meals).toBeLessThan(0.9);
    expect(fights.both / meals).toBeLessThan(0.15);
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
      // In coarse steps, for it is an hour altogether.
      for (let i = 0; i < 20 * 1200; i++) {
        const now = herd.members.map((one) => one.update(1 / 20, false, 0.4))[0].show === 'fight';
        if (now && !before) fights++;
        before = now;
      }
    }
    expect(fights).toBeGreaterThan(1);
    expect(fights).toBeLessThan(20);
  });
});

describe('dances', () => {
  it('end the way they began, without a jerk', () => {
    for (const [name, { length, move }] of Object.entries(MEMES)) {
      const action = { name: name as keyof typeof MEMES, t: 0, length, side: 1, size: 1, path: [], hurry: false, patience: 0 };
      let quickest = 0;
      let before = move(action) as Record<string, number>;
      let flips = 0;
      for (let t = FRAME; t < length; t += FRAME) {
        const now = move({ ...action, t }) as Record<string, number>;
        for (const key of ['headRoll', 'headYaw', 'headPitch', 'rear', 'stand', 'hop']) quickest = Math.max(quickest, Math.abs((now[key] ?? 0) - (before[key] ?? 0)));
        before = now;
        flips = now.flip ?? 0;
      }
      expect(Math.cos(flips), name).toBeGreaterThan(0.99);
      expect(quickest, name).toBeLessThan(0.16);
      // It has turned round a whole number of times.
      expect(Math.cos(before.turn ?? 0), name).toBeGreaterThan(0.95);
    }
  });

  it('do not unwind when they are over or somebody steps in', () => {
    for (const name of ['uia', 'flip', 'fight'] as const) {
      for (const [petted, frames] of [[0.9, 60], [1.2, 60], [2.6, 60], [3.4, 60], [99, 60 * 7]]) {
        const herd = createHerd(SPACES.garden.pen, 2, seeded(4));
        const step = (hand = false) => herd.members.map((one) => one.update(FRAME, hand, 0.4))[0];
        for (let i = 0; i < 60 * 3; i++) step();
        for (const one of herd.members) one.play(name);
        for (let i = 0; i < 60 * 6 && !herd.members.every(({ seen }) => seen.ready); i++) step();
        for (let i = 0; i < 60 * petted && petted < 99; i++) step();
        // How far it turns the wrong way.
        let [last, back, side] = [step(petted < 99), 0, herd.members[0].seen.side];
        for (let i = 0; i < frames; i++) {
          const now = step(petted < 99);
          for (const key of ['turn', 'flip'] as const) {
            const by = now.pose[key] - last.pose[key];
            back += Math.max(0, -(key === 'turn' ? side : 1) * Math.atan2(Math.sin(by), Math.cos(by)));
          }
          last = now;
        }
        expect(back, `${name} after ${petted} s`).toBeLessThan(Math.PI * 1.05);
      }
    }
  });
});
