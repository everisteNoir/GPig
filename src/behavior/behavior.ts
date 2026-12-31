import { smoothstep } from '../character/math';
import { BOUND_LENGTH, BOUNDING, REST_POSE, STRIDE, type Pose } from '../character/rig';
import { FIGHT, fighting, zoomOf, type Show } from './fight';
import { FLIP, isMeme, MEME_NAMES, MEMES, type Meme } from './memes';
import { balancing, chugging, HIGHEST, NUDGE, nudging, reaching, reachFor, TRAIN, TUG, tugging, type Prize, type Toy } from './play';
import { isSong } from './songs';
import { LANDING, TAKEOFF, type Pen, type Spot, type Stand, type Step } from './pen';

export type Food = 'carrot' | 'strawberry' | 'lettuce';

/** What it is eating, offered or found: how far it has come to the mouth, and how much is left, from 0 to 1. */
export interface Meal {
  kind: Food | 'grass' | 'hay';
  reach: number;
  left: number;
  /** Where it is held out while the animal is still on its way to it. */
  at?: Spot;
  /** The tuft of grass it is eating from: where that grows, and how much of it still stands. */
  tuft?: Prize;
}

export const BEHAVIORS = [
  'wander', 'run', 'look', 'sniff', 'rear', 'stretch', 'scratch', 'shake', 'shuffle',
  'groom', 'wash', 'popcorn', 'relax', 'sleep', 'wake',
  'graze', 'tuft', 'hay', 'drink', 'hide', 'warm', 'freeze', 'strut', 'flop', 'perk', 'come', 'greet', 'envy', 'fight',
  'tug', 'carry', 'follow', 'fetch', 'balance', 'train',
  'uia', 'chipi', 'happy', 'huh', 'sad', 'bop', 'flip', 'chill',
  'birthday', 'jingle', 'twinkle', 'jacques', 'joy',
] as const;
export type Behavior = (typeof BEHAVIORS)[number];

/** What the others in the same space can see of a guinea pig. */
export interface Seen {
  place: Stand;
  /** Where it is going. */
  goal: Spot | null;
  doing: string;
  /** Whether it has got to where it does that. */
  ready: boolean;
  /** The way round it runs its laps. */
  side: number;
  moving: boolean;
  /** 1 while it is on its way up the ramps, -1 on its way down, or else 0. */
  climbing: number;
}
interface Companion {
  readonly seen: Seen;
  /** Sniffs back at one that has come to say hello. */
  answer(): void;
  /** Is asked for a fight, over and over until it joins in. `side` tells who strikes first. */
  dare(side: number): void;
}

export interface Action {
  name: Behavior | 'eat';
  /** Seconds since it began, and how long it lasts. */
  t: number;
  length: number;
  /** -1 or 1: the side it turns to. */
  side: number;
  /** 0 to 1: how big a movement, or for waking, how deep the sleep was. */
  size: number;
  food?: Food;
  /** The places it still has to go through before it can begin, and whether it runs there. */
  path: Step[];
  hurry: boolean;
  /** The way it has to be facing before it can begin. */
  face?: number;
  /** Seconds it is still willing to wait for the others, so that they start together. */
  patience: number;
}

/**
 * A jump: seconds since it left the floor, how long and how high it goes, how far it twists
 * on the way, and how far out of step it was when it took off.
 */
interface Leap {
  t: number;
  length: number;
  height: number;
  twist: number;
  slip: number;
}

/** `lunge` is how far it throws itself forward from where it stands. */
export type Frame = Partial<Pose> & { blink?: number; lunge?: number };

/**
 * A tuft of grass that comes up out of nowhere: how long it is sniffed at first, how many bites it
 * takes, how many seconds each, and how far from its middle the animal reaches it.
 */
const TUFT = { sniff: 0.7, bites: 6, bite: 1.35, reach: 1.42 };

/** Seconds between one dance of its own accord and the next, whichever it is. */
const MEME_REST = 150;
/** It goes on for as long as the user likes. */
const ENDLESS = 1e9;

// What to do when left alone. `rest` is how long before the same thing may come again.
const CHOICES: { name: Behavior; weight: number; rest: number; length: [number, number] }[] = [
  { name: 'wander', weight: 4, rest: 4.5, length: [0.3, 0.6] },
  { name: 'run', weight: 3, rest: 14, length: [7, 14] },
  { name: 'graze', weight: 2.5, rest: 8, length: [5.2, 10.4] },
  { name: 'tuft', weight: 1.6, rest: 45, length: [TUFT.sniff + TUFT.bites * TUFT.bite + 0.6, TUFT.sniff + TUFT.bites * TUFT.bite + 0.6] },
  { name: 'hay', weight: 1.6, rest: 25, length: [5.2, 10.4] },
  { name: 'drink', weight: 1, rest: 35, length: [3, 4.5] },
  { name: 'hide', weight: 1, rest: 35, length: [4, 7] },
  { name: 'warm', weight: 2, rest: 30, length: [7, 12] },
  { name: 'freeze', weight: 0.8, rest: 20, length: [1.6, 2.6] },
  { name: 'strut', weight: 0.8, rest: 25, length: [3, 4.5] },
  { name: 'flop', weight: 0.8, rest: 30, length: [5, 8] },
  { name: 'look', weight: 2.5, rest: 8, length: [3, 5] },
  { name: 'sniff', weight: 2, rest: 8, length: [1.8, 3] },
  { name: 'rear', weight: 2, rest: 14, length: [2.5, 4] },
  { name: 'stretch', weight: 1.2, rest: 20, length: [2.2, 2.8] },
  { name: 'scratch', weight: 1, rest: 22, length: [1.6, 2.4] },
  { name: 'shake', weight: 0.8, rest: 15, length: [0.9, 1.1] },
  { name: 'shuffle', weight: 0.8, rest: 15, length: [1.5, 2.2] },
  { name: 'groom', weight: 1.2, rest: 25, length: [3, 4.5] },
  { name: 'wash', weight: 1.2, rest: 25, length: [3, 4] },
  { name: 'popcorn', weight: 1.2, rest: 20, length: [0.9, 1.35] },
  { name: 'relax', weight: 0, rest: 20, length: [4, 6] },
  { name: 'sleep', weight: 1.5, rest: 60, length: [12, 22] },
  // Only when it hears its food.
  { name: 'perk', weight: 0, rest: 0, length: [0.95, 0.95] },
  { name: 'come', weight: 0, rest: 0, length: [0, 0] },
  // Only when there is somebody to say hello to.
  { name: 'greet', weight: 8, rest: 20, length: [2, 3] },
  // Only when somebody else is given something and it is not.
  { name: 'envy', weight: 0, rest: 0, length: [1.2, 1.8] },
  // Only when that or saying hello goes wrong.
  { name: 'fight', weight: 0, rest: 0, length: [FIGHT.length, FIGHT.length] },
  // Only when it is asked to: see `herd.ts` and the toys.
  { name: 'tug', weight: 0, rest: 0, length: [TUG.over, TUG.over] },
  { name: 'carry', weight: 0, rest: 0, length: [4.5, 5.5] },
  { name: 'follow', weight: 0, rest: 0, length: [ENDLESS, ENDLESS] },
  { name: 'fetch', weight: 0, rest: 0, length: [ENDLESS, ENDLESS] },
  { name: 'balance', weight: 0, rest: 0, length: [ENDLESS, ENDLESS] },
  { name: 'train', weight: 0, rest: 0, length: [13, 15] },
  ...Object.entries(MEMES).map(([name, { length }]) => ({ name: name as Meme, weight: isSong(name) ? 0 : 0.05, rest: MEME_REST, length: [length, length] as [number, number] })),
];

/** Extra weight for the next choice after something the user did. */
const AFTER: Record<'petted' | 'ate' | 'treated', Partial<Record<Behavior, number>>> = {
  petted: { relax: 6, flop: 4, popcorn: 2, strut: 2 },
  ate: { wash: 10, sniff: 2 },
  treated: { popcorn: 10, wash: 3 },
};

/** Seconds without any attention before it may doze off. */
const SLEEPY_AFTER = 25;
const HOP = 0.45;
/** `reach` is how far the legs swing, 1 being fully stretched out. */
const WALK = { speed: 1, reach: 0.75 };
const RUN_SPEED = 4.8;
const TURN_SPEED = 2.6;
const RUN_TURN_SPEED = 4.4;
/** It never runs the last bit, so that it stops where it means to. */
const SLOW_DOWN = 1.5;
/** In the air both pairs of feet are off the floor: from the hind feet's last touch to the front feet's first. */
const AIRBORNE = { from: BOUNDING.hind.lands + BOUNDING.hind.stance, to: BOUNDING.front.lands };
/** Seconds to pull up one stalk of grass or hay and eat it. */
const STALK = 2.6;
const ARRIVE = 0.9;
/** How far in front of its middle its mouth is. */
const MOUTH = 1.5;
const MEALS: Record<Food, { inspect: number; chewing: number; bites: number }> = {
  carrot: { inspect: 0.8, chewing: 3.6, bites: 7 },
  // A treat gets a curious look first.
  strawberry: { inspect: 1.8, chewing: 2.8, bites: 4 },
  // It has run all this way for it.
  lettuce: { inspect: 0.1, chewing: 4, bites: 9 },
};
const SWALLOW = 0.8;
/** Two of them side by side, or nose to nose, are this far apart. */
const CUDDLE = 1.72;
/** How far behind another one it stays on the ramps, and how fast it runs there. */
const QUEUE = 3.3;
const SCRAMBLE = 0.5;
const NOSE_TO_NOSE = 3.05;
/** Its body from above, as three discs in a row: how far they are from its middle, and how close two of them can get. */
const DISCS = [-0.7, 0, 0.7];
const BODY = 1.45;
const TIGHT = 0.6;
/** How often saying hello ends in a fight, and how many seconds they get along after one. */
const CROSS = 0.4;
const PEACE = 90;
/** How often it picks a fight with one that was fed when it was not. */
const GRUDGE = 0.7;
/** The same for one that has lost a tug of war. */
const SORE = 0.25;
const FED: string[] = ['perk', 'come', 'eat', 'carry'];
/** What it does not leave for a toy. */
const ENGROSSED: string[] = ['eat', 'wake', 'perk', 'come', 'fight', 'envy', 'tug', 'carry', 'follow', 'fetch', 'balance', 'train', 'popcorn', ...MEME_NAMES];
/** What it goes through with, however long it takes to get there. */
const RESOLVED: string[] = ['tug', 'train', ...MEME_NAMES];
/** With a ball: how far from it they stand when it is their turn, and when it is not. */
const AT_BALL = 1.95;
const OFF_BALL = 4.2;
/** Seconds until it has got hold of a stalk that it can reach, and how much of one it eats per second. */
const HOLD = 0.35;
const NIBBLE = 0.2;
/** How often it goes up on the platforms when it goes for a wander. */
const UPSTAIRS = 0.35;
/** It lies down and then yawns before it goes to sleep: when that is over, and how long it takes to drop off. */
const YAWNED = 2.5;
const DROP_OFF = 1.5;
const LYING: string[] = ['sleep', 'relax', 'flop', 'warm'];

/** How far its eyes are shut once it has yawned, by how deep it sleeps. */
const drowsy = (asleep: number) => 0.55 + 0.45 * asleep;

const wave = (t: number, perSecond: number) => Math.sin(t * perSecond * Math.PI * 2);
/** The shortest way round from one direction to another, in radians. */
const angle = (from: number, to: number) => Math.atan2(Math.sin(to - from), Math.cos(to - from));
/** Rises from 0 to 1 and back again between `from` and `to`. */
const bump = (t: number, from: number, to: number) => (t > from && t < to ? Math.sin((Math.PI * (t - from)) / (to - from)) : 0);

/**
 * A yawn, `t` seconds after it began. The timing is read off film: the jaw drops, the eyes close
 * and the head goes back, it stays wide open for a moment, snaps shut, and there is a smack of the lips.
 */
export function yawn(t: number): Frame {
  const over = 1 - smoothstep(1.4, 1.62, t);
  const back = smoothstep(0.45, 1.1, t) * (1 - smoothstep(1.4, 1.8, t));
  return {
    gape: (0.25 * smoothstep(0, 0.45, t) + 0.7 * smoothstep(0.35, 0.95, t) + 0.05 * smoothstep(0.95, 1.4, t)) * over,
    tongue: 0.25 * bump(t, 0.8, 1.6),
    chew: 0.9 * bump(t, 1.75, 2.05),
    headPitch: -0.62 * back,
    stretch: 0.25 * back,
    breath: 0.8 * bump(t, 0.2, 1.9),
    earLeft: 0.35 * back,
    earRight: 0.35 * back,
    blink: smoothstep(0.55, 0.85, t) * (1 - 0.45 * smoothstep(1.6, 1.9, t)),
  };
}

/** How much of its stalk is left `t` seconds into feeding. */
const stalkLeft = (t: number) => ((t % STALK) < 0.5 ? 0 : 1 - smoothstep(0.7, STALK - 0.1, t % STALK));

/** Eating a tuft of grass, `t` seconds in: which bite it is, and how far it has got with that. */
const nibbling = (t: number) => {
  const all = Math.max(0, t - TUFT.sniff) / TUFT.bite;
  const bite = Math.min(TUFT.bites - 1, Math.floor(all));
  return { bite, f: Math.min(1, all - bite) };
};
/** How much of the tuft still stands. */
const tuftLeft = (t: number) => {
  const { bite, f } = nibbling(t);
  return 1 - (bite + smoothstep(0.2, 0.28, f)) / TUFT.bites;
};

/** The narrowest gap between two bodies: how wide it is, and which way it points from `b` to `a`. */
export function gapBetween(a: Stand, b: Stand): { wide: number; x: number; z: number } {
  let nearest = { wide: Infinity, x: 0, z: 1 };
  // One of them is a floor higher.
  if (Math.abs((a.y ?? 0) - (b.y ?? 0)) > 0.8) return nearest;
  for (const i of DISCS) {
    for (const j of DISCS) {
      const x = a.x + Math.sin(a.heading) * i - b.x - Math.sin(b.heading) * j;
      const z = a.z + Math.cos(a.heading) * i - b.z - Math.cos(b.heading) * j;
      const wide = Math.hypot(x, z);
      if (wide < nearest.wide) nearest = { wide, x: x / (wide || 1), z: z / (wide || 1) };
    }
  }
  return nearest;
}

const MOVES: Record<Behavior, (action: Action) => Frame> = {
  ...(Object.fromEntries(Object.entries(MEMES).map(([name, { move }]) => [name, move])) as Record<Meme, (action: Action) => Frame>),
  fight: fighting,
  // Nose to nose, sniffing each other over.
  greet: ({ t, side }) => ({ stretch: 0.45, stand: 0.25, headPitch: 0.05 * wave(t, 1.3) - 0.03, headRoll: side * 0.14 * wave(t, 0.45), nose: wave(t, 8), breath: 0.15 * (1 + wave(t, 6)), earLeft: -0.2, earRight: -0.2 }),
  // Glares at whoever is eating, grinds its teeth and stamps a foot.
  envy: ({ t }) => ({ stand: 0.5, long: 0.15, headPitch: 0.03, headRoll: 0.05 * wave(t, 0.5), wiggle: 0.05 * wave(t, 1.6), chew: 0.6 * Math.max(0, wave(t, 8)), pawLift: Math.max(0, wave(t, 0.8)), earLeft: 0.3, earRight: 0.3, blink: 0.45 }),
  // Getting about is the same for every behaviour: see `update`.
  wander: ({ t }) => ({ nose: 0.6 * wave(t, 6) }),
  run: () => ({}),
  // Head down in the grass; lifts it a little to chew.
  graze({ t }) {
    const chewing = smoothstep(0.4, 0.7, t % STALK) * (1 - smoothstep(STALK - 0.4, STALK, t % STALK));
    const down = 1 - 0.45 * chewing;
    return { rear: -0.2 * down, stand: 0.25, headPitch: 0.34 * down, chew: chewing * wave(t, 5), nose: 0.4 * wave(t, 6), blink: 0.15 };
  },
  // Bites off a mouthful, tugs it loose, and chews it with its head up, again and again.
  tuft({ t }) {
    const { f } = nibbling(t);
    const begun = smoothstep(TUFT.sniff - 0.3, TUFT.sniff, t);
    const chewing = begun * smoothstep(0.26, 0.42, f) * (1 - smoothstep(0.88, 1, f));
    const down = 1 - 0.6 * chewing;
    const tug = begun * bump(f, 0.14, 0.34);
    return {
      rear: -0.2 * down, stand: 0.25, headPitch: (0.12 + 0.2 * (1 - tuftLeft(t))) * down - 0.12 * tug, headRoll: 0.12 * tug,
      gape: begun * 0.3 * bump(f, 0, 0.2), chew: chewing * wave(t, 4.6), nose: (1 - begun) * wave(t, 7), blink: 0.15 + 0.2 * chewing,
    };
  },
  hay({ t }) {
    const chewing = smoothstep(0.4, 0.7, t % STALK) * (1 - smoothstep(STALK - 0.4, STALK, t % STALK));
    return { stretch: 0.5 * (1 - chewing), stand: 0.3, headPitch: 0.12 - 0.12 * chewing, headYaw: 0.1 * wave(t, 1 / STALK / 2), chew: chewing * wave(t, 5), blink: 0.15 };
  },
  // Licks at the ball in the spout.
  drink: ({ t }) => ({ rear: 0.12, stand: 0.45, headPitch: -0.2 + 0.025 * wave(t, 4), chew: wave(t, 5), earLeft: 0.1, earRight: 0.1, blink: 0.3 }),
  // Safe indoors, it keeps an eye on what is going on outside.
  hide: ({ t, side }) => ({ stand: -0.1, headYaw: side * 0.4 * wave(t, 0.22), headPitch: 0.04, nose: wave(t, 7), earLeft: -0.15, earRight: -0.15 }),
  // Lies down by the fire and gets drowsy, with a flicker of the ears.
  warm: ({ t }) => ({ stand: -0.3, squash: 0.5, stretch: 0.3, headPitch: 0.04 + 0.03 * wave(t, 0.12), nose: 0.4 * wave(t, 3), earLeft: 0.12, earRight: 0.12, blink: 0.55 + 0.35 * wave(t, 0.15) }),
  // Heard something: stock still, tall and wide-eyed.
  freeze: () => ({ stand: 0.55, long: 0.25, headPitch: -0.14, earLeft: -0.35, earRight: -0.35 }),
  // The rumble strut: a slow sway of the hips with a deep purr.
  strut: ({ t, side }) => ({ stand: 0.4, wiggle: 0.1 * wave(t, 1.5), turn: side * 0.25 * wave(t, 0.3), headPitch: 0.12, squash: 0.25 * wave(t, 3), blink: 0.4 }),
  // Drops flat with its hind legs kicked out behind: as content as a guinea pig gets.
  flop: ({ side }) => ({ flop: side, stand: -0.6, squash: 0.5, stretch: 0.6, headPitch: 0.06, earLeft: 0.2, earRight: 0.2, blink: 0.75 }),
  // Was that lettuce? Up go the head and the ears, and it whistles with its whole body.
  perk: ({ t, side, size }) => ({ stand: 0.7, long: 0.35, rear: 0.14, headPitch: -0.2 + 0.05 * wave(t, 4.4), headYaw: side * 0.45 * size, chew: Math.abs(wave(t, 2.2)), squash: 0.35 * wave(t, 4.4), earLeft: -0.4, earRight: -0.4 }),
  come: () => ({}),
  tug: tugging,
  // Has got away with it, and eats it with its head held high.
  carry: ({ t }) => ({ stand: 0.35, headPitch: -0.12, chew: wave(t, 4.6), earLeft: -0.1, earRight: -0.1, blink: 0.45 }),
  // What it does with a toy depends on where that is: see `update`.
  follow: () => ({}),
  fetch: () => ({}),
  balance: () => ({}),
  train: chugging,
  // Sits up on its haunches to have a sniff around, never quite still.
  rear: ({ t, side }) => ({
    rear: 1.18 + 0.03 * wave(t, 0.6),
    stand: 0.3,
    headPitch: 0.05 * wave(t, 1.5),
    headYaw: side * 0.4 * wave(t, 0.35),
    nose: wave(t, 7),
    earLeft: -0.25,
    earRight: -0.25,
    pawLift: 0.2 + 0.15 * wave(t, 1.2),
    pawLiftRight: 0.2 - 0.15 * wave(t, 1.2),
  }),
  // A long reach and a small yawn.
  stretch({ t, length }) {
    const reach = bump(t, 0.1, length - 0.1);
    return {
      stretch: reach,
      long: 0.5 * reach,
      stand: 0.9 * reach,
      squash: 0.5 * reach,
      headPitch: -0.32 * reach,
      gape: 0.55 * bump(t, length * 0.25, length * 0.75),
      earLeft: 0.2 * reach,
      earRight: 0.2 * reach,
      blink: 0.8 * reach,
    };
  },
  // Scratches behind its ear with a hind foot, or as near as its legs allow.
  scratch: ({ t }) => ({
    scratch: 0.7 + 0.3 * wave(t, 7),
    stand: 0.3,
    headYaw: 0.4,
    headRoll: -0.22 + 0.04 * wave(t, 7),
    headPitch: 0.08,
    wiggle: -0.04,
    earLeft: 0.3 + 0.15 * wave(t, 7),
    blink: 0.7,
  }),
  shake: ({ t }) => ({
    wiggle: 0.13 * wave(t, 6),
    stand: 0.55,
    headRoll: 0.22 * wave(t, 6),
    earLeft: 0.4 * wave(t, 6),
    earRight: -0.4 * wave(t, 6),
    blink: 0.9,
  }),
  look({ t, length, side, size }) {
    const turned = smoothstep(0.4, 0.6, t / length);
    return { headYaw: side * size * (0.6 - 1.15 * turned), headPitch: -0.16 * size, earLeft: -0.15, earRight: -0.15 };
  },
  sniff: ({ t, side }) => ({
    headPitch: -0.1 + 0.04 * wave(t, 3),
    headYaw: side * 0.15 * wave(t, 0.4),
    nose: wave(t, 8),
    breath: 0.15 * (1 + wave(t, 6)),
    earLeft: -0.15,
    earRight: -0.15,
  }),
  shuffle: ({ t, length, side }) => ({
    wiggle: 0.07 * wave(t, 2.5),
    turn: side * 0.07 * bump(t, 0, length),
    headPitch: 0.06,
  }),
  // Nibbles at its own flank.
  groom: ({ t, side }) => ({
    headYaw: side * 0.65,
    headPitch: 0.2 + 0.05 * wave(t, 4),
    headRoll: -side * 0.15,
    chew: 0.7 * wave(t, 5),
    blink: 0.6,
  }),
  // Washes its face with both front paws in turn.
  wash: ({ t }) => ({
    headPitch: 0.26 + 0.05 * wave(t, 3),
    pawLift: 0.6 * (1 + wave(t, 3)),
    pawLiftRight: 0.6 * (1 - wave(t, 3)),
    nose: 0.5 * wave(t, 6),
    blink: 0.85,
  }),
  // Little happy jumps, twisting one way and then the other.
  popcorn({ t, side }) {
    const up = Math.abs(Math.sin((Math.PI * t) / HOP));
    return {
      hop: 0.45 * up,
      turn: side * 0.75 * Math.sin((Math.PI * t) / HOP),
      // Crouches on the floor and stretches tall in the air.
      stand: 1.2 * up,
      squash: 0.9 - 1.5 * up,
      headPitch: -0.2 * up,
      rear: 0.15 * up,
      earLeft: -0.45 * up,
      earRight: -0.45 * up,
      pawLift: 0.6 * up,
      pawLiftRight: 0.6 * up,
    };
  },
  // Melts into a flat loaf.
  relax: () => ({ stand: -0.35, squash: 0.5, stretch: 0.35, headPitch: 0.1, earLeft: 0.15, earRight: 0.15, blink: 0.6 }),
  sleep({ t }) {
    const [first, asleep] = [yawn(t - 0.5), smoothstep(YAWNED, YAWNED + DROP_OFF, t)];
    return {
      ...first,
      stand: -0.45,
      squash: 0.55,
      stretch: 0.45 + first.stretch!,
      headPitch: 0.22 * asleep + first.headPitch!,
      headRoll: 0.1 * asleep,
      earLeft: 0.25 + first.earLeft!,
      earRight: 0.25 + first.earRight!,
      blink: t < YAWNED ? Math.max(first.blink!, 0.35) : drowsy(asleep),
    };
  },
  // Opens its eyes, stretches, then shakes itself. Starts from the sleeping pose.
  wake({ t, size }) {
    const down = 1 - smoothstep(0, 0.9, t);
    const asleep = size * down;
    const stretch = bump(t, 0.3, 1.6);
    const shake = bump(t, 1.4, 2.3);
    return {
      headPitch: 0.22 * asleep - 0.16 * stretch,
      headRoll: 0.1 * asleep + 0.14 * shake * wave(t, 6),
      squash: 0.55 * down - 0.4 * stretch,
      stand: -0.45 * down + 0.8 * stretch,
      stretch: 0.45 * down + 0.6 * stretch,
      earLeft: 0.25 * down - 0.25 * stretch,
      earRight: 0.25 * down - 0.25 * stretch,
      wiggle: 0.09 * shake * wave(t, 6),
      blink: down * drowsy(size),
    };
  },
};

function eating(t: number, food: Food): { frame: Frame; meal: Meal } {
  const { inspect, chewing, bites } = MEALS[food];
  const start = ARRIVE + inspect;
  const reach = smoothstep(0, ARRIVE, t);
  const bite = Math.min(1, Math.max(0, (t - start) / chewing)) * bites;
  // The food goes one bite at a time.
  const left = 1 - (Math.floor(bite) + smoothstep(0, 0.3, bite % 1)) / bites;
  const munch = smoothstep(start, start + 0.3, t);
  // It never chews quite evenly, and holds still for a moment to bite off more.
  const chew = munch * wave(t + 0.045 * Math.sin(t * 5.3), 3.9) * (1 - 0.85 * bump(bite % 1, 0, 0.28));
  const curious = bump(t, ARRIVE * 0.5, start);
  return {
    meal: { kind: food, reach, left },
    frame: {
      headPitch: 0.08 * reach + 0.025 * munch * wave(t, 2.2),
      headRoll: food === 'strawberry' ? 0.25 * curious : 0,
      // Perks up on its hind legs for a treat.
      rear: food === 'strawberry' ? 0.3 * curious : 0,
      nose: curious * wave(t, 7),
      chew,
      earLeft: -0.2 * reach * (1 - munch),
      earRight: -0.2 * reach * (1 - munch),
      blink: 0.3 * munch,
    },
  };
}

/**
 * Keeps the guinea pig alive when nobody is doing anything: it breathes, glances
 * about and now and then picks something to do. It also takes the food it is
 * offered. Returns movements to be added on top of the reactions to touch.
 */
export function createBehavior(pen: Pen, random: () => number = Math.random, startAt: (pen: Pen) => Spot = ({ home }) => home) {
  /** The others it lives with. */
  let mates: Companion[] = [];
  /** Which way the viewer was when last seen. */
  let watched = 0;
  /** How far it still had to go when it last got on, how long ago that was, and how often it has tried another way. */
  let trek = { left: Infinity, since: 0, tries: 0 };
  let action: Action | null = null;
  let offered: Food | null = null;
  // An interrupted action fades out instead of stopping dead.
  let stopping = false;
  let level = 1;
  let wait = 3;
  let quiet = 0;
  let after: keyof typeof AFTER | null = null;
  const readyAt = new Map<Behavior, number>();
  let time = 0;
  let breathing = 0;
  const gaze = { yaw: 0, pitch: 0, toYaw: 0, toPitch: 0, next: 1 };
  const flick = { next: 3, t: 1, ear: 'earLeft' as 'earLeft' | 'earRight' };
  const place = { ...startAt(pen), y: 0, heading: 0 };
  let climbing = 0;
  /** How far it leans back on a ramp, in radians, and how high up it is by now. */
  let tilt = 0;
  let height = 0;
  /** A jump it is in the middle of. It always finishes it. */
  let leap: Leap | null = null;
  /** The jump it will take off for when its hind feet next push. */
  let planned: Leap | null = null;
  /** How far it is tipped nose up, for a jump and after landing. */
  let tip = 0;
  /** The lettuce it has heard being snapped: where that is held, and where to stand to eat it. */
  let leaf: { at: Spot; stand: Spot; facing: number } | null = null;
  /** Just out of the house or off a ramp, and still close to it: it is let walk on until it is clear of that. */
  let leaving = false;
  /** The grass that has come up for it. */
  let tuft: (Spot & { left: number }) | null = null;
  /** Where somebody else is about to be fed, and it is not, and how likely that is to end in a fight. */
  let grudge: Stand | null = null;
  let sore = GRUDGE;
  /** The tuft that it is out to get before somebody else does. */
  let prize: Prize | null = null;
  /** What the user is playing with. `plan` is how many seconds until it thinks again about how to get there. */
  let toy: Toy | null = null;
  let plan = 0;
  /** Where the toy was when it last did. */
  let bearings: Spot = { x: Infinity, z: 0 };
  /** How long it has been close to the tip of the stalk; it takes a moment to get hold of it. */
  let nibble = 0;
  /** With a ball: whether it is its turn and for how long already, which way it means to send it, and how long ago its nose went under it. */
  let ball = { mine: false, since: 0, way: 0, struck: Infinity };
  /** Which way round the train goes. */
  let circuit = 1;
  /** How many oranges it carries on its head, and how long ago the last one landed. */
  let oranges = { count: 0, landed: Infinity };
  /** The side it is to take in a fight that somebody is asking for. */
  let dared = 0;
  // How much it is stepping, and where in the step it is.
  let gait = 0;
  let stride = 0;
  // The same for a run, which goes in bounds instead of steps.
  let running = 0;
  /** From 0 to 1 over one bound. */
  let bound = 0;
  /** The whole turns it has made in this behaviour, in radians. */
  const wound = { turn: 0, flip: 0 };
  /** 0 while it only turns on the spot. */
  let along = 1;
  let bend = 0;

  const between = (low: number, high: number) => low + random() * (high - low);

  /** Which way to go to get round the track, clockwise or not. */
  const around = (side: number) =>
    Math.atan2(place.x, place.z) + side * (Math.PI / 2 + 1.2 * Math.max(-1, Math.min(1, Math.hypot(place.x, place.z) - pen.track)));

  /** Whether somebody else is there, or on the way there. */
  const taken = (spot: Spot, room = 2.4) =>
    mates.some(({ seen }) => [seen.place, seen.goal].some((at) => at && Math.hypot(at.x - spot.x, at.z - spot.z) < room && Math.abs((at.y ?? 0) - (spot.y ?? 0)) < 0.8));
  /** The places up there where there is room for it. Two can sit side by side at the top. */
  const freeSeats = () => pen.seats.filter((seat) => !taken(seat, 1.2));
  const seated = () => pen.seats.some((seat) => seat.y === place.y && Math.hypot(seat.x - place.x, seat.z - place.z) < 0.6);
  /** Up there, but in the way of anybody who wants to come past. */
  const astray = () => pen.levelOf(place) > 0 && !seated();
  /** The way there, round everything and everybody that is not moving. */
  const wayTo = (to: Spot, hurry: boolean) => pen.route(place, to, hurry, mates.filter(({ seen }) => !seen.moving && !seen.place.y).map(({ seen }) => seen.place));
  /** Where it is, but looking at somebody. */
  const facing = ({ x, z }: Spot): Stand => ({ ...place, heading: Math.atan2(x - place.x, z - place.z) });
  const onTrack = ({ x, z }: Spot) => Math.abs(Math.hypot(x, z) - pen.track) < 1.8;

  /** Where to stand to touch noses with somebody who is staying put. */
  function toGreet(): Stand | null {
    for (const { seen } of mates) {
      const { x, z, heading } = seen.place;
      if (seen.place.y) continue;
      const spot = { x: x + Math.sin(heading) * NOSE_TO_NOSE, z: z + Math.cos(heading) * NOSE_TO_NOSE };
      // There has to be room between them too, in case it comes to blows.
      const room = [spot, { x: (x + spot.x) / 2, z: (z + spot.z) / 2 }].every((at) => Math.hypot(pen.freeSpot(at).x - at.x, pen.freeSpot(at).z - at.z) < 0.05);
      if (!seen.moving && !LYING.includes(seen.doing) && !pen.inHouse(seen.place) && room) return { ...spot, heading: heading + Math.PI };
    }
    return null;
  }
  /** Where to lie down against somebody who is already lying there. */
  function toCuddle(): (Stand & { via?: Spot }) | null {
    for (const { seen } of mates) {
      if (!seen.ready || !LYING.includes(seen.doing) || pen.inHouse(seen.place)) continue;
      if (seen.place.y) {
        const seat = freeSeats().find((one) => Math.hypot(one.x - seen.place.x, one.z - seen.place.z) < 2.2 && one.y === seen.place.y);
        if (seat) return seat;
        continue;
      }
      const spot = pen.beside(seen.place, seen.place.heading, CUDDLE);
      const [dx, dz] = [spot.x - seen.place.x, spot.z - seen.place.z];
      if (Math.abs(dx * Math.sin(spot.heading) + dz * Math.cos(spot.heading)) > 0.1 || Math.abs(Math.hypot(dx, dz) - CUDDLE) > 0.1) continue;
      // It comes alongside from whichever end is nearer, and stays facing that way.
      const ends = [spot.heading, spot.heading + Math.PI].map((heading) => ({ ...spot, heading, via: { x: spot.x - Math.sin(heading) * 2.2, z: spot.z - Math.cos(heading) * 2.2 } }));
      const open = ends.filter(({ via }) => Math.hypot(pen.freeSpot(via).x - via.x, pen.freeSpot(via).z - via.z) < 0.05);
      open.sort((a, b) => Math.hypot(a.via.x - place.x, a.via.z - place.z) - Math.hypot(b.via.x - place.x, b.via.z - place.z));
      if (open[0]) return open[0];
    }
    return null;
  }

  /** Somewhere near by for a tuft of grass, and where to stand to eat it: straight on, with room for both. */
  function sprout(): Stand | null {
    const lapping = mates.some(({ seen }) => seen.doing === 'run');
    for (let tries = 0; tries < 12; tries++) {
      const heading = place.heading + between(-1, 1) * (0.4 + tries * 0.25);
      const away = between(0.8, 3);
      const [stand, grass] = [away, away + TUFT.reach].map((far) => ({ x: place.x + Math.sin(heading) * far, z: place.z + Math.cos(heading) * far }));
      const room = [stand, grass].every((spot) => Math.hypot(pen.freeSpot(spot).x - spot.x, pen.freeSpot(spot).z - spot.z) < 0.02 && !taken(spot) && !(lapping && onTrack(spot)));
      if (!room) continue;
      tuft = { ...grass, left: 1 };
      return { ...stand, heading };
    }
    return null;
  }

  /** Far from the others, with something they would like to have too. */
  function getaway(): Spot {
    let best = { spot: pen.home, away: -Infinity };
    for (let tries = 0; tries < 16; tries++) {
      const [way, far] = [between(0, Math.PI * 2), pen.roam * Math.sqrt(random())];
      const spot = pen.freeSpot({ x: Math.sin(way) * far, z: Math.cos(way) * far });
      // But not all the way round the back of everything.
      const away = Math.min(6, ...mates.map(({ seen }) => Math.hypot(seen.place.x - spot.x, seen.place.z - spot.z))) - 0.3 * Math.hypot(place.x - spot.x, place.z - spot.z);
      if (away > best.away) best = { spot, away };
    }
    return best.spot;
  }

  /** Which way the toy is, and how far off. When that is right above it, it stays as it is. */
  const toToy = ({ at }: Toy) => {
    const [dx, dz] = [at.x - place.x, at.z - place.z];
    const gap = Math.hypot(dx, dz);
    return { gap, way: gap > 0.45 ? Math.atan2(dx, dz) : place.heading };
  };
  /** Where there is still room at the toy, `away` from it and as near to its own side of it as can be. */
  function berth({ at }: Toy, way: number, away: number): (Stand & { aside: boolean }) | null {
    for (const turn of [0, 0.8, -0.8, 1.6, -1.6, 2.4, -2.4, Math.PI]) {
      const heading = way + turn;
      const spot = { x: at.x - Math.sin(heading) * away, z: at.z - Math.cos(heading) * away };
      const free = pen.freeSpot(spot);
      if (Math.hypot(free.x - spot.x, free.z - spot.z) < 0.3 && !taken(spot, 1.6)) return { ...free, heading, aside: turn !== 0 };
    }
    return null;
  }
  /**
   * Goes after the toy: straight at it when nothing is in between, or else along a path that it
   * thinks up afresh every now and then. Returns how much further it wants to go straight on,
   * which is less than 0 to back away, and which way that is.
   */
  function pursue(dt: number): { go: number; way: number } | null {
    if (!action || !toy) return null;
    const { gap, way } = toToy(toy);
    let away = 0;
    let goal: (Spot & { aside?: boolean }) | null = null;
    if (toy.kind === 'stalk') {
      const { at } = toy;
      away = reachFor(at.y).away;
      goal = berth(toy, way, away);
      // No room for two: it has to look on.
      if (!goal || (gap < away + 1.2 && mates.some(({ seen }) => seen.doing === 'follow' && away < 0.8 && Math.hypot(seen.place.x - at.x, seen.place.z - at.z) < gap))) {
        away = 2.5;
        goal = { x: at.x - Math.sin(way) * away, z: at.z - Math.cos(way) * away };
      }
    } else {
      const { at } = toy;
      const others = mates.filter(({ seen }) => seen.doing === 'fetch').map(({ seen }) => seen.place);
      // Whoever is nearer goes for it, and is not put off so soon. After a nudge it is somebody else's turn.
      const mine = (!others.length || ball.struck > 1.8 || ball.struck < NUDGE.hit) && others.every((other) => gap < Math.hypot(other.x - at.x, other.z - at.z) + (ball.mine ? 1.2 : 0));
      if (mine && !ball.mine) {
        const [other] = others;
        // Often it means to pass it on, or else it goes wherever.
        const to = other && random() < 0.7 ? other : { x: between(-0.5, 0.5) * pen.roam, z: between(-0.5, 0.5) * pen.roam };
        // It has to think again about where to go.
        [action.path, plan] = [[], 0];
        Object.assign(ball, { since: 0, way: Math.atan2(to.x - at.x, to.z - at.z) });
      }
      ball.mine = mine;
      ball.since += dt;
      away = mine ? AT_BALL : gap < 2.8 || gap > 6 ? OFF_BALL : gap;
      const lying = Math.hypot(at.vx, at.vz) < 0.8;
      // Gets round behind it first, unless that takes too long.
      if (mine && lying && ball.since < 4 && Math.abs(angle(way, ball.way)) > 0.7 && ball.struck > NUDGE.length) {
        const spot = { x: at.x - Math.sin(ball.way) * 2.3, z: at.z - Math.cos(ball.way) * 2.3 };
        const free = pen.freeSpot(spot);
        if (Math.hypot(free.x - spot.x, free.z - spot.z) < 0.4) goal = { ...free, aside: true };
        else ball.way = way;
      } else goal = (mine && lying && berth(toy, way, away)) || { x: at.x - Math.sin(way) * away, z: at.z - Math.cos(way) * away };
    }
    plan -= dt;
    if (plan <= 0) {
      plan = 0.35;
      // A path only leads to where there is room all round.
      const to = goal && pen.freeSpot(goal);
      const far = to ? Math.hypot(to.x - place.x, to.z - place.z) : 0;
      const last = action.path.at(-1);
      // It sticks to its path until the toy or its place at it is gone, and gets over a log or a ramp that it has begun with first.
      const settled = last && !(toy.kind === 'stalk' && taken(last, 1.4)) && Math.hypot(toy.at.x - bearings.x, toy.at.z - bearings.z) < 0.7;
      if (!leap && !(climbing && last) && !settled) {
        bearings = { x: toy.at.x, z: toy.at.z };
        const path = to && far > 0.5 ? wayTo(to, far > 2) : [];
        action.path = path.length > 1 || goal?.aside ? path : [];
        action.hurry = far > 2;
      }
    }
    return { go: gap - away, way };
  }

  function start(name: Action['name'], size = between(0.65, 1), to?: Spot & Partial<Stand> & { via?: Spot }) {
    const choice = CHOICES.find((entry) => entry.name === name);
    let length = choice ? between(...choice.length) : 2.4;
    if (name === 'popcorn') length = HOP * Math.round(length / HOP);
    if (name === 'graze' || name === 'hay') length = STALK * Math.round(length / STALK);
    action = { name, t: 0, length, side: random() < 0.5 ? -1 : 1, size, path: [], hurry: false, patience: 0 };
    if (name === 'wander') {
      // Not to where somebody else is, nor in the way of one that is running or coming down the ramp.
      const landing = pen.ramps[0]?.below;
      const lapping = mates.some(({ seen }) => seen.doing === 'run');
      const seats = freeSeats().filter((seat) => Math.hypot(seat.x - place.x, seat.z - place.z) > 1);
      // Whoever has stopped on a ramp goes on the way that the others are going.
      const flow = astray() ? (mates.find(({ seen }) => seen.climbing)?.seen.climbing ?? 0) : 0;
      if (seats.length && flow >= 0 && (flow || random() < UPSTAIRS)) to = seats[Math.floor(random() * seats.length)];
      else for (let tries = 0; tries < 6; tries++) {
        const [way, far] = [between(0, Math.PI * 2), pen.roam * Math.sqrt(random())];
        to = pen.freeSpot({ x: Math.sin(way) * far, z: Math.cos(way) * far });
        if (!taken(to, 2.8) && !(lapping && onTrack(to)) && !(landing && Math.hypot(to.x - landing.x, to.z - landing.z) < 3)) break;
      }
    }
    if (name === 'tuft') {
      const stand = sprout();
      if (!stand) return start('look');
      to = stand;
    }
    if (name === 'greet' || name === 'fight') to ??= toGreet() ?? undefined;
    if (name === 'fight') {
      action.patience = 1.5;
      readyAt.set(name, time + PEACE);
    }
    if (name === 'sleep' || name === 'relax') to ??= toCuddle() ?? undefined;
    if (isMeme(name) && !to) action.face = watched;
    if (name === 'run') to = pen.trackGap(place);
    if (name === 'carry') to = getaway();
    if (name === 'come' && leaf) to = { ...leaf.stand, heading: leaf.facing };
    to ??= pen.stands[name as keyof Pen['stands']];
    if (name === 'perk' && leaf) {
      const way = angle(place.heading, Math.atan2(leaf.at.x - place.x, leaf.at.z - place.z));
      [action.side, action.size] = [Math.sign(way) || 1, Math.min(1, Math.abs(way))];
    }
    if (to) {
      action.face = to.heading;
      const far = Math.hypot(to.x - place.x, to.z - place.z);
      action.hurry = far > 2 && (name === 'run' || name === 'come' || name === 'hide' || name === 'envy' || name === 'tug' || name === 'carry' || name === 'train' || (far > 3 && random() < 0.5));
      action.path = to.via ? [...wayTo(to.via, false), { x: to.x, z: to.z }] : wayTo(to, action.hurry);
    }
    [stopping, level, trek] = [false, 1, { left: Infinity, since: 0, tries: 0 }];
    [plan, nibble, ball] = [0, 0, { mine: false, since: 0, way: 0, struck: Infinity }];
  }

  function end() {
    const choice = CHOICES.find((entry) => entry.name === action?.name);
    if (choice) readyAt.set(choice.name, time + choice.rest);
    if (choice && isMeme(choice.name)) for (const name of MEME_NAMES) readyAt.set(name, time + MEME_REST);
    [action, stopping, level] = [null, false, 1];
  }

  function wake() {
    if (action?.name !== 'sleep' || stopping) return;
    // Still yawning, it only has to shut its mouth.
    if (action.t < YAWNED) stopping = true;
    else start('wake', smoothstep(YAWNED, YAWNED + DROP_OFF, action.t));
  }

  /** Some things can only be done in the spaces that have what it takes. */
  const possible = (name: Behavior) => {
    if (name === 'graze') return pen.grass && !place.y;
    if (name === 'tuft') return !place.y;
    if (name === 'greet') return toGreet() !== null;
    // Nobody runs into somebody who is having a rest on the track.
    if (name === 'run') return pen.levelOf(place) % 1 === 0 && !mates.some(({ seen }) => seen.doing !== 'run' && !seen.moving && onTrack(seen.place));
    if (name !== 'hay' && name !== 'drink' && name !== 'hide' && name !== 'warm') return true;
    const stand = pen.stands[name];
    return stand !== undefined && !taken(stand);
  };

  function pick(): Behavior {
    if (astray()) return 'wander';
    const bonus = { ...(after ? AFTER[after] : {}) };
    // It likes company when it lies down.
    if (toCuddle()) bonus.relax = (bonus.relax ?? 0) + 4;
    const options = CHOICES.map((choice) => {
      const allowed = possible(choice.name) && time >= (readyAt.get(choice.name) ?? 0) && (choice.name !== 'sleep' || quiet > SLEEPY_AFTER);
      return { name: choice.name, weight: allowed ? choice.weight + (bonus[choice.name] ?? 0) : 0 };
    });
    after = null;
    let roll = random() * options.reduce((sum, option) => sum + option.weight, 0);
    return options.find((option) => (roll -= option.weight) < 0)?.name ?? 'look';
  }

  /** On its way somewhere, or running laps: it can change its mind without a pause. */
  const onTheMove = () => action !== null && !stopping && (action.path.length > 0 || action.name === 'run');
  const isReady = () => action !== null && !stopping && action.path.length === 0 && action.face === undefined;

  return {
    /** Introduces it to the others in its space. */
    meet(others: Companion[]) {
      mates = others;
    },
    get seen(): Seen {
      return { place: { ...place }, goal: action?.path.at(-1) ?? null, doing: action?.name ?? '', ready: isReady(), side: action?.side ?? 1, moving: Math.abs(gait * along) > 0.05 || running > 0.05 || leap !== null, climbing };
    },
    answer() {
      if (action || offered || leaf) return;
      start('greet', undefined, { ...place });
    },
    dare(side: number) {
      if (offered || leaf || leap || LYING.includes(action?.name ?? '') || ENGROSSED.filter((name) => !isMeme(name)).includes(action?.name ?? '')) return;
      dared = side;
      if (action) stopping = true;
    },
    /**
     * Does something at a place of its choosing. In `company`, it waits there for the others who
     * are coming to do the same, and then begins `lag` seconds later, on its own `side`.
     */
    perform(name: Meme, to: Stand, company: boolean, side = 1, lag = 0) {
      if (offered || leaf || action?.name === 'eat') return;
      start(name, undefined, to);
      [action!.side, action!.t] = [side, -lag];
      action!.hurry = Math.hypot(to.x - place.x, to.z - place.z) > 2;
      action!.path = Math.hypot(to.x - place.x, to.z - place.z) < 0.15 ? [] : wayTo(to, action!.hurry);
      action!.patience = company ? 14 : 0;
    },
    /** Goes to `stand` to eat the `grass` that has come up there before the other one can, which is on its way too. */
    contest(grass: Prize, stand: Stand, wins: boolean) {
      if (offered || leaf || action?.name === 'eat') return;
      prize = grass;
      start('tug', undefined, stand);
      Object.assign(action!, { t: -TUG.wait, side: wins ? 1 : -1, length: wins ? TUG.won : TUG.over });
    },
    /** Lines up at `stand` for a round of the track, clockwise or not: in front, or behind the one in front. */
    ride(front: boolean, clockwise: number, stand: Stand) {
      if (offered || leaf || action?.name === 'eat') return;
      circuit = clockwise;
      start('train', undefined, stand);
      Object.assign(action!, { side: front ? 1 : -1, patience: 14 });
      if (!front) action!.length = ENDLESS;
    },
    /** Shows it something to play with, which it follows wherever that goes, or takes it away again. */
    tempt(next: Toy | null) {
      toy = next;
      if (next) quiet = 0;
    },
    /** Has got another orange on its head, which makes `count` of them. It holds still for that. Returns whether it does: something else may have to end first. */
    balance(count: number): boolean {
      if (action?.name !== 'balance' && (offered || leaf || ENGROSSED.includes(action?.name ?? ''))) {
        if (action && action.name !== 'eat' && action.name !== 'wake') stopping = true;
        return false;
      }
      // It looks at the viewer, who has to see its face, and not from inside the tunnel.
      if (action?.name !== 'balance') start('balance', undefined, { ...(place.y ? place : pen.freeSpot(place)), heading: watched });
      oranges = { count, landed: 0 };
      return true;
    },
    /** Whether it has got hold of the stalk that is held out to it. */
    get holding() {
      return nibble > HOLD;
    },
    /** Holds out some food. Ignored while a meal is already on its way. */
    offer(food: Food) {
      if (offered || leaf || action?.name === 'eat') return;
      offered = food;
      grudge = null;
      quiet = 0;
      if (action?.name === 'sleep') wake();
      else if (action && action.name !== 'wake') stopping = true;
    },
    /** Sees that somebody else is given something, `there`, and that it is not. It wants to have a word about that. */
    envy(there: Stand) {
      if (offered || leaf || place.y || there.y || action?.name === 'eat' || action?.name === 'fight') return;
      [grudge, sore] = [there, GRUDGE];
      quiet = 0;
      if (action?.name === 'sleep') wake();
      else if (action && action.name !== 'wake') stopping = true;
    },
    /**
     * Snaps a leaf of lettuce, some way off in the direction of the `viewer`. It hears
     * that wherever it is and whatever it is doing, and comes running.
     */
    snap(viewer: number, there?: Stand): Stand | undefined {
      if (offered || leaf || action?.name === 'eat') return undefined;
      grudge = null;
      quiet = 0;
      // Somewhere that gives it a good run, as near to the viewer as there is room.
      const stands = [0, 0.6, -0.6, 1.2, -1.2, 1.8, -1.8, 2.4, -2.4, Math.PI].map((turn) =>
        pen.freeSpot({ x: place.x + Math.sin(viewer + turn) * 5, z: place.z + Math.cos(viewer + turn) * 5 }),
      );
      const stand = there ?? stands.find((spot) => Math.hypot(spot.x - place.x, spot.z - place.z) > 3.6 && !taken(spot)) ?? stands[0];
      leaf = { stand, facing: viewer, at: { x: stand.x + Math.sin(viewer) * MOUTH, z: stand.z + Math.cos(viewer) * MOUTH } };
      if (!action || onTheMove()) start('perk');
      else if (action.name === 'sleep') wake();
      else if (action.name !== 'wake') stopping = true;
      return { ...stand, heading: viewer };
    },
    /** Starts a behaviour at once. */
    play(name: Behavior) {
      leaf = null;
      start(name);
    },
    /** Takes it to another space, where it starts afresh. */
    move(to: Pen) {
      pen = to;
      Object.assign(place, { y: 0 }, startAt(pen));
      [leaf, offered, grudge, leap, planned, tuft, leaving, prize, toy] = [null, null, null, null, null, null, false, null, null];
      [gait, running, bend, tip, tilt, height, climbing, wait] = [0, 0, 0, 0, 0, 0, 0, 1.5];
      end();
    },
    get eating() {
      return offered !== null || leaf !== null || action?.name === 'eat';
    },
    /**
     * Call every frame. `touched` is true while the user has a hand on the animal;
     * `viewer` is the direction of the camera, which it turns towards to eat.
     */
    update(dt: number, touched: boolean, viewer = 0) {
      time += dt;
      watched = viewer;
      quiet = touched ? 0 : quiet + dt;
      if (touched) {
        after = 'petted';
        wait = Math.max(wait, 1.5);
        // Not even a cuddle keeps it from its lettuce.
        if (action?.name === 'sleep') wake();
        else if (action && action.name !== 'eat' && action.name !== 'wake' && !leaf) stopping = true;
      }

      // Whoever is in the middle of a flip has to land first.
      const upsideDown = action?.name === 'flip' && action.t > FLIP.up && action.t < FLIP.down;
      if (stopping && !upsideDown) level -= dt / 0.35;
      if (level <= 0) end();
      if (!action && dared && !touched) {
        const foe = mates.find(({ seen }) => seen.doing === 'fight');
        start('fight', undefined, foe ? facing(foe.seen.place) : { ...place });
        action!.side = dared;
      }
      dared = 0;
      // The clock of a behaviour starts once it has got to where it wants to do it.
      const arrived = action !== null && action.path.length === 0 && action.face === undefined;
      const foe = mates.find(({ seen }) => gapBetween(place, seen.place).wide < 2.5);
      if (action?.name === 'fight' && arrived && action.patience > 0) {
        // It stares until the other one stares back. If that will not have it, it only says hello.
        foe?.dare(-action.side);
        if (foe?.seen.doing !== 'fight') action.patience -= dt;
        // It may have to turn round first.
        else if (foe.seen.ready) action.patience = 0;
        if (action.patience < 0) start('greet', undefined, { ...place });
      } else if (action?.name === 'tug' && arrived && action.t < 0) {
        // It has got there first, and eats as much as it can.
        const rival = mates.find(({ seen }) => seen.doing === 'tug');
        action.t += dt;
        if (rival?.seen.ready) action.t = 0;
        else if (!rival || action.t >= 0) stopping = true;
      } else if (action && arrived && action.patience > 0) {
        // It has got there first, and waits for the others to come and join in.
        const doing = action.name;
        action.patience = mates.some(({ seen }) => seen.doing === doing && !seen.ready) ? action.patience - dt : 0;
      } else if (action && arrived) {
        if (action.name === 'greet' && action.t === 0 && foe) {
          if (time >= (readyAt.get('fight') ?? 0) && random() < CROSS) start('fight', undefined, { ...place });
          else foe.answer();
          // It takes two.
        } else if (action.name === 'fight' && foe?.seen.doing !== 'fight' && action.t < action.length - 0.3) stopping = true;
        if (action.name === 'run' && action.t === 0) {
          // Goes round after somebody who is running already, or else the way it is facing.
          const leader = mates.find(({ seen }) => seen.doing === 'run' && seen.ready);
          action.side = leader?.seen.side ?? (Math.sign(angle(Math.atan2(place.x, place.z), place.heading)) || 1);
        }
        if ((action.name === 'tug' && action.t < TUG.snap) || (action.name === 'train' && action.side > 0)) {
          const doing = action.name;
          if (!mates.some(({ seen }) => seen.doing === doing)) stopping = true;
        }
        // Without its engine, the rest of the train stops as soon as it is clear of the logs.
        if (action.name === 'train' && action.side < 0 && !leap && !mates.some(({ seen }) => seen.doing === 'train') && [1, -1].every((side) => pen.alongTrack(place, side, pen.logs) > 1.6)) stopping = true;
        action.t += dt;
        if (action.name === 'envy' && mates.some(({ seen }) => FED.includes(seen.doing))) action.length = Math.max(action.length, action.t + 0.9);
        // Laps end where there is room to stop.
        if (action.t >= action.length && ((action.name !== 'run' && action.name !== 'train') || pen.atGap(place))) {
          if (action.name === 'sleep') start('wake', 1);
          else if (action.name === 'perk') start('come');
          else if (action.name === 'envy' && random() < sore && foe) start('fight', undefined, facing(foe.seen.place));
          else if (action.name === 'tug' && action.side > 0) start('carry');
          else if (action.name === 'tug') {
            const thief = mates.find(({ seen }) => seen.doing === 'carry')?.seen;
            if (thief) [grudge, sore] = [{ ...(thief.goal ?? thief.place), heading: thief.place.heading }, SORE];
            end();
          }
          // And they are friends again.
          else if (action.name === 'fight') start('greet', undefined, { ...place });
          else if (action.name === 'come') offered = 'lettuce';
          else {
            if (action.food || action.name === 'carry') after = action.food === 'strawberry' ? 'treated' : 'ate';
            wait = action.food ? 1 : between(1.5, 4);
            if (action.food === 'lettuce') leaf = null;
            end();
          }
          if (offered === 'lettuce') end();
        }
      }
      if (!action && offered) {
        const { inspect, chewing } = MEALS[offered];
        action = { name: 'eat', t: 0, length: ARRIVE + inspect + chewing + SWALLOW, side: 1, size: 1, food: offered, path: [], hurry: false, patience: 0 };
        offered = null;
      }
      if (toy && !touched && !leaf && !offered && !grudge && (toy.kind === 'ball' || toy.left > 0) && !ENGROSSED.includes(action?.name ?? '')) {
        if (!action || onTheMove()) start(toy.kind === 'ball' ? 'fetch' : 'follow');
        else if (action.name === 'sleep') wake();
        else stopping = true;
      }
      if (!action && leaf) start('perk');
      if (!action && grudge) {
        // Beside it, staring at it from as near as will do for a fight.
        const spot = pen.beside(grudge, grudge.heading, NOSE_TO_NOSE);
        if (mates.some(({ seen }) => FED.includes(seen.doing))) start('envy', undefined, { ...spot, heading: Math.atan2(grudge.x - spot.x, grudge.z - spot.z) });
        grudge = null;
      }
      if (!action && !touched) {
        wait -= dt;
        if (wait <= 0) {
          const name = pick();
          const { hide } = pen.stands;
          const beds = name === 'sleep' ? [...(hide && !taken(hide) ? [hide] : []), ...freeSeats().filter(({ y }) => y === pen.decks.at(-1)?.y).slice(0, 1)] : [];
          start(name, undefined, beds.length && random() < 0.65 ? beds[Math.floor(random() * beds.length)] : undefined);
        }
      }

      // The toy is gone, or it is another one.
      if ((action?.name === 'follow' && !(toy?.kind === 'stalk' && toy.left > 0)) || (action?.name === 'fetch' && toy?.kind !== 'ball')) stopping = true;
      const chase = !stopping && (action?.name === 'follow' || action?.name === 'fetch') ? pursue(dt) : null;
      const straight = chase && !action!.path.length ? { ...chase, off: Math.abs(angle(place.heading, chase.way)) } : null;
      if (toy?.kind === 'stalk') {
        const near = straight && straight.off < 0.45 && Math.abs(straight.go) < (nibble > HOLD ? 0.7 : 0.3) && toy.at.y < HIGHEST + 0.15;
        nibble = near ? nibble + dt : 0;
        if (nibble > HOLD) toy.left = Math.max(0, toy.left - NIBBLE * dt);
        // That was good.
        if (nibble > HOLD && !toy.left) after = 'treated';
      } else nibble = 0;
      if (toy?.kind === 'ball' && chase) {
        const { at } = toy;
        const before = ball.struck;
        ball.struck += dt;
        if (ball.mine && straight && straight.go < (ball.since > 3 ? 0.8 : 0.25) && straight.off < 0.35 && before > NUDGE.length + 0.4 && at.y < 1.1) ball.struck = 0;
        else if (before < NUDGE.hit && ball.struck >= NUDGE.hit && chase.go < 1) {
          // Off it goes, more or less the way it is facing.
          const way = place.heading + Math.max(-0.5, Math.min(0.5, angle(place.heading, ball.way)));
          const speed = between(3.6, 6.4);
          Object.assign(at, { vx: Math.sin(way) * speed, vy: between(1.4, 3.4), vz: Math.cos(way) * speed });
          ball.mine = false;
        }
      }
      if (action?.name === 'balance') oranges.landed += dt;

      let frame: Frame = {};
      let meal: Meal | null = null;
      /** How much it holds of the long blade of grass that they pull at. */
      let blade = 0;
      let weight = 0;
      let asleep = 0;
      if (action?.food) {
        const now = eating(action.t, action.food);
        [frame, meal] = [now.frame, now.meal];
        weight = smoothstep(0, 0.5, action.length - action.t);
      } else if (action) {
        const { name, t, length } = action;
        frame = MOVES[name as Behavior]({ ...action, t: name === 'tug' ? t : Math.max(0, t) });
        if (name === 'follow' && toy) frame = reaching(t, toy.at.y, straight ? 1 - smoothstep(0.35, 1.1, Math.abs(straight.go)) : 0, nibble > HOLD);
        if (name === 'fetch') frame = nudging(t, ball.struck, chase !== null && !ball.mine, chase?.go ?? 0);
        if (name === 'balance') frame = balancing(t, oranges.count, oranges.landed);
        // Sleep sinks in slowly and hands over to waking; jumps and waking start and end by themselves.
        if (name === 'sleep') [weight, asleep] = [smoothstep(0, 0.8, t), smoothstep(YAWNED, YAWNED + DROP_OFF, t)];
        else if (name === 'wake' || name === 'popcorn' || name === 'uia' || name === 'flip') weight = 1;
        // A fright takes no time at all.
        else weight = (name === 'tug' ? smoothstep(0, 0.4, t + TUG.wait) : smoothstep(0, name === 'freeze' ? 0.16 : 0.5, t)) * smoothstep(0, 0.5, length - t);
        if (name === 'wake') asleep = action.size * (1 - smoothstep(0, 0.9, t));
        if (name === 'tuft' && tuft && !stopping) {
          tuft.left = tuftLeft(t);
          const { f } = nibbling(t);
          // What it has bitten off hangs out of its mouth, until that is gone too.
          meal = { kind: 'grass', reach: 1, left: tuft.left < 1 && f > 0.24 ? 0.7 * (1 - smoothstep(0.3, 0.85, f)) : 0, tuft: { ...tuft } };
        }
        if (name === 'tug' && prize && !stopping) {
          const mouthful = arrived && t < TUG.stare;
          if (mouthful && (t + TUG.wait) % TUG.bite < 0.4 * TUG.bite) prize.left = Math.max(t < 0 ? 0.5 : 0.12, prize.left - 0.8 * dt);
          else if (t >= TUG.stare) prize.left = 0;
          // Only one of them draws it.
          meal = { kind: 'grass', reach: 1, left: mouthful && prize.left < 1 ? 0.6 : 0, ...(action.side > 0 && { tuft: { ...prize } }) };
          blade = t > TUG.stare - 0.15 && (action.side > 0 || t < TUG.snap) ? 1 : 0;
        }
        if (name === 'carry' && !stopping) {
          blade = 1 - smoothstep(0.5, length - 0.8, t);
          meal = { kind: 'grass', reach: 1, left: arrived ? 0.5 * blade : 0 };
        }
        // The stalk itself is drawn as the user holds it.
        if (name === 'follow' && nibble > HOLD) meal = { kind: 'grass', reach: 1, left: 0.001 };
        if (name === 'graze' || name === 'hay') meal = { kind: name === 'hay' ? 'hay' : 'grass', reach: 1, left: arrived ? stalkLeft(t) * level : 0 };
      }
      weight *= level;
      if (leaf) meal = { kind: 'lettuce', reach: 0, left: 1, ...(action?.food && meal), at: leaf.at };

      // The ramps are too narrow to pass each other. It only sets off when nobody is coming the
      // other way, and stays behind whoever is going the same way.
      const storey = pen.levelOf(place);
      const path = action && !stopping ? action.path : [];
      const ramp = path.findIndex((step) => step.ramp !== undefined);
      const way = ramp < 0 ? 0 : Math.sign((path[ramp].y ?? 0) - place.y);
      const lining = way !== 0 && (storey > 0 || Math.hypot((path[ramp - 1] ?? place).x - place.x, (path[ramp - 1] ?? place).z - place.z) < 4.6);
      const held = lining && mates.some(({ seen }) => {
        const [dx, dz] = [seen.place.x - place.x, seen.place.z - place.z];
        if (!seen.climbing || (seen.climbing !== way && climbing === way)) return false;
        // Once it is on its way itself, only one in front of it is in the way.
        const ahead = climbing !== way || dx * (path[0].x - place.x) + dz * (path[0].z - place.z) > 0;
        return seen.climbing !== way || (Math.hypot(dx, dz) < QUEUE && ahead);
      });
      if (lining && !held) climbing = way;
      else if (storey === 0 || (seated() && !lining)) climbing = 0;

      // Where it wants to go, and how: walking, running or only turning on the spot.
      const want = { walk: 0, run: 0, along: 1 };
      let left: number | null = null;
      const heading = place.heading;
      let aim: number | null = null;
      if (action && !stopping) {
        const [next] = action.path;
        if (next) {
          const away = Math.hypot(next.x - place.x, next.z - place.z);
          const rest = action.path.reduce((sum, spot, i, all) => (i ? sum + Math.hypot(spot.x - all[i - 1].x, spot.z - all[i - 1].z) : away), 0);
          const last = action.path.length === 1;
          left = rest;
          aim = Math.atan2(next.x - place.x, next.z - place.z);
          // They will not wait to be greeted.
          if (action.name === 'greet' && mates.some(({ seen }) => seen.moving)) stopping = true;
          // Laps are joined at full speed.
          const off = Math.abs(angle(heading, aim));
          // It turns round before it sets off, and slows down for a sharp corner.
          if (action.hurry && (rest > SLOW_DOWN || action.name === 'run') && (off < 1 || running > 0.3)) want.run = climbing ? (off < 0.6 ? SCRAMBLE : 0.2) : off < 1 ? 1 : 0.4;
          else {
            want.walk = last ? Math.min(1, 0.25 + 2 * away) : 1;
            if (off > 0.6) want.along = 0.15;
          }
          // Nor does it step out right in front of somebody who comes running past. It does not wait for long, as that one may be waiting for it.
          const passing = action.name !== 'come' && action.name !== 'run' && gait + running < 0.05 && mates.some(({ seen }) => seen.moving && seen.doing === 'run' && Math.hypot(seen.place.x - place.x, seen.place.z - place.z) < (trek.since < 1.5 ? 3.5 : 2.2));
          if (held || passing) [want.walk, want.run, aim] = [0, 0, null];
          // At a ramp it does not go back to where it should have lined up.
          const [after] = action.path.slice(1);
          const past = climbing && after?.ramp !== undefined && away < 0.9 && (place.x - next.x) * (after.x - next.x) + (place.z - next.z) * (after.z - next.z) > 0;
          if (past || away < (last && !want.run ? 0.1 : climbing ? 0.3 : want.run ? 0.9 : 0.4)) {
            action.path.shift();
          }
        } else if (action.face !== undefined) {
          aim = action.face;
          if (Math.abs(angle(heading, aim)) < 0.06) action.face = undefined;
        } else if (action.name === 'run') {
          aim = around(action.side);
          want.run = Math.abs(angle(heading, aim)) < 0.8 ? 1 : 0.5;
        } else if (action.name === 'train' && action.patience <= 0) {
          aim = around(circuit);
          const engine = mates.find(({ seen }) => seen.doing === 'train' && action!.side < 0);
          const gap = engine ? pen.alongTrack(place, circuit, [{ turn: Math.atan2(engine.seen.place.x, engine.seen.place.z) }]) : TRAIN.gap;
          want.run = Math.max(0, Math.min(1, TRAIN.speed + 0.5 * (gap - TRAIN.gap)));
          // It takes a run at the logs.
          if (pen.logs.length && pen.alongTrack(place, circuit, pen.logs) < 4.6 && gap > 2.6) want.run = 1;
        } else if (straight) {
          aim = straight.way;
          if (straight.off < 0.9 && ball.struck > NUDGE.length) {
            if (straight.go > (running > 0.3 ? 0.7 : 1.6)) want.run = straight.go > 2.4 ? 1 : 0.5;
            else if (Math.abs(straight.go) > 0.08) want.walk = Math.max(-0.7, Math.min(1, 1.6 * straight.go));
            // Not into anything, though it may put its nose over a log.
            const next = { x: place.x + Math.sin(heading) * 0.3 * Math.sign(straight.go), z: place.z + Math.cos(heading) * 0.3 * Math.sign(straight.go) };
            const room = pen.freeSpot(next);
            if (storey === 0 && Math.hypot(room.x - next.x, room.z - next.z) > 0.6) [want.walk, want.run] = [0, 0];
          }
        } else if (action.food && action.food !== 'lettuce' && action.t < ARRIVE + MEALS[action.food].inspect) {
          // Not quite head on, so that the food shows from the side.
          aim = viewer - 0.65;
        }
      }
      const ahead = !leap && running > 0.8 ? pen.logAhead(place) : null;
      const lapping = action?.name === 'run' && action.path.length === 0;
      const room = (ahead ? ahead.away : lapping ? pen.alongTrack(place, action!.side, pen.logs) : Infinity) - TAKEOFF;
      if (ahead && room < 2 && want.run) aim = ahead.heading;
      if (leap) [aim, want.run, want.walk] = [null, 1, 0];
      // Makes way for the others: round a slow one, keeping to its right, and not onto the heels of a runner.
      let dodging = false;
      if (aim !== null && (want.run || want.walk > 0) && want.along === 1 && storey === 0) {
        for (const { seen } of mates) {
          if ((seen.place.y ?? 0) > 0.5 || (action?.name === 'train' && seen.doing === 'train')) continue;
          const [dx, dz] = [seen.place.x - place.x, seen.place.z - place.z];
          const [ahead, beside] = [dx * Math.sin(aim) + dz * Math.cos(aim), dx * Math.cos(aim) - dz * Math.sin(aim)];
          const goal = action?.path.length === 1 ? Math.hypot(action.path[0].x - place.x, action.path[0].z - place.z) : straight ? straight.go : Infinity;
          // Lets one that is running its laps go by before it joins in.
          if (action?.name === 'run' && action.path.length && seen.doing === 'run' && seen.ready && Math.hypot(dx, dz) < 4.5) want.run = Math.min(want.run, 0.4);
          if (ahead < 0 || ahead > (want.run ? 4.5 : 3) || Math.abs(beside) > 2 || goal < ahead - 0.6) continue;
          if (want.run && seen.doing === 'run' && seen.moving && Math.cos(seen.place.heading - heading) > 0.3) want.run = ahead < 3.6 ? 0.7 : want.run;
          else {
            aim -= (Math.sign(beside + 0.3) || 1) * Math.min(1.1, Math.atan2(2 - Math.abs(beside), Math.max(0.8, ahead - 0.9)));
            dodging = true;
          }
        }
      }
      if (aim !== null) {
        const off = angle(heading, aim);
        const speed = want.run ? Math.min(12 * Math.abs(off), RUN_TURN_SPEED) : Math.min(8 * Math.abs(off), TURN_SPEED);
        place.heading += Math.sign(off) * Math.min(Math.abs(off), speed * dt);
        if (!want.run && !want.walk) [want.walk, want.along] = [Math.min(1, Math.abs(off) * 3), 0];
      }

      const follow = 1 - Math.exp(-10 * dt);
      const settle = (value: number, target: number) => (target === 0 && Math.abs(value) < 0.001 ? 0 : value + (target - value) * follow);
      gait = settle(gait, want.walk * WALK.reach);
      running = settle(running, want.run);
      along = settle(along, want.along);
      const pace = Math.abs(gait);
      // A paw on the floor moves back exactly as fast as the body moves on.
      const speed = (WALK.speed * gait * along) / WALK.reach + RUN_SPEED * running;
      place.x += Math.sin(place.heading) * speed * dt;
      place.z += Math.cos(place.heading) * speed * dt;
      // Backwards it is the same steps in reverse.
      stride += ((gait < 0 ? -1 : 1) * dt * WALK.speed) / (STRIDE * WALK.reach);
      if (action?.name === 'tug' && action.side < 0 && !stopping && action.t > TUG.snap && action.t < TUG.rolled) {
        const thrown = (TUG.thrown * dt) / (TUG.rolled - TUG.snap);
        place.x -= Math.sin(place.heading) * thrown;
        place.z -= Math.cos(place.heading) * thrown;
      }

      // Nobody walks through anybody else. One that stays put stays put, and the other one slides past.
      const going = Math.abs(speed) > 0.05;
      for (const { seen } of mates) {
        const { wide, x, z } = gapBetween(place, seen.place);
        if (wide >= BODY || (!going && seen.moving)) continue;
        // It is a gentle shove, but as it turns round on the spot its rump comes in faster than that.
        const push = Math.max(Math.min(BODY - wide, (going ? 1 + 1.7 * Math.abs(speed) : 0.6) * dt) * (seen.moving === going ? 0.5 : 1), Math.min(BODY - 0.3 - wide, 4 * dt));
        place.x += x * push;
        place.z += z * push;
        dodging = true;
      }
      const goal = action?.path.at(-1);
      const indoors = pen.inHouse(place) || (goal && pen.inHouse(goal) && Math.hypot(goal.x - place.x, goal.z - place.z) < 4);
      if (storey > 0 || indoors) leaving = true;
      if (storey > 0 || path[0]?.ramp !== undefined) {
        const safe = pen.footing(place, path[0]?.ramp);
        // Down on the ground it lines up with the ramp, unless somebody is in the way.
        const ease = storey > 0 ? 1 - Math.exp(-14 * dt) : dodging ? 0 : 1 - Math.exp(-4 * dt);
        place.x += (safe.x - place.x) * ease;
        place.z += (safe.z - place.z) * ease;
      } else if (!indoors) {
        const free = pen.freeSpot(place, pen.walls);
        // It may brush past things in a bend, but never goes further into them than `TIGHT`.
        const far = Math.hypot(free.x - place.x, free.z - place.z);
        const ease = Math.max(dodging && !leap ? 1 - Math.exp(-16 * dt) : 0, 1 - TIGHT / Math.max(TIGHT, far));
        leaving &&= far > TIGHT;
        if (!leaving) {
          place.x += (free.x - place.x) * ease;
          place.z += (free.z - place.z) * ease;
        }
      }
      place.y = pen.floorAt(place);
      // The slope under it, from its hind feet to its front feet.
      const [behind, before] = [-0.8, 0.8].map((off) => pen.floorAt({ x: place.x + Math.sin(place.heading) * off, z: place.z + Math.cos(place.heading) * off, y: place.y }));
      tilt += (Math.atan2(before - behind, 1.6) - tilt) * follow;
      if (Math.abs(tilt) < 0.001) tilt = 0;
      height = Math.max(place.y, (behind + before) / 2) + (height - Math.max(place.y, (behind + before) / 2)) * Math.exp(-20 * dt);
      if (height < 0.001) height = 0;

      // Gives up when it does not get on, but looks for another way to its food, or waits its turn.
      if (left === null || left < trek.left - 0.3 || (held && action && (action.name === 'come' || RESOLVED.includes(action.name)))) [trek.left, trek.since] = [left ?? Infinity, 0];
      else trek.since += dt;
      if (action && goal && trek.since > 0.8 && !RESOLVED.includes(action.name) && taken(goal) && Math.hypot(goal.x - place.x, goal.z - place.z) < 1.7) {
        // As near as the others will let it.
        action.path = [];
      } else if (action && goal && trek.since > 2) {
        if (trek.tries > (RESOLVED.includes(action.name) ? 5 : 0) && action.name !== 'come') stopping = true;
        else action.path = wayTo(goal, action.hurry);
        trek = { left: Infinity, since: 0, tries: trek.tries + 1 };
      }

      // Bounding along, and jumping whatever is in the way.
      const bounds = (dt * RUN_SPEED) / BOUND_LENGTH;
      if (leap) {
        leap.t += dt;
        bound = AIRBORNE.from + (AIRBORNE.to - AIRBORNE.from) * Math.min(1, leap.t / leap.length) + leap.slip * Math.exp(-14 * leap.t);
        if (leap.t >= leap.length) leap = null;
      } else {
        // It lengthens or shortens its bounds so that its hind feet push off just before the log.
        const until = (AIRBORNE.from - bound + 2) % 1;
        const left = room / BOUND_LENGTH;
        const rate = room < 6 ? Math.min(1.4, Math.max(0.7, (until + Math.max(0, Math.round(left - until))) / Math.max(left, 0.01))) : 1;
        const last = bound;
        bound = (bound + bounds * rate) % 1;
        const gathered = last < BOUNDING.hind.lands && bound >= BOUNDING.hind.lands;
        if (ahead && room < BOUND_LENGTH / 2) planned = { t: 0, length: (TAKEOFF + LANDING) / RUN_SPEED, height: 0.75, twist: 0, slip: 0 };
        else if (gathered && lapping && running > 0.95 && pen.alongTrack(place, action!.side, pen.obstacles) > 6 && random() < 0.35) {
          // Jumps for no reason other than joy.
          planned = { t: 0, length: 0.55, height: 0.5, twist: random() < 0.5 ? -0.55 : 0.55, slip: 0 };
        } else if (running < 0.8) planned = null;
        if (planned && (ahead ? room < speed * dt : last < AIRBORNE.from && bound >= AIRBORNE.from)) {
          [leap, planned] = [planned, null];
          leap.slip = ((bound - AIRBORNE.from + 1.5) % 1) - 0.5;
        }
      }
      // Chest up while the hind feet push, level at the top, and rump up to land on its front feet.
      const flown = leap ? leap.t / leap.length : 0;
      if (leap) tip = 0.05 + 0.4 * Math.cos(Math.PI * flown);
      else tip += ((planned ? 0.45 * smoothstep(BOUNDING.hind.lands, AIRBORNE.from, bound) : 0) - tip) * (1 - Math.exp(-(planned ? 25 : 9) * dt));
      if (Math.abs(tip) < 0.001) tip = 0;
      // The body curves into a turn.
      if (dt > 0) bend += ((0.1 * (place.heading - heading)) / dt - bend) * (1 - Math.exp(-6 * dt));

      const pose: Pose = { ...REST_POSE };
      for (const key of Object.keys(pose) as (keyof Pose)[]) pose[key] = (frame[key] ?? 0) * weight;
      // Whole turns are behind it: it does not unwind them when it stops.
      for (const key of ['turn', 'flip'] as const) {
        if (level === 1) wound[key] = Math.PI * 2 * Math.round((frame[key] ?? 0) / (Math.PI * 2));
        pose[key] -= wound[key] * weight;
      }

      // Always there underneath: breathing, a wandering gaze and the odd flick of an ear.
      breathing += dt * Math.PI * 2 * (0.9 - 0.55 * asleep);
      pose.breath += (0.5 - 0.5 * Math.cos(breathing)) * (0.4 + 0.6 * asleep);
      gaze.next -= dt;
      if (gaze.next <= 0) {
        gaze.next = between(1.2, 4);
        gaze.toYaw = between(-0.12, 0.12);
        gaze.toPitch = between(-0.05, 0.04);
      }
      const ease = 1 - Math.exp(-3 * dt);
      gaze.yaw += (gaze.toYaw - gaze.yaw) * ease;
      gaze.pitch += (gaze.toPitch - gaze.pitch) * ease;
      pose.headYaw += gaze.yaw * (1 - asleep);
      pose.headPitch += gaze.pitch * (1 - asleep);
      flick.next -= dt;
      if (flick.next <= 0) {
        flick.next = between(2.5, 8);
        flick.t = 0;
        flick.ear = random() < 0.5 ? 'earLeft' : 'earRight';
      }
      flick.t += dt;
      pose[flick.ear] += 0.3 * bump(flick.t, 0, 0.22);
      pose.gaitSin += pace * Math.sin(stride);
      pose.gaitCos += pace * Math.cos(stride);
      // The body rises and sinks over its feet, which stay on the floor.
      pose.stand += pace * (1 + 0.12 * Math.abs(Math.cos(stride))) + running;
      pose.long += pace + 0.5 * running;
      const phase = bound * Math.PI * 2;
      pose.boundSin += running * Math.sin(phase);
      pose.boundCos += running * Math.cos(phase);
      pose.bend += bend;
      if (leap) {
        pose.hop += 4 * leap.height * flown * (1 - flown);
        pose.fly += smoothstep(0, 0.25, flown) * (1 - smoothstep(0.7, 1, flown));
        pose.turn += leap.twist * Math.sin(Math.PI * 2 * flown);
      }
      pose.pitch += tip;
      // The nose is busy on a walk. On a run the ears lie back and flop as it lands.
      pose.headPitch += 0.06 * pace - 0.05 * running;
      pose.nose += 0.7 * pace * wave(time, 6);
      pose.earLeft += running * (0.2 + 0.2 * Math.sin(phase));
      pose.earRight += running * (0.2 + 0.2 * Math.sin(phase));
      pose.wiggle += 0.05 * pace * Math.sin(stride);

      const name = action?.name ?? '';
      /** The dance, fight or game it is in the middle of, for how long already, and how far the picture zooms in on it. */
      const show: Show | null = (isMeme(name) || name === 'fight' || name === 'tug' || (name === 'train' && action!.patience <= 0)) && action!.t > 0 && !stopping ? name : null;
      const lunge = (frame.lunge ?? 0) * weight;
      return {
        name, pose, blink: (frame.blink ?? 0) * weight, meal, show, blade,
        /** Pulls the train, and how long it has been seeing stars. */
        engine: show === 'train' && action!.side > 0,
        dizzy: show === 'tug' && action!.side < 0 ? action!.t - TUG.rolled : -1,
        place: { x: place.x + Math.sin(place.heading) * lunge, y: height, z: place.z + Math.cos(place.heading) * lunge, heading: place.heading, tilt },
        shown: show ? action!.t : 0,
        punch: show ? zoomOf(show, action!.t) : 0,
      };
    },
  };
}
