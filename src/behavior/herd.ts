import { createBehavior, type Food } from './behavior';
import { MEMES, type Meme } from './memes';
import type { Pen, Spot, Stand } from './pen';
import { TRAIN, TUG, type Toy } from './play';

const TREATS: Food[] = ['carrot', 'strawberry'];
/** Two dancers need this much room. */
const APART = 3.7;
/** What they are doing when they might as well play. */
const AT_LEISURE = ['', 'wander', 'look', 'sniff', 'graze', 'shuffle', 'groom', 'wash', 'stretch', 'greet', 'run'];
/** Seconds between one game of their own accord and the next. */
const GAMES: [number, number] = [100, 220];
/** Seconds that both of them hold the same stalk before they start to pull. */
const SHARED = 0.45;
/** A jealous one stands a bit behind the one that eats, so that the viewer sees its face. */
const BEHIND = 0.65;

/** Guinea pigs need company. Everything the user does for one of them, all of them want to be part of. */
export function createHerd(pen: Pen, count: number, random: () => number = Math.random) {
  /** They start out next to each other. */
  const members = Array.from({ length: count }, (_, i) => createBehavior(pen, random, (where) => (i ? where.beside(where.home, 0, 2.3 * i) : where.home)));
  members.forEach((one) => one.meet(members.filter((other) => other !== one)));
  let idle = GAMES[0];
  let toy: Toy | null = null;
  let shared = 0;
  const far = (a: Spot, b: Spot) => Math.hypot(a.x - b.x, a.z - b.z);

  /** A tuft of grass comes up between them, near `at`, and each wants it for itself. The viewer sees them from the side. */
  function tug(viewer: number, at: Spot) {
    const { x, z, heading } = pen.lane(at, viewer + Math.PI / 2, TUG.reach + 0.7);
    const grass = { x, z, left: 1 };
    const ends = [1, -1].map((side): Stand => ({ x: x - Math.sin(heading) * TUG.reach * side, z: z - Math.cos(heading) * TUG.reach * side, heading: side > 0 ? heading : heading + Math.PI }));
    // Each comes from the side it is on.
    const [a, b] = members.map(({ seen }) => seen.place);
    if (far(a, ends[1]) + far(b, ends[0]) < far(a, ends[0]) + far(b, ends[1])) ends.reverse();
    const winner = Math.floor(random() * count);
    members.forEach((one, i) => one.contest(grass, ends[i], i === winner));
  }
  /** They line up nose to tail and go round the track, with `first` in front. */
  function ride(first: number) {
    const { place } = members[first].seen;
    const onTrack = (turn: number, side: number): Stand => ({ x: Math.sin(turn) * pen.track, z: Math.cos(turn) * pen.track, heading: turn + (side * Math.PI) / 2 });
    // Where there is room for both of them, as near as can be.
    const platforms = pen.gaps.flatMap(({ turn }) =>
      [1, -1].map((side) => {
        const [front, back] = [onTrack(turn, side), onTrack(turn - (side * TRAIN.gap) / pen.track, side)];
        return { side, front, back, off: far(place, front) + 30 * far(back, pen.freeSpot(back)) };
      }),
    );
    const { side, front, back } = platforms.reduce((a, b) => (b.off < a.off ? b : a));
    members.forEach((one, i) => one.ride(i === first, side, i === first ? front : back));
  }

  return {
    members,
    get eating() {
      return members.some((one) => one.eating);
    },
    /** A carrot or a strawberry for each of them, or for `only` one. The other one will not like that. */
    offer(viewer: number, only?: number) {
      members.forEach((one, i) => {
        if (only === undefined || i === only) one.offer(TREATS[Math.floor(random() * TREATS.length)]);
        else one.envy({ ...members[only].seen.place, heading: viewer + BEHIND });
      });
    },
    /** A leaf of lettuce for each, held out side by side, or for the first one `alone`. `first` is the one the viewer is looking at. */
    snap(viewer: number, first = 0, alone = false) {
      let last = members[first].snap(viewer);
      for (const one of members) {
        if (one === members[first] || !last) continue;
        if (alone) one.envy({ ...last, heading: viewer + BEHIND });
        else last = one.snap(viewer, pen.beside(last, viewer)) ?? last;
      }
    },
    /** They come together where `first` is, and dance facing the viewer, each in its own way. Or it dances `alone`. */
    perform(meme: Meme, viewer: number, first = 0, alone = false) {
      const { place } = members[first].seen;
      const spot: Spot = pen.freeSpot(pen.inHouse(place) && pen.door ? pen.door : place);
      let last = { ...spot, heading: viewer };
      members[first].perform(meme, last, count > 1 && !alone);
      if (!alone) for (const one of members) if (one !== members[first]) one.perform(meme, (last = pen.beside(last, viewer, APART)), true, -1, MEMES[meme].offbeat);
    },
    /** A tug of war over a tuft of grass, near `first`. */
    tug(viewer: number, first = 0) {
      tug(viewer, members[first].seen.place);
    },
    /** A little train round the track, with `first` in front. */
    ride,
    /** Gives them something to play with, or only `only` one of them. With null it is put away. */
    tempt(next: Toy | null, only?: number) {
      toy = next;
      members.forEach((one, i) => one.tempt(only === undefined || i === only ? next : null));
    },
    /** Call every frame. Now and then they come up with a game themselves, and nobody lets go of a stalk that both have got hold of. */
    update(dt: number, viewer: number) {
      const both = toy?.kind === 'stalk' && toy.left > 0 && members.every(({ holding }) => holding);
      shared = both ? shared + dt : 0;
      if (toy?.kind === 'stalk' && shared > SHARED) {
        toy.left = 0;
        tug(viewer, toy.at);
      }
      idle -= dt;
      if (toy) idle = Math.max(idle, 20);
      if (idle > 0 || count < 2 || !members.every(({ seen }) => AT_LEISURE.includes(seen.doing) && !seen.place.y && !seen.climbing)) return;
      idle = GAMES[0] + random() * (GAMES[1] - GAMES[0]);
      if (random() < 0.6) tug(viewer, members[0].seen.place);
      else ride(Math.floor(random() * count));
    },
    move(to: Pen) {
      toy = null;
      pen = to;
      for (const one of members) one.move(to);
    },
  };
}
