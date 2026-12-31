import { describe, expect, it } from 'vitest';
import { createBehavior, type Behavior } from '../behavior/behavior';
import { SPACES } from '../spaces';
import { REST_POSE } from '../character/rig';
import { createCues, type Sound } from './cues';

const FRAME = 1 / 60;

/** How often each sound is heard while it does one thing. */
function listen(seconds: number, begin: (behavior: ReturnType<typeof createBehavior>) => void) {
  const behavior = createBehavior(SPACES.garden.pen, () => 0.5);
  const hear = createCues();
  const heard: Record<Sound, number> = { snap: 0, wheek: 0, squeak: 0, crunch: 0, munch: 0, sprout: 0, rip: 0, sniff: 0, step: 0, shutter: 0, bounce: 0, plop: 0 };
  begin(behavior);
  for (let t = 0; t < seconds; t += FRAME) {
    const { name, pose, meal } = behavior.update(FRAME, false);
    for (const { sound } of hear(FRAME, { behavior: name, pose, meal }).cues) heard[sound]++;
  }
  return heard;
}
const during = (name: Behavior, seconds: number) => listen(seconds, (behavior) => behavior.play(name));

describe('sounds', () => {
  it('whistles once for food, then crunches it', () => {
    const heard = listen(6.5, (behavior) => behavior.offer('carrot'));
    expect(heard.wheek).toBe(1);
    expect(heard.crunch).toBeGreaterThan(8);
  });

  it('whistles back once when it hears lettuce being snapped', () => {
    const behavior = createBehavior(SPACES.garden.pen, () => 0.5);
    const hear = createCues();
    const heard: { sound: Sound; at: number }[] = [];
    behavior.snap(0);
    for (let t = 0; t < 12; t += FRAME) {
      const { name, pose, meal } = behavior.update(FRAME, false);
      for (const { sound } of hear(FRAME, { behavior: name, pose, meal }).cues) heard.push({ sound, at: t });
    }
    expect(heard[0]).toMatchObject({ sound: 'snap', at: 0 });
    const wheeks = heard.filter(({ sound }) => sound === 'wheek');
    expect(wheeks).toHaveLength(1);
    expect(wheeks[0].at).toBeGreaterThan(0.2);
    expect(wheeks[0].at).toBeLessThan(0.6);
    const bites = heard.filter(({ sound }) => sound === 'crunch');
    expect(bites.length).toBeGreaterThan(8);
    expect(bites[0].at).toBeGreaterThan(0.95); // not before it sets off
  });

  it('patters when it walks and runs, and squeaks when it jumps', () => {
    expect(during('wander', 3).step).toBeGreaterThan(3);
    expect(during('run', 3).step).toBeGreaterThan(8);
    expect(during('popcorn', 1.2).squeak).toBeGreaterThanOrEqual(2);
    expect(during('sniff', 2).sniff).toBeGreaterThan(5);
  });

  it('tears off every mouthful of the grass that has come up, and chews it', () => {
    const heard = during('tuft', 14);
    expect(heard.sprout).toBe(1);
    expect(heard.rip).toBe(6);
    expect(heard.munch).toBeGreaterThan(12);
  });

  it('is silent while it sleeps', () => {
    expect(Object.values(during('sleep', 10)).every((times) => times === 0)).toBe(true);
  });

  it('purrs more the longer it is stroked, and stops after', () => {
    const hear = createCues();
    const stroke = (seconds: number, region?: 'back') => {
      let purr = 0;
      for (let t = 0; t < seconds; t += FRAME) ({ purr } = hear(FRAME, { behavior: '', pose: REST_POSE, meal: null, region }));
      return purr;
    };
    expect(stroke(0.1, 'back')).toBeLessThan(0.3);
    expect(stroke(3, 'back')).toBeGreaterThan(0.9);
    expect(stroke(4)).toBeLessThan(0.01);
  });
});
