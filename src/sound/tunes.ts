import { FIGHT, type Show } from '../behavior/fight';
import { BEAT, FLIP, HUH, UIA } from '../behavior/memes';
import { TRAIN, TUG } from '../behavior/play';
import { SONGS, type Song } from '../behavior/songs';

export interface Note {
  /** Seconds from the start of the dance. */
  at: number;
  /** `sing` is a squeak of a guinea pig, and `wheek` its whistle, held on the note for `length` seconds. */
  sound: 'sing' | 'wheek' | 'kick' | 'hat' | 'boom' | 'violin' | 'keys' | 'bell' | 'bonk' | 'punch' | 'slap' | 'boing' | 'chuff';
  /** In semitones from the middle of its voice, or of the instrument's. */
  pitch: number;
  volume: number;
  length?: number;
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
const b = BEAT.bop;
const l = BEAT.chill;
const chord = (at: number, pitches: number[]): Note[] => pitches.map((pitch, i) => ({ at: at + i * 0.02, sound: 'keys', pitch, volume: 0.7 }));

/** Sung by guinea pigs, with a soft piano that goes oom-pah. */
const song = (name: Song): Note[] => {
  const { beat, melody, chords } = SONGS[name];
  return [
    ...melody.map(({ at, length, pitch }): Note => ({ at, sound: 'wheek', pitch, volume: 1, length: length * 0.9 })),
    ...chords.flatMap(({ at, length, pitch }) =>
      Array.from({ length: Math.round(length / beat) }, (_, i) => (i ? [4, 7] : [0]).map((up): Note => ({ at: at + i * beat, sound: 'keys', pitch: pitch + up, volume: i ? 0.3 : 0.8 }))).flat(),
    ),
  ];
};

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
  // Somebody has noticed something. Then every heave creaks, a little higher each time.
  tug: [
    { at: TUG.stare, sound: 'boom', pitch: 0, volume: 0.7 },
    ...line('sing', TUG.stare + 0.35, 0.22, '-9 -9', 0.5),
    ...line('violin', TUG.pull, 0.52, '-12 -10 -9 -7 -5 -3', 0.8),
    ...line('sing', TUG.pull + 0.2, 0.52, '-4 2 -2 4 0 7', 0.5),
    { at: TUG.snap, sound: 'slap', pitch: 0, volume: 1 },
    { at: TUG.snap + 0.04, sound: 'boing', pitch: 3, volume: 1 },
    { at: TUG.rolled - 0.05, sound: 'punch', pitch: 0, volume: 0.8 },
    ...line('sing', TUG.rolled + 0.3, 0.36, '-3 -6 -10', 0.6),
  ],
  // Choo choo, over and over, and four puffs to the bar.
  train: Array.from({ length: 10 }, (_, i) => [
    ...line('wheek', i * TRAIN.toot, 0.3, '-3', 0.8).map((note) => ({ ...note, length: 0.2 })),
    { at: i * TRAIN.toot + 0.3, sound: 'wheek', pitch: 1, volume: 0.9, length: 0.5 } as const,
    ...Array.from({ length: 14 }, (_, k): Note => ({ at: (i * 14 + k) * (TRAIN.toot / 14), sound: k % 2 ? 'hat' : 'chuff', pitch: 0, volume: k % 4 ? 0.5 : 0.9 })),
  ]).flat(),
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
  sad: [
    ...line('violin', 0.2, BEAT.sad, '0 . 3 2 0 . -5 . -4 . 0 -2 -5 . -7 .'),
    // And a sob here and there.
    ...line('sing', 2.6, 1.9, '-9 -10 -12', 0.35),
  ],
  birthday: song('birthday'),
  // With sleigh bells.
  jingle: [...song('jingle'), ...song('jingle').filter(({ sound }) => sound === 'wheek').map(({ at }): Note => ({ at, sound: 'hat', pitch: 0, volume: 0.8 }))],
  twinkle: song('twinkle'),
  jacques: song('jacques'),
  joy: song('joy'),
  bop: [
    ...line('keys', 0, b, '-12 -5 -12 -9 -10 -3 -10 -7  -12 -5 -12 -9 -7 -5 -10 -10  -12 -5 -12 -9 -10 -3 -7 -12'),
    ...line('sing', 0, b, '. . 0 3 . . 2 5  . . 0 3 7 5 2 .  . . 0 3 . 9 7 .', 0.8),
    ...drums(0, b, 24),
  ],
  // A roll on the drum, up, and down again on all fours.
  flip: [
    ...Array.from({ length: 11 }, (_, i): Note => ({ at: i * 0.055, sound: 'hat', pitch: 0, volume: 0.3 + 0.07 * i })),
    { at: FLIP.up, sound: 'boing', pitch: 3, volume: 1 },
    { at: FLIP.down, sound: 'boom', pitch: 0, volume: 1 },
    { at: FLIP.down, sound: 'punch', pitch: 0, volume: 0.7 },
    ...line('sing', FLIP.down + 0.25, 0.13, '0 4 7 12'),
    { at: FLIP.down + 0.64, sound: 'bell', pitch: 0, volume: 0.9 },
  ],
  chill: [
    ...[[-12, -5, -1, 4], [-7, -3, 0, 5], [-10, -3, 0, 5], [-5, -1, 2, 7], [-12, -5, -1, 4]].flatMap((pitches, i) => chord(i * 4 * l, pitches)),
    ...line('keys', 0, l / 2, '. . . . 7 . 4 . . . . . 9 . 7 5 . . . . 4 . 5 . . . . . 2 . 4 .', 0.5),
    ...drums(0, l, 18).map((note) => ({ ...note, volume: note.volume * 0.55 })),
  ],
};
