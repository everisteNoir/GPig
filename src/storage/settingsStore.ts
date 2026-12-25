import { parseBody, type BodySettings } from '../character/bodySettings';
import { DEFAULT_COAT, parseCoat, type CoatSettings } from '../character/coatSettings';
import { parseOutfit, type Outfit } from '../character/outfit';
import { LEVELS, type Quality } from '../scene/quality';
import { SPACES, type SpaceName } from '../spaces';

export interface Options {
  sound: boolean;
  quality: Quality;
  /** Whether the body gives under a touch. */
  squish: boolean;
}

const COAT_KEY = 'cavia.coat';
const QUALITY_KEY = 'cavia.quality';
const SOUND_KEY = 'cavia.sound';
const BODY_KEY = 'cavia.body';
const SQUISH_KEY = 'cavia.squish';
const OUTFIT_KEY = 'cavia.outfit';
const SPACE_KEY = 'cavia.space';

// Storage can be blocked (private windows, site settings); the pet still works without it.
function read(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

/** Returns false when the browser refused to store it. */
function write(key: string, value: string): boolean {
  try {
    localStorage.setItem(key, value);
    return true;
  } catch {
    return false;
  }
}

export function loadOptions(): Options {
  const quality = read(QUALITY_KEY);
  return {
    sound: read(SOUND_KEY) !== 'off',
    quality: quality && Object.hasOwn(LEVELS, quality) ? (quality as Quality) : 'auto',
    squish: read(SQUISH_KEY) !== 'off',
  };
}

export const saveOptions = ({ sound, quality, squish }: Options) =>
  [write(SOUND_KEY, sound ? 'on' : 'off'), write(QUALITY_KEY, quality), write(SQUISH_KEY, squish ? 'on' : 'off')].every(Boolean);

export const loadCoat = () => parseCoat(read(COAT_KEY));
export const saveCoat = (coat: CoatSettings) => write(COAT_KEY, JSON.stringify(coat));

export const loadBody = () => parseBody(read(BODY_KEY));
export const saveBody = (body: BodySettings) => write(BODY_KEY, JSON.stringify(body));

export const loadOutfit = () => parseOutfit(read(OUTFIT_KEY));
export const saveOutfit = (outfit: Outfit) => write(OUTFIT_KEY, JSON.stringify(outfit));

export function loadSpace(): SpaceName {
  const space = read(SPACE_KEY);
  return space && Object.hasOwn(SPACES, space) ? (space as SpaceName) : 'garden';
}
export const saveSpace = (space: SpaceName) => write(SPACE_KEY, space);

export function clearCoat(): CoatSettings {
  try {
    localStorage.removeItem(COAT_KEY);
  } catch {
    // Nothing was stored.
  }
  return { ...DEFAULT_COAT };
}
