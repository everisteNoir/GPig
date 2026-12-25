import { garden } from './garden';
import { poolHall } from './poolHall';
import { snowCamp } from './snowCamp';

/** Everywhere it can be taken to. A new space only has to be added here. */
export const SPACES = { garden, snow: snowCamp, pool: poolHall };
export type SpaceName = keyof typeof SPACES;
