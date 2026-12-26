import { beach } from './beach';
import { garden } from './garden';
import { snowCamp } from './snowCamp';

/** Everywhere it can be taken to. A new space only has to be added here. */
export const SPACES = { garden, snow: snowCamp, beach };
export type SpaceName = keyof typeof SPACES;
