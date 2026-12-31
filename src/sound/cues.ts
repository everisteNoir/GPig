import type { Meal } from '../behavior/behavior';
import { BOUNDING, type Pose } from '../character/rig';
import type { Region } from '../interaction/regions';

export type Sound = 'snap' | 'wheek' | 'squeak' | 'crunch' | 'munch' | 'sprout' | 'rip' | 'sniff' | 'step' | 'shutter' | 'bounce' | 'plop';

export interface Cue {
  sound: Sound;
  /** From 0 to 1. */
  volume: number;
  /** How high its voice is; 1 is as recorded. */
  pitch?: number;
}

export interface Moment {
  behavior: string;
  pose: Pose;
  meal: Meal | null;
  /** Where the user's hand is. */
  region?: Region;
}

/** Seconds from the snap of the lettuce to its answer: it has to hear it first. */
const HEARS_AFTER = 0.35;

const CONTENT: Region[] = ['head', 'cheek', 'back'];

/** Which feet came down last. It changes at every footfall. */
function footing({ gaitSin, gaitCos, boundSin, boundCos }: Pose): { feet: string; volume: number } | null {
  const bounding = Math.hypot(boundSin, boundCos);
  if (bounding > 0.3) {
    const time = (Math.atan2(boundSin, boundCos) / (Math.PI * 2) + 1) % 1;
    return { feet: time > BOUNDING.hind.lands && time < BOUNDING.front.lands ? 'hind' : 'front', volume: bounding };
  }
  const walking = Math.hypot(gaitSin, gaitCos);
  return walking > 0.2 ? { feet: gaitCos > 0 ? 'one pair' : 'the other', volume: 0.5 * walking } : null;
}

/** Watches a guinea pig from frame to frame and tells which sounds it makes. One that is `slow` answers that many seconds later. */
export function createCues(slow = 0) {
  let before: Moment | null = null;
  let purr = 0;
  let tearing = false;
  /** Seconds until it whistles for the lettuce it has heard. */
  let whistle = Infinity;

  return (dt: number, now: Moment): { cues: Cue[]; purr: number } => {
    const cues: Cue[] = [];
    const held = (meal?: Meal | null) => (meal && meal.kind !== 'grass' && meal.kind !== 'hay' ? meal.kind : null);
    if (held(now.meal) === 'lettuce' && held(before?.meal) !== 'lettuce') cues.push({ sound: 'snap', volume: 1 });
    // Whistles for its food.
    else if (held(now.meal) && !held(before?.meal)) cues.push({ sound: 'wheek', volume: 1 });
    // Up comes some grass, and off comes a mouthful of it.
    const [grew, grows] = [before?.meal?.tuft, now.meal?.tuft];
    if (grows && !grew) cues.push({ sound: 'sprout', volume: 1 });
    const torn = grows !== undefined && grew !== undefined && grows.left < grew.left;
    if (torn && !tearing) cues.push({ sound: 'rip', volume: 1 });
    tearing = torn;
    // It has seen something good, or heard it.
    if ((now.behavior === 'perk' || now.behavior === 'follow') && before?.behavior !== now.behavior) whistle = HEARS_AFTER + slow;
    whistle -= dt;
    if (whistle <= 0) {
      whistle = Infinity;
      cues.push({ sound: 'wheek', volume: 1 });
    }
    if (before) {
      const last = before;
      const rises = (key: keyof Pose, level: number) => last.pose[key] <= level && now.pose[key] > level;
      // Squeaks when it jumps for joy or is tickled, and comes down with a thud.
      if (rises('hop', 0.12) && now.behavior === 'popcorn') cues.push({ sound: 'squeak', volume: 1 });
      // Complains with every stamp of its foot.
      if (now.behavior === 'envy' && rises('pawLift', 0.5)) cues.push({ sound: 'squeak', volume: 0.8 });
      if (last.pose.hop > 0 && now.pose.hop <= 0) cues.push({ sound: 'step', volume: 1 });
      if (now.region === 'belly' && last.region !== 'belly') cues.push({ sound: 'squeak', volume: 0.7 });
      // While it whistles its mouth moves too, but the lettuce is still far away.
      if (now.meal && now.meal.left > 0 && now.behavior !== 'perk' && rises('chew', 0.3)) cues.push(held(now.meal) ? { sound: 'crunch', volume: 1 } : { sound: 'munch', volume: now.meal.tuft ? 1 : 0.6 });
      // Licking at the water bottle.
      if (now.behavior === 'drink' && rises('chew', 0.3)) cues.push({ sound: 'sniff', volume: 0.7 });
      if (rises('nose', 0.75)) cues.push({ sound: 'sniff', volume: 1 });
      const [was, is] = [footing(last.pose), footing(now.pose)];
      if (was && is && was.feet !== is.feet) cues.push({ sound: 'step', volume: is.volume });
    }
    before = { ...now, pose: { ...now.pose } };
    const target = now.region && CONTENT.includes(now.region) ? 1 : now.behavior === 'strut' ? 1 : now.behavior === 'relax' || now.behavior === 'flop' ? 0.5 : 0;
    purr += (target - purr) * (1 - Math.exp(-1.8 * dt));
    return { cues, purr };
  };
}
