import { createBehavior, type Food } from './behavior';
import type { Meme } from './memes';
import type { Pen, Spot } from './pen';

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
    /** Something for each of them. */
    offer(food: Food) {
      for (const one of members) one.offer(food);
    },
    /** A leaf of lettuce for each, held out side by side. `first` is the one the viewer is looking at. */
    snap(viewer: number, first = 0) {
      let last = members[first].snap(viewer);
      for (const one of members) if (one !== members[first] && last) last = one.snap(viewer, pen.beside(last, viewer)) ?? last;
    },
    /** They come together where `first` is, and dance facing the viewer. */
    perform(meme: Meme, viewer: number, first = 0) {
      const { place } = members[first].seen;
      const spot: Spot = pen.freeSpot(pen.inHouse(place) && pen.door ? pen.door : place);
      let last = { ...spot, heading: viewer };
      members[first].perform(meme, last, count > 1);
      for (const one of members) if (one !== members[first]) one.perform(meme, (last = pen.beside(last, viewer, 2.6)), true);
    },
    move(to: Pen) {
      pen = to;
      for (const one of members) one.move(to);
    },
  };
}
