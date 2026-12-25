import { FIGHT, type Show } from '../behavior/fight';
import { BEAT, DUN, HUH, UIA } from '../behavior/memes';

export interface Note {
  /** Seconds from the start of the dance. */
  at: number;
  /** `sing` is the voice of a guinea pig. */
  sound: 'sing' | 'kick' | 'hat' | 'boom' | 'horn' | 'bell' | 'bonk' | 'punch' | 'slap' | 'boing';
  /** In semitones from the middle of its voice, or of the horn's. */
  pitch: number;
  volume: number;
}

/** A line of notes `beat` seconds apart. `.` is a rest; pitches are in semitones. */
const line = (sound: Note['sound'], from: number, beat: number, pitches: string, volume = 1): Note[] =>
  pitches.trim().split(/\s+/).flatMap((pitch, i) => (pitch === '.' ? [] : [{ at: from + i * beat, sound, pitch: Number(pitch), volume }]));

/** A kick on every other beat and a hat in between. */
const drums = (from: number, beat: number, beats: number): Note[] =>
  Array.from({ length: beats }, (_, i) => ({ at: from + i * beat, sound: i % 2 ? 'hat' : 'kick', pitch: 0, volume: i % 2 ? 0.5 : 0.8 }) as const);

const u = BEAT.uia;
const c = BEAT.chipi;
const h = BEAT.happy;

const BLOWS = ['slap', 'punch', 'bonk', 'slap', 'boing', 'punch', 'slap', 'bonk'] as const;

/** What is heard during each dance, and during a fight. The moves are timed in `memes.ts` and `fight.ts`, and these follow them. */
export const TUNES: Record<Show, Note[]> = {
  fight: [
    ...line('bell', 0.15, 0.2, '0 0'),
    { at: FIGHT.butts[0], sound: 'bonk', pitch: 0, volume: 1 },
    { at: FIGHT.butts[1], sound: 'bonk', pitch: 5, volume: 1 },
    ...FIGHT.blows.map((at, i): Note => ({ at, sound: BLOWS[i], pitch: (i * 5) % 7, volume: 1 })),
    ...line('sing', FIGHT.cloud, 0.17, '3 8 . 5 11 . 2 9 7 . 12 4 . 10 6', 0.6),
    { at: FIGHT.over, sound: 'boing', pitch: -5, volume: 1 },
    // They have forgotten what it was about.
    ...line('sing', FIGHT.over + 0.5, 0.4, '-4 -7 -10', 0.6),
  ],
  // "U i i a", once per turn, and higher and higher once it lets go.
  uia: [
    ...line('sing', 0, u, '-5 4 4 0  -5 4 4 0  -5 5 5 2  -5 5 5 2'),
    ...line('sing', UIA.single, u, '-3 6 6 2  -3 6 6 2  -1 8 8 4  -1 8 8 4  1 10 10 6  3 12 12 8'),
    ...drums(0, u, (UIA.single + UIA.fast) / u),
    // And then the room keeps on turning.
    ...line('sing', UIA.single + UIA.fast + 0.1, 0.36, '-2 -6 -10', 0.6),
  ],
  chipi: [
    ...line('sing', 0, c, '0 0 4 .  7 7 4 .  5 5 9 .  7 4 2 .  0 0 4 .  7 7 11 .  12 9 7 5  4 2 0 .'),
    ...drums(0, c, 32),
  ],
  happy: [
    ...line('sing', 0, h, '0 4 7 4  2 5 9 5  4 7 12 7  9 7 5 2  0 7 12 .'),
    ...drums(0, h, 20),
  ],
  huh: [...line('sing', HUH[0], 0.13, '-4 3', 0.9), ...line('sing', HUH[1], 0.13, '-7 -1', 0.9), { at: HUH[1], sound: 'boom', pitch: 0, volume: 0.8 }],
  drama: DUN.flatMap((at, i) => [
    ...[0, 3, 6].map((pitch): Note => ({ at, sound: 'horn', pitch: pitch - i, volume: i === 2 ? 1 : 0.8 })),
    { at, sound: 'boom', pitch: 0, volume: 0.6 + 0.2 * i },
  ]),
};
