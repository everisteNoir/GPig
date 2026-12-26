import { describe, expect, it } from 'vitest';
import { BOUND_LENGTH, STRIDE } from '../character/rig';
import { createBehavior } from './behavior';
import { SPACES } from '../spaces';
import { LOG_HEIGHT } from './pen';

const { pen } = SPACES.garden;

const FRAME = 1 / 60;

/** A repeatable stand-in for Math.random. */
function seeded(seed = 1) {
  return () => (seed = (seed * 16807) % 2147483647) / 2147483647;
}

function run(behavior: ReturnType<typeof createBehavior>, seconds: number, touched = false) {
  return Array.from({ length: Math.round(seconds / FRAME) }, () => behavior.update(FRAME, touched));
}

/** The names of the behaviours in the order they happened. */
const sequence = (frames: ReturnType<typeof run>) =>
  frames.map((frame) => frame.name).filter((name, i, all) => name && name !== all[i - 1]);

describe('behaviour when left alone', () => {
  it('breathes all the time', () => {
    const breaths = run(createBehavior(pen, seeded()), 3).map((frame) => frame.pose.breath);
    expect(Math.max(...breaths) - Math.min(...breaths)).toBeGreaterThan(0.3);
  });

  it('keeps doing different things without repeating itself', () => {
    const names = sequence(run(createBehavior(pen, seeded()), 300));
    expect(new Set(names).size).toBeGreaterThanOrEqual(7);
    names.forEach((name, i) => expect(name).not.toBe(names[i - 1]));
  });

  it('dozes off only after being left alone for a while', () => {
    for (let seed = 1; seed < 20; seed++) {
      expect(sequence(run(createBehavior(pen, seeded(seed)), 25))).not.toContain('sleep');
    }
  });

  it('starts nothing while being petted, and drops what it was doing', () => {
    const behavior = createBehavior(pen, seeded());
    behavior.play('groom');
    run(behavior, 1);
    const petted = run(behavior, 20, true);
    expect(sequence(petted.slice(30))).toEqual([]);
    expect(Math.abs(petted.at(-1)!.pose.headYaw)).toBeLessThan(0.15);
  });

  it('lies down and yawns before it goes to sleep, with its eyes shut and its head back', () => {
    const behavior = createBehavior(pen, seeded());
    behavior.play('sleep');
    const frames = run(behavior, 6);
    const widest = frames.reduce((a, b) => (b.pose.gape > a.pose.gape ? b : a));
    expect(widest.pose.gape).toBeGreaterThan(0.95);
    expect(widest.pose.headPitch).toBeLessThan(-0.5);
    expect(widest.pose.stand).toBeLessThan(-0.4);
    expect(widest.blink).toBeGreaterThan(0.95);
    // It takes its time to open its mouth, and is quick to shut it.
    const open = frames.map(({ pose }) => pose.gape > 0.1);
    const [from, to] = [open.indexOf(true), open.lastIndexOf(true)];
    const most = frames.indexOf(widest);
    expect(most - from).toBeGreaterThan(2 * (to - most));
    expect(frames.at(-1)).toMatchObject({ name: 'sleep', blink: 1 });
    expect(frames.at(-1)!.pose.gape).toBe(0);
  });

  it('shuts its mouth at once when it is touched in the middle of a yawn', () => {
    const behavior = createBehavior(pen, seeded());
    behavior.play('sleep');
    expect(run(behavior, 1.7).at(-1)!.pose.gape).toBeGreaterThan(0.9);
    const frames = run(behavior, 1, true);
    expect(frames[Math.round(0.4 / FRAME)].pose.gape).toBe(0);
    expect(sequence(frames)).not.toContain('wake');
  });

  it('opens its eyes gradually when touched in its sleep', () => {
    const behavior = createBehavior(pen, seeded());
    behavior.play('sleep');
    expect(run(behavior, 4).at(-1)!.blink).toBeCloseTo(1);
    const frames = run(behavior, 2, true);
    expect(frames[0].name).toBe('wake');
    expect(frames[0].blink).toBeGreaterThan(0.9);
    expect(frames.at(-1)!.blink).toBeLessThan(0.05);
  });

  it('never jumps from one pose to another', () => {
    const random = seeded(7);
    const behavior = createBehavior(pen, seeded(3));
    let { pose: previous, place } = behavior.update(FRAME, false);
    let touched = false;
    // One assertion at the end: thousands of them would be slow.
    let biggest = 0;
    for (let i = 0; i < 60 * 300; i++) {
      if (random() < 0.003) touched = !touched;
      if (random() < 0.001) behavior.offer(random() < 0.5 ? 'carrot' : 'strawberry');
      const frame = behavior.update(FRAME, touched);
      const { pose } = frame;
      biggest = Math.max(biggest, Math.hypot(frame.place.x - place.x, frame.place.z - place.z), Math.abs(frame.place.heading - place.heading));
      place = frame.place;
      for (const key of ['headYaw', 'headPitch', 'headRoll', 'hop', 'rear', 'stretch'] as const) {
        biggest = Math.max(biggest, Math.abs(pose[key] - previous[key]));
      }
      previous = pose;
    }
    // The quickest thing it does is shake its head.
    expect(biggest).toBeLessThan(0.15);
  });
});

describe.each(Object.entries(SPACES))('living in the %s', (_, { pen }) => {
  it('goes all over without leaving it or walking through things', () => {
    let nearest = Infinity;
    let lowest = Infinity;
    let furthest = 0;
    let sideways = 0;
    let offside = -Infinity;
    let upstairs = false;
    const names = new Set<string>();
    for (let seed = 1; seed <= 3; seed++) {
      const behavior = createBehavior(pen, seeded(seed * 77));
      for (let i = 0; i < 300 / FRAME; i++) {
        const { name, pose } = behavior.update(FRAME, false);
        const { place } = behavior.seen;
        names.add(name);
        if (pen.levelOf(place) > 0) {
          upstairs = true;
          offside = Math.max(offside, Math.min(...pen.decks.map((deck) => Math.hypot(place.x - deck.x, place.z - deck.z) - deck.radius), ...pen.ramps.map(({ low, way }) => Math.abs((place.x - low.x) * way.z - (place.z - low.z) * way.x) - 0.7)));
          continue;
        }
        furthest = Math.max(furthest, Math.hypot(place.x, place.z));
        for (const solid of pen.solids) {
          // It goes over the logs and through the tunnel.
          if (pen.obstacles.some(({ x, z }) => x === solid.x && z === solid.z)) continue;
          const away = Math.hypot(place.x - solid.x, place.z - solid.z);
          if (pen.house?.x !== solid.x || pen.house.z !== solid.z) nearest = Math.min(nearest, away - solid.radius);
          // The way into the house is straight through the door.
          else if (away < solid.radius + 0.3) sideways = Math.max(sideways, Math.abs(place.x * Math.cos(pen.house.turn) - place.z * Math.sin(pen.house.turn)));
        }
        for (const log of pen.logs) {
          const [dx, dz] = [place.x - log.x, place.z - log.z];
          const across = Math.abs(dx * Math.cos(log.turn) - dz * Math.sin(log.turn));
          const beside = Math.abs(dx * Math.sin(log.turn) + dz * Math.cos(log.turn));
          if (across < 0.5 && beside < log.half) lowest = Math.min(lowest, pose.hop);
        }
      }
    }
    expect(furthest).toBeLessThan(pen.roam + 0.6);
    expect(furthest).toBeGreaterThan(pen.roam - 2.5);
    expect(nearest).toBeGreaterThan(0.3);
    expect(sideways).toBeLessThan(pen.house ? pen.house.half - 0.8 : 1);
    // Whenever it is over a log it is well up in the air.
    expect(lowest).toBeGreaterThan(LOG_HEIGHT);
    expect(lowest).toBeLessThan(2);
    // It goes up on the platforms too, and keeps away from the edge.
    expect(upstairs).toBe(true);
    expect(offside).toBeLessThan(-0.3);
    // It only does what the space has the things for.
    expect(names.has('graze')).toBe(pen.grass);
    for (const name of ['hide', 'hay', 'drink', 'warm'] as const) if (!pen.stands[name]) expect(names).not.toContain(name);
  });

  it('runs laps round the track, jumping what is in the way', () => {
    const behavior = createBehavior(pen, seeded());
    behavior.play('run');
    const frames = run(behavior, 14);
    const jumps = frames.filter(({ pose }, i) => pose.hop > 0.6 && !(frames[i - 1].pose.hop > 0.6));
    expect(jumps.length).toBeGreaterThanOrEqual(3);
    // Once it has settled on the track.
    const laps = frames.filter(({ name }, i) => name === 'run' && i > 330).map(({ place }) => Math.hypot(place.x, place.z));
    expect(Math.max(...laps)).toBeLessThan(pen.track + 1);
    expect(Math.min(...laps)).toBeGreaterThan(pen.track - 1);
    expect(Math.max(...frames.map(({ pose }) => Math.hypot(pose.boundSin, pose.boundCos)))).toBeGreaterThan(0.95);
    expect(Math.max(...frames.map(({ pose }) => Math.abs(pose.bend)))).toBeGreaterThan(0.06);
  });

  it('uses the things there where they are', () => {
    for (const [name, stand] of Object.entries(pen.stands)) {
      if (!stand) continue;
      const behavior = createBehavior(pen, seeded());
      behavior.play(name as keyof typeof pen.stands);
      const last = run(behavior, 30).filter((frame) => frame.name === name).at(-1)!;
      expect(Math.hypot(last.place.x - stand.x, last.place.z - stand.z)).toBeLessThan(0.3);
      expect(Math.cos(last.place.heading - stand.heading)).toBeGreaterThan(0.99);
    }
  });
});

describe('moving about', () => {
  it('starts afresh in another space, whatever it was doing', () => {
    for (const name of ['run', 'sleep', 'popcorn'] as const) {
      const behavior = createBehavior(pen, seeded());
      behavior.play(name);
      run(behavior, 5);
      behavior.snap(0);
      behavior.move(SPACES.beach.pen);
      const [first] = run(behavior, 1);
      expect(first).toMatchObject({ name: '', meal: null, place: SPACES.beach.pen.home });
      expect(first.pose.hop).toBe(0);
      expect(behavior.eating).toBe(false);
    }
  });

  it('pricks up its ears at the snap of lettuce, comes running and eats it', () => {
    for (let seed = 1; seed <= 8; seed++) {
      const behavior = createBehavior(pen, seeded(seed));
      behavior.play('run');
      run(behavior, seed);
      behavior.snap(1);
      behavior.offer('carrot');
      const frames = run(behavior, 14);
      expect(sequence(frames).slice(0, 3)).toEqual(['perk', 'come', 'eat']);
      const { meal } = frames[0];
      expect(meal).toMatchObject({ kind: 'lettuce', reach: 0, left: 1 });
      const eating = frames.filter((frame) => frame.name === 'eat');
      const { x, z, heading } = eating[0].place;
      // Its mouth is right at the leaf, and it is looking at whoever holds it.
      expect(Math.hypot(x + Math.sin(heading) * 1.5 - meal!.at!.x, z + Math.cos(heading) * 1.5 - meal!.at!.z)).toBeLessThan(0.25);
      expect(Math.cos(heading - 1)).toBeGreaterThan(0.98);
      expect(eating.at(-1)!.meal!.left).toBeCloseTo(0);
      expect(behavior.eating).toBe(false);
    }
  });

  it('wakes up before it runs for its lettuce', () => {
    const behavior = createBehavior(pen, seeded());
    behavior.play('sleep');
    run(behavior, 3);
    behavior.snap(0);
    expect(sequence(run(behavior, 6)).slice(0, 3)).toEqual(['wake', 'perk', 'come']);
  });

  it('puts its paws down without sliding', () => {
    /** Pairs of frames in a row once it is well under way, and how far the body went between them. */
    const underWay = (gait: 'walk' | 'run') => {
      const behavior = createBehavior(pen, seeded());
      if (gait === 'run') behavior.play('run');
      const frames = run(behavior, gait === 'run' ? 8 : 90).slice(180);
      return frames.slice(1).map((frame, i) => {
        const before = frames[i];
        return { frame, before, body: Math.hypot(frame.place.x - before.place.x, frame.place.z - before.place.z) };
      });
    };
    const walking = underWay('walk').flatMap(({ frame, before, body }) => {
      const paw = (before.pose.gaitSin - frame.pose.gaitSin) * STRIDE;
      // Halfway through the time a paw is on the floor, on a straight stretch at full pace.
      const steady = Math.hypot(frame.pose.gaitSin, frame.pose.gaitCos) > 0.745 && Math.hypot(frame.pose.boundSin, frame.pose.boundCos) < 0.001 && Math.abs(frame.pose.bend) < 0.01;
      return steady && Math.abs(frame.pose.gaitSin) < 0.2 * Math.abs(frame.pose.gaitCos) && frame.pose.gaitCos < 0 ? [Math.abs(body - paw) / body] : [];
    });
    const phase = ({ boundSin, boundCos }: { boundSin: number; boundCos: number }) => Math.atan2(boundSin, boundCos) / (Math.PI * 2);
    const running = underWay('run').flatMap(({ frame, before, body }) => {
      const part = ((phase(frame.pose) - phase(before.pose) + 2.5) % 1) - 0.5;
      const pace = Math.hypot(frame.pose.boundSin, frame.pose.boundCos);
      if (frame.pose.hop > 0 || before.pose.hop > 0 || pace < 0.5) return [];
      return [Math.abs(body - part * BOUND_LENGTH * pace) / body];
    });
    expect(walking.length).toBeGreaterThan(0);
    expect(Math.max(...walking)).toBeLessThan(0.1);
    // It adjusts its stride before a jump, as a horse does, but only a little.
    expect(running.reduce((sum, slide) => sum + slide, 0) / running.length).toBeLessThan(0.15);
    expect(Math.max(...running)).toBeLessThan(0.45);
  });

  it('stops where it is when petted', () => {
    const behavior = createBehavior(pen, seeded());
    behavior.play('wander');
    run(behavior, 0.6);
    const settled = run(behavior, 2, true).at(-1)!.place;
    expect(run(behavior, 3, true).at(-1)!.place).toEqual(settled);
  });

  it('turns towards the food it is offered', () => {
    const behavior = createBehavior(pen, seeded());
    behavior.offer('carrot');
    let heading = 0;
    for (let i = 0; i < 120; i++) heading = behavior.update(FRAME, false, 2.5).place.heading;
    expect(heading).toBeCloseTo(2.5 - 0.65, 1);
  });
});

describe('feeding', () => {
  it('brings the food to the mouth and eats it up bite by bite', () => {
    for (const food of ['carrot', 'strawberry'] as const) {
      const behavior = createBehavior(pen, seeded());
      behavior.offer(food);
      const frames = run(behavior, 9);
      const meals = frames.flatMap((frame) => (frame.meal ? [frame.meal] : []));
      expect(meals[0].reach).toBeLessThan(0.1);
      expect(meals[0].left).toBe(1);
      expect(meals.at(-1)!.reach).toBe(1);
      expect(meals.at(-1)!.left).toBeCloseTo(0);
      meals.forEach((meal, i) => expect(meal.left).toBeLessThanOrEqual(meals[i - 1]?.left ?? 1));
      expect(Math.max(...frames.map((frame) => Math.abs(frame.pose.chew)))).toBeGreaterThan(0.8);
      expect(behavior.eating).toBe(false);
    }
  });

  it('finishes one meal before taking another', () => {
    const behavior = createBehavior(pen, seeded());
    behavior.offer('carrot');
    run(behavior, 2);
    behavior.offer('strawberry');
    expect(behavior.update(FRAME, false).meal?.kind).toBe('carrot');
  });

  it('eats a tuft of grass that comes up, bite by bite down to the ground', () => {
    for (const seed of [1, 2, 3, 4]) {
      const behavior = createBehavior(pen, seeded(seed));
      behavior.play('tuft');
      const frames = run(behavior, 25).filter(({ name }) => name === 'tuft');
      const tufts = frames.map(({ meal }) => meal!.tuft!);
      // It stays where it is, and only ever gets shorter.
      expect(new Set(tufts.map(({ x, z }) => `${x},${z}`)).size).toBe(1);
      expect(tufts[0].left).toBe(1);
      expect(tufts.every(({ left }, i) => i === 0 || left <= tufts[i - 1].left)).toBe(true);
      expect(tufts.at(-1)!.left).toBe(0);
      // Nothing is gone before it has got there and opened its mouth.
      const first = frames[tufts.findIndex(({ left }) => left < 1)].place;
      expect(Math.hypot(tufts[0].x - first.x, tufts[0].z - first.z)).toBeLessThan(1.75);
      expect(frames.filter(({ pose }, i) => i > 0 && pose.gape > 0.2 && frames[i - 1].pose.gape <= 0.2).length).toBe(6);
    }
  });

  it('wakes up before eating', () => {
    const behavior = createBehavior(pen, seeded());
    behavior.play('sleep');
    run(behavior, 3);
    behavior.offer('carrot');
    expect(sequence(run(behavior, 6))).toEqual(['wake', 'eat']);
  });
});
