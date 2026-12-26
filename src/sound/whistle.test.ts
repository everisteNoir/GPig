import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import { SONGS } from '../behavior/songs';
import { sung } from './whistle';

/** The samples of a plain 16-bit mono recording. */
function samples(path: string) {
  const file = readFileSync(path);
  let at = 12;
  while (file.toString('latin1', at, at + 4) !== 'data') at += 8 + file.readUInt32LE(at + 4);
  return { rate: file.readUInt32LE(24), data: Float32Array.from({ length: file.readUInt32LE(at + 4) / 2 }, (_, i) => file.readInt16LE(at + 8 + i * 2) / 32768) };
}

it('holds a real wheek on the note it is meant to sing', () => {
  const { rate, data } = samples('src/assets/sounds/wheek.wav');
  const notes = Object.values(SONGS).flatMap(({ melody }) => melody);
  for (const pitch of new Set(notes.map((note) => note.pitch))) {
    const longest = Math.max(...notes.filter((note) => note.pitch === pitch).map((note) => note.length));
    const { from, length, rates, gains } = sung(pitch, longest);
    expect(length, `${pitch}`).toBeGreaterThan(Math.min(longest, 0.5) - 0.02);
    // What comes out of the loudspeaker.
    let place = from * rate;
    const heard = Array.from({ length: Math.floor(length * rate) }, (_, i) => {
      const point = Math.min(rates.length - 1.001, (i / rate) * 200);
      const [k, part] = [Math.floor(point), point % 1];
      const i0 = Math.floor(place);
      const value = (data[i0] + (data[i0 + 1] - data[i0]) * (place - i0)) * (gains[k] + (gains[k + 1] - gains[k]) * part);
      place += rates[k] + (rates[k + 1] - rates[k]) * part;
      return value;
    });
    const wanted = 1046.5 * 2 ** (pitch / 12);
    // The shift at which it is most like itself, past the run-up: eight swings, to measure it finely.
    const shift = (cents: number) => (8 * rate) / (wanted * 2 ** (cents / 1200));
    const alike = (lag: number, start: number) => {
      let sum = 0;
      for (let i = start; i < start + 800; i++) sum += heard[i] * (heard[i + Math.floor(lag)] * (1 - (lag % 1)) + heard[i + Math.floor(lag) + 1] * (lag % 1));
      return sum;
    };
    for (let start = Math.floor(0.09 * rate); start < heard.length - 0.04 * rate - 800 - shift(-90); start += 800) {
      let best = 0;
      for (let cents = -90; cents <= 90; cents += 5) if (alike(shift(cents), start) > alike(shift(best), start)) best = cents;
      expect(Math.abs(best), `note ${pitch} after ${(start / rate).toFixed(2)} s`).toBeLessThan(40);
    }
  }
});
