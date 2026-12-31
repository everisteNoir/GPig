import { describe, expect, it } from 'vitest';
import { SPACES } from '../spaces';
import { roll, type Rolling } from './ball';
import { gapBetween } from './behavior';
import { createHerd } from './herd';
import type { Pen } from './pen';
import { HIGHEST, reachFor, TRAIN, TUG, type Stalk } from './play';

const FRAME = 1 / 60;
function seeded(seed = 1) {
  return () => (seed = (seed * 16807) % 2147483647) / 2147483647;
}
const begin = (pen: Pen, seed: number, seconds = 4) => {
  const herd = createHerd(pen, 2, seeded(seed));
  const step = () => {
    herd.update(FRAME, 0.4);
    return herd.members.map((one) => one.update(FRAME, false, 0.4));
  };
  for (let t = 0; t < seconds; t += FRAME) step();
  return { herd, step };
};
const apart = (a: { x: number; z: number }, b: { x: number; z: number }) => Math.hypot(a.x - b.x, a.z - b.z);

describe.each(Object.entries(SPACES))('playing in the %s', (_, { pen }) => {
  it('both want the same tuft of grass: they pull, one wins and makes off with it, and the other goes after it', () => {
    for (let seed = 1; seed <= 4; seed++) {
      const { herd, step } = begin(pen, seed * 7, seed * 5);
      herd.tug(0.4, 0);
      let [pulling, closest] = [0, Infinity];
      const doing = [new Set<string>(), new Set<string>()];
      for (let i = 0; i < 60 * 24; i++) {
        const [a, b] = step();
        const [here, there] = herd.members.map(({ seen }) => seen.place);
        closest = Math.min(closest, gapBetween(here, there).wide);
        [a, b].forEach(({ name }, k) => doing[k].add(name));
        if (a.show !== 'tug' || b.show !== 'tug' || a.shown < TUG.pull || a.shown > TUG.snap) continue;
        pulling++;
        // Face to face, in time with each other, each with one end in its mouth.
        expect(Math.cos(here.heading - there.heading)).toBeLessThan(-0.95);
        expect(Math.abs(a.shown - b.shown)).toBeLessThan(0.1);
        expect([a.blade, b.blade]).toEqual([1, 1]);
      }
      expect(pulling, `seed ${seed}`).toBeGreaterThan(60 * 2.8);
      expect(closest).toBeGreaterThan(0.9);
      const winner = doing.findIndex((names) => names.has('carry'));
      expect(winner).toBeGreaterThanOrEqual(0);
      expect(doing[1 - winner]).not.toContain('carry');
      expect(doing[1 - winner]).toContain('envy');
    }
  });

  it('comes for a stalk of grass wherever that is, stands up for it when it has to, and eats it', () => {
    const { herd, step } = begin(pen, 17);
    const random = seeded(5);
    for (const y of [0.7, 2.2, 0.2, 1.5, HIGHEST]) {
      const toy: Stalk = { kind: 'stalk', at: { ...pen.freeSpot({ x: (random() - 0.5) * 14, z: (random() - 0.5) * 14 }), y }, left: 1 };
      herd.tempt(toy, 0);
      let [rear, waited] = [0, 0];
      for (; waited < 30 && toy.left > 0; waited += FRAME) {
        const [{ pose }] = step();
        if (herd.members[0].holding) ({ rear } = pose);
      }
      expect(toy.left, `at ${y}`).toBe(0);
      expect(Math.abs(rear - reachFor(y).rear), `at ${y}`).toBeLessThan(0.15);
    }
    // The other one was not asked.
    expect(herd.members[1].seen.doing).not.toBe('follow');
  });

  it('begins to pull when both have got hold of the same stalk', () => {
    const { herd, step } = begin(pen, 34);
    const toy: Stalk = { kind: 'stalk', at: { ...pen.home, y: 0.7 }, left: 1 };
    herd.tempt(toy);
    let tug = false;
    for (let i = 0; i < 60 * 25 && !tug; i++) tug = step().every(({ show }) => show === 'tug');
    expect(tug).toBe(true);
    expect(toy.left).toBe(0);
  });

  it('chases a ball and nudges it on, each in its turn', () => {
    const { herd, step } = begin(pen, 51);
    const ball: Rolling = { x: 1, y: 3, z: 1, vx: 0, vy: 0, vz: 0, radius: 0.42 };
    herd.tempt({ kind: 'ball', at: ball });
    const nudges = [0, 0];
    for (let i = 0; i < 60 * 60; i++) {
      herd.update(FRAME, 0.4);
      herd.members.forEach((one, k) => {
        const { vx } = ball;
        one.update(FRAME, false, 0.4);
        if (ball.vx !== vx) nudges[k]++;
      });
      roll(ball, FRAME, pen, herd.members.map(({ seen }) => seen.place));
      expect(Math.hypot(ball.x, ball.z)).toBeLessThan(pen.roam + 0.3);
      expect(ball.y).toBeGreaterThanOrEqual(ball.radius - 1e-6);
    }
    expect(Math.min(...nudges)).toBeGreaterThan(0);
    expect(nudges[0] + nudges[1]).toBeGreaterThan(6);
    // Once it is put away they do something else.
    herd.tempt(null);
    for (let i = 0; i < 60; i++) step();
    expect(herd.members.map(({ seen }) => seen.doing)).not.toContain('fetch');
  });

  it('goes round the track as a train, one close behind the other', () => {
    for (const first of [0, 1]) {
      const { herd, step } = begin(pen, 9 + first);
      herd.ride(first);
      let [chugging, leaps, flying] = [0, 0, false];
      for (let i = 0; i < 60 * 40; i++) {
        const states = step();
        if (!states.every(({ show }) => show === 'train')) continue;
        chugging++;
        expect(states.map(({ engine }) => engine)).toEqual([first === 0, first === 1]);
        const [a, b] = herd.members.map(({ seen }) => seen.place);
        expect(apart(a, b)).toBeGreaterThan(1.9);
        expect(apart(a, b)).toBeLessThan(TRAIN.gap + 2);
        const { hop } = states[0].pose;
        if (hop > 0.3 && !flying) leaps++;
        flying = hop > (flying ? 0.1 : 0.3);
      }
      expect(chugging).toBeGreaterThan(60 * 6);
      expect(leaps).toBeGreaterThan(pen.logs.length ? 1 : -1);
      for (const { seen } of herd.members) expect(seen.doing).not.toBe('train');
    }
  });
});

describe('oranges on its head', () => {
  const { pen } = SPACES.garden;

  it('are borne without moving, for as long as it takes', () => {
    const { herd: { members: [one] }, step } = begin(pen, 3);
    let last = one.seen.place;
    for (let count = 0; count < 7; count++) {
      expect(one.balance(count)).toBe(true);
      for (let i = 0; i < 60 * 3; i++) step();
      expect(one.seen.doing).toBe('balance');
      if (count) expect(apart(one.seen.place, last)).toBeLessThan(0.05);
      last = one.seen.place;
    }
  });

  it('have to wait until it has eaten', () => {
    const { herd: { members: [one] }, step } = begin(pen, 3);
    one.offer('carrot');
    for (let i = 0; i < 60; i++) step();
    expect(one.balance(0)).toBe(false);
    expect(one.seen.doing).toBe('eat');
  });
});

describe('games of their own accord', () => {
  it('are rare, and never while there is something to play with', () => {
    const { pen } = SPACES.garden;
    const count = (seconds: number, toy: Stalk | null) => {
      const { herd, step } = begin(pen, 21);
      let [games, playing] = [0, false];
      for (let t = 0; t < seconds; t += FRAME) {
        if (toy) herd.tempt(toy);
        const now = step().some(({ show }) => show === 'tug' || show === 'train');
        if (now && !playing) games++;
        playing = now;
      }
      return games;
    };
    const games = count(60 * 6, null);
    expect(games).toBeGreaterThan(0);
    expect(games).toBeLessThan(5);
    // It is out of reach.
    expect(count(60 * 2.5, { kind: 'stalk', at: { x: 0, y: 5, z: 0 }, left: 1 })).toBe(0);
  });
});

describe('poses of the games', () => {
  it('never jump from one to another', () => {
    const { pen } = SPACES.garden;
    for (const game of ['tug', 'train', 'stalk', 'balance'] as const) {
      const { herd, step } = begin(pen, 12);
      const toy: Stalk = { kind: 'stalk', at: { x: 3, y: 0.7, z: 2 }, left: 1 };
      let before = step()[0].pose;
      let biggest = { by: 0, at: '' };
      for (let i = 0; i < 60 * 25; i++) {
        if (i === 60 && game === 'tug') herd.tug(0.4);
        if (i === 60 && game === 'train') herd.ride(0);
        if (i >= 60 && game === 'stalk') {
          toy.at.y = 1.3 + 1.1 * Math.sin(i / 90);
          herd.tempt(toy, 0);
        }
        if (game === 'balance' && i % 90 === 60) herd.members[0].balance(Math.floor(i / 90));
        const { pose } = step()[0];
        for (const key of ['rear', 'stand', 'headPitch', 'headYaw', 'squash', 'long'] as const) {
          const by = Math.abs(pose[key] - before[key]);
          if (by > biggest.by) biggest = { by, at: `${game}: ${key} at ${(i / 60).toFixed(2)}` };
        }
        before = pose;
      }
      // A game may cut something else short. The springs of its body smooth out as much as that.
      expect(biggest.by, biggest.at).toBeLessThan(0.25);
    }
  });
});
