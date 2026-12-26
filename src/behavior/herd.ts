import { createBehavior, type Food } from './behavior';
import { MEMES, type Meme } from './memes';
import type { Pen, Spot } from './pen';

const TREATS: Food[] = ['carrot', 'strawberry'];
/** Two dancers need this much room. */
const APART = 3.7;
/** A jealous one stands a bit behind the one that eats, so that the viewer sees its face. */
const BEHIND = 0.65;

/** Guinea pigs need company. Everything the user does for one of them, all of them want to be part of. */
export function createHerd(pen: Pen, count: number, random: () => number = Math.random) {
  /** They start out next to each other. */
  const members = Array.from({ length: count }, (_, i) => createBehavior(pen, random, (where) => (i ? where.beside(where.home, 0, 2.3 * i) : where.home)));
  members.forEach((one) => one.meet(members.filter((other) => other !== one)));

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
    move(to: Pen) {
      pen = to;
      for (const one of members) one.move(to);
    },
  };
}
