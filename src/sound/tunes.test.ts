import { expect, it } from 'vitest';
import { FIGHT } from '../behavior/fight';
import { MEMES } from '../behavior/memes';
import { TUG } from '../behavior/play';
import { TUNES } from './tunes';

it('has a tune for every dance, which is over when the dance is', () => {
  for (const [name, { length }] of Object.entries({ ...MEMES, fight: FIGHT, tug: { length: TUG.over }, train: { length: Infinity } })) {
    const notes = TUNES[name as keyof typeof TUNES];
    expect(notes.length, name).toBeGreaterThan(3);
    for (const { at, pitch } of notes) {
      expect(at, name).toBeGreaterThanOrEqual(0);
      expect(at, name).toBeLessThan(length);
      expect(Math.abs(pitch), name).toBeLessThanOrEqual(12);
    }
  }
});

it('makes a noise at every blow of a fight', () => {
  for (const blow of [...FIGHT.butts, ...FIGHT.blows]) expect(TUNES.fight.some(({ at, sound }) => at === blow && sound !== 'sing')).toBe(true);
});
