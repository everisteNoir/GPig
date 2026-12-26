import { smoothstep } from '../character/math';
import type { Action, Frame } from './behavior';

/** Seconds of quiet before the first note. */
const LEAD = 0.5;

/**
 * Old tunes that belong to everybody. A number is a note, in semitones above the first of
 * its scale, and `.` is a rest; `*` says how many beats it lasts. `chords` go along underneath.
 * `later` is how many beats after the first one a second singer comes in.
 */
const SCORES = {
  birthday: {
    title: 'Happy Birthday', beat: 0.44, key: 5, later: 0,
    melody: '-5*.75 -5*.25 -3 -5 0 -1*2  -5*.75 -5*.25 -3 -5 2 0*2  -5*.75 -5*.25 7 4 0 -1 -3*2  5*.75 5*.25 4 0 2 0*3',
    chords: '. 0*3 7*3 7*3 0*3 0*3 5*4 0*2 7 0*3',
  },
  jingle: {
    title: 'Jingle Bells', beat: 0.27, key: 5, later: 0,
    melody: `4 4 4*2 4 4 4*2 4 7 0*1.5 2*.5 4*4  5 5 5*1.5 5*.5 5 4 4 4*.5 4*.5 4 2 2 4 2*2 7*2
      4 4 4*2 4 4 4*2 4 7 0*1.5 2*.5 4*4  5 5 5*1.5 5*.5 5 4 4 4*.5 4*.5 7 7 5 2 0*4`,
    chords: '0*4 0*4 0*4 0*4 5*4 0*4 2*4 7*4  0*4 0*4 0*4 0*4 5*4 0*4 7*4 0*4',
  },
  twinkle: {
    title: 'Twinkle Twinkle', beat: 0.36, key: 3, later: 0,
    melody: '0 0 7 7 9 9 7*2 5 5 4 4 2 2 0*2  7 7 5 5 4 4 2*2 7 7 5 5 4 4 2*2  0 0 7 7 9 9 7*2 5 5 4 4 2 2 0*2',
    chords: '0*4 5*2 0*2 5*2 0*2 7*2 0*2  0*2 5*2 0*2 7*2 0*2 5*2 0*2 7*2  0*4 5*2 0*2 5*2 0*2 7*2 0*2',
  },
  // Sung in a round, as it should be.
  jacques: {
    title: 'Frère Jacques', beat: 0.36, key: 3, later: 8,
    melody: '0 2 4 0 0 2 4 0  4 5 7*2 4 5 7*2  7*.5 9*.5 7*.5 5*.5 4 0 7*.5 9*.5 7*.5 5*.5 4 0  0 -5 0*2 0 -5 0*2',
    chords: '0*4 0*4 0*4 0*4 0*4 0*4 0*4 0*4',
  },
  joy: {
    title: 'Ode to Joy', beat: 0.36, key: 5, later: 0,
    melody: '4 4 5 7 7 5 4 2 0 0 2 4 4*1.5 2*.5 2*2  4 4 5 7 7 5 4 2 0 0 2 4 2*1.5 0*.5 0*2',
    chords: '0*4 7*4 0*4 7*4  0*4 7*4 0*4 7*2 0*2',
  },
} as const;

/** A note that begins `at` so many seconds, `length` seconds long. */
export interface Sung {
  at: number;
  length: number;
  pitch: number;
}

function read(score: string, beat: number, key: number): Sung[] {
  let at = LEAD;
  return score.trim().split(/\s+/).flatMap((token) => {
    const [pitch, beats = 1] = token.split('*');
    const note = { at, length: Number(beats) * beat, pitch: Number(pitch) + key };
    at += note.length;
    return pitch === '.' ? [] : [note];
  });
}

/** Sings with its nose in the air, the higher the note the higher, swaying to the beat. It stands up for the last one. */
function singing({ melody, beat }: { melody: Sung[]; beat: number }) {
  const last = melody.at(-1)!;
  return ({ t, side }: Action): Frame => {
    const note = melody.filter(({ at }) => t >= at).at(-1);
    const into = note ? t - note.at : 0;
    const open = note ? smoothstep(0, 0.07, into) * (1 - smoothstep(note.length * 0.8 - 0.04, note.length * 0.8 + 0.04, into)) : 0;
    const high = note ? Math.max(0, note.pitch) / 12 : 0;
    const sway = side * Math.sin(((t - LEAD) / beat) * (Math.PI / 2));
    const finale = smoothstep(last.at - 0.25, last.at + 0.15, t) * (1 - smoothstep(last.at + last.length, last.at + last.length + 0.4, t));
    return {
      rear: 1.1 * finale,
      stand: 0.45 - 0.2 * finale,
      long: 0.12 * open,
      stretch: 0.25 * open * high,
      squash: 0.25 - 0.5 * open,
      headPitch: -0.05 - (0.08 + 0.2 * high) * open,
      headRoll: 0.13 * sway,
      headYaw: 0.08 * sway,
      wiggle: 0.07 * sway * (1 - finale),
      chew: 1.7 * open,
      earLeft: 0.12 * sway - 0.25 * open * high,
      earRight: -0.12 * sway - 0.25 * open * high,
      pawLift: 0.9 * finale,
      pawLiftRight: 0.9 * finale,
      blink: 0.75 * open * smoothstep(0.35, 0.6, note?.length ?? 0),
    };
  };
}

export type Song = keyof typeof SCORES;
const each = <T>(make: (score: (typeof SCORES)[Song]) => T) => Object.fromEntries(Object.entries(SCORES).map(([name, score]) => [name, make(score)])) as Record<Song, T>;

/** What they sing, and what is played with it. */
export const SONGS = each(({ beat, key, melody, chords }) => ({ beat, melody: read(melody, beat, key), chords: read(chords, beat, key - 12) }));
/** How they do it, in the same form as the dances. */
export const RECITALS = each(({ title, beat, key, melody, later }) => {
  const notes = read(melody, beat, key);
  const last = notes.at(-1)!;
  return { title, length: last.at + last.length + 0.7, offbeat: later * beat, move: singing({ melody: notes, beat }) };
});
export const isSong = (name: string): name is Song => Object.hasOwn(SCORES, name);
