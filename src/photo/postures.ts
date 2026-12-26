import type { Look } from '../character/eyes';
import type { Pose } from '../character/rig';

/** How one of them stands: its pose, its eyes, and where it is from the middle of the picture. */
export interface Stance {
  pose: Partial<Pose>;
  eyes?: Partial<Look>;
  /** How far its body is turned away from the camera, in radians: beyond 0 it faces to the right in the picture. */
  turn: number;
  /** Where it is as the camera sees it: to the right, and nearer. Two of them who would overlap are moved apart. */
  right?: number;
  near?: number;
  /** How fast the air rushes past, for what flutters. */
  wind?: number;
}

export interface Posture {
  title: string;
  group: 'Cute' | 'Funny' | 'Both of them';
  /** The one that is chosen, and the other one if the posture takes two. */
  stances: [Stance] | [Stance, Stance];
  /** How wide the lens is, in degrees, if it has to be a special one: the nearer, the bigger the nose. */
  lens?: number;
}

/** Everything it can do for the camera. */
export const POSTURES = {
  look: { title: 'Look at me', group: 'Cute', stances: [{ turn: 0.5, pose: { headYaw: -0.5, stand: 0.15, earLeft: -0.2, earRight: -0.2 } }] },
  tilt: { title: 'Head tilt', group: 'Cute', stances: [{ turn: 0.3, pose: { headYaw: -0.3, headRoll: 0.42, stand: 0.15, earLeft: -0.3, earRight: 0.1 } }] },
  wink: { title: 'Wink', group: 'Cute', stances: [{ turn: 0.35, pose: { headYaw: -0.35, headRoll: -0.16, headPitch: -0.06, stand: 0.15, gape: 0.16 }, eyes: { left: 1 } }] },
  shy: { title: 'Shy', group: 'Cute', stances: [{ turn: 0.85, pose: { headYaw: 0.05, headPitch: 0.24, headRoll: 0.16, pawLiftRight: 1, earLeft: 0.4, earRight: 0.4, stand: -0.1 }, eyes: { left: 0.4, right: 0.3, gaze: -0.75 } }] },
  beg: { title: 'Begging', group: 'Cute', stances: [{ turn: 0.3, pose: { rear: 1.12, hop: 0.05, headYaw: -0.3, headPitch: -0.12, earLeft: -0.2, earRight: -0.2 }, eyes: { wide: 0.5 } }] },
  stretch: { title: 'Stretch', group: 'Cute', stances: [{ turn: 0.95, pose: { stretch: 1, long: 0.7, stand: 0.7, squash: -0.4, headPitch: -0.3, headYaw: -0.25, gape: 0.35 }, eyes: { left: 0.8, right: 0.8 } }] },
  loaf: { title: 'Loaf', group: 'Cute', stances: [{ turn: 0.75, pose: { stand: -0.35, squash: 0.7, headYaw: -0.4, headPitch: 0.04, earLeft: 0.15, earRight: 0.15 }, eyes: { left: 0.6, right: 0.6 } }] },
  sleepy: { title: 'Sleepy', group: 'Cute', stances: [{ turn: 0.45, pose: { stand: -0.5, squash: 0.6, stretch: 0.45, headYaw: -0.25, headPitch: 0.12, headRoll: 0.16, earLeft: 0.3, earRight: 0.3 }, eyes: { left: 0.72, right: 1 } }] },

  yawn: { title: 'Big yawn', group: 'Funny', stances: [{ turn: 0.4, pose: { gape: 1, headPitch: -0.36, headYaw: -0.25, stand: 0.1, earLeft: 0.2, earRight: 0.2 }, eyes: { left: 1, right: 1 } }] },
  blep: { title: 'Blep', group: 'Funny', stances: [{ turn: 0.3, pose: { gape: 0.16, tongue: 1, headYaw: -0.3, headRoll: 0.2, stand: 0.15 }, eyes: { wide: 0.4 } }] },
  grin: { title: 'Cheesy grin', group: 'Funny', stances: [{ turn: 0.25, pose: { gape: 0.42, nose: 1, headYaw: -0.25, headPitch: -0.12, stand: 0.15, earLeft: -0.2, earRight: -0.2 }, eyes: { left: 0.45, right: 0.45 } }] },
  scream: { title: 'AAAA!', group: 'Funny', stances: [{ turn: 0.2, pose: { gape: 1, tongue: 0.5, headPitch: -0.42, headYaw: -0.15, stand: 0.9, squash: -0.6, pawLift: 1, earLeft: -0.5, earRight: -0.5 }, eyes: { wide: 1 } }] },
  side: { title: 'Side-eye', group: 'Funny', stances: [{ turn: 0.55, pose: { headYaw: -0.05, headPitch: 0.02, stand: 0.05, earLeft: 0.1, earRight: 0.1 }, eyes: { left: 0.22, right: 0.22, gaze: -1 } }] },
  judge: { title: 'Judging you', group: 'Funny', stances: [{ turn: 0.2, pose: { stand: 1, long: 0.1, headPitch: -0.34, headYaw: -0.12, headRoll: 0.06, earLeft: 0.15, earRight: 0.15 }, eyes: { left: 0.68, right: 0.68 } }] },
  nose: { title: 'Nose cam', group: 'Funny', lens: 74, stances: [{ turn: 0, pose: { headPitch: 0.1, stand: 0.2, stretch: 0.3, nose: 1 }, eyes: { wide: 0.6 } }] },
  hero: { title: 'Superhero', group: 'Funny', stances: [{ turn: 1.05, wind: 4.8, pose: { hop: 0.6, fly: 1, long: 1, stretch: 0.7, pitch: 0.2, stand: 0.4, headYaw: -0.35, headPitch: -0.05, earLeft: 0.5, earRight: 0.5 }, eyes: { left: 0.2, right: 0.2 } }] },
  pancake: { title: 'Pancake', group: 'Funny', stances: [{ turn: 0.9, pose: { flop: 1, stand: -0.6, stretch: 0.6, squash: 1, headYaw: -0.3, headPitch: 0.12, earLeft: 0.4, earRight: 0.4 }, eyes: { left: 0.5, right: 0.5 } }] },
  dead: { title: 'Play dead', group: 'Funny', stances: [{ turn: Math.PI - 0.75, pose: { flip: Math.PI, hop: -0.03, stand: 0.5, gape: 0.4, tongue: 1, headRoll: 0.2 }, eyes: { left: 1, right: 1 } }] },
  butt: { title: 'Butt first', group: 'Funny', stances: [{ turn: Math.PI - 0.7, pose: { bend: -0.65, headYaw: -1.05, stand: 0.7, pitch: -0.1, headPitch: -0.06 }, eyes: { gaze: -0.6 } }] },
  popcorn: { title: 'Popcorn', group: 'Funny', stances: [{ turn: 0.85, pose: { hop: 0.75, fly: 0.75, pitch: 0.25, squash: -0.8, wiggle: 0.22, headYaw: -0.5, headRoll: 0.25, gape: 0.25, earLeft: -0.6, earRight: -0.6 }, eyes: { wide: 0.7 } }] },

  cheek: {
    title: 'Cheek to cheek', group: 'Both of them',
    stances: [
      { turn: 0.5, right: -0.3, pose: { headYaw: -0.26, headRoll: 0.24, stand: 0.1 }, eyes: { left: 0.55, right: 0.3 } },
      { turn: -0.5, right: 0.3, pose: { headYaw: 0.26, headRoll: -0.24, stand: 0.1 }, eyes: { left: 0.3, right: 0.55 } },
    ],
  },
  backs: {
    title: 'Back to back', group: 'Both of them',
    stances: [
      { turn: -1.25, right: -0.6, pose: { rear: 1.4, hop: 0.05, headYaw: 0.6, headPitch: 0.1 }, eyes: { left: 0.3, right: 0.3 } },
      { turn: 1.25, right: 0.6, pose: { rear: 1.4, hop: 0.05, headYaw: -0.6, headPitch: 0.1 }, eyes: { left: 0.3, right: 0.3 } },
    ],
  },
  bomb: {
    title: 'Photobomb', group: 'Both of them',
    stances: [
      { turn: 0.3, pose: { headYaw: -0.3, stand: 0.1 } },
      { turn: -0.15, right: 0.95, near: -1.5, pose: { rear: 1.15, hop: 0.05, gape: 0.7, tongue: 1, headRoll: -0.35, pawLift: 1, earLeft: -0.4, earRight: -0.4 }, eyes: { wide: 1 } },
    ],
  },
} as const satisfies Record<string, Posture>;
export type PostureName = keyof typeof POSTURES;
