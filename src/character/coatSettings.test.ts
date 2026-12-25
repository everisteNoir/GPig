import { describe, expect, it } from 'vitest';
import { parseBody } from './bodySettings';
import { BREED_NAMES, BREEDS } from './breeds';
import { COLOR_SLOTS, DEFAULT_COAT, parseCoat, randomCoat } from './coatSettings';

describe('coat settings', () => {
  it('survives a save and load', () => {
    const coat = randomCoat(DEFAULT_COAT);
    expect(parseCoat(JSON.stringify(coat))).toEqual(coat);
  });

  it('falls back to the default when storage is empty or damaged', () => {
    for (const bad of [null, '', 'not json', 'null', '42', '{"pattern":"plaid","colors":["red"],"furLength":"toString","seed":"x"}']) {
      expect(parseCoat(bad)).toEqual(DEFAULT_COAT);
    }
  });

  it('gives each breed its own looks until they are changed', () => {
    for (const name of BREED_NAMES) {
      const { coat, body } = BREEDS[name];
      expect(parseCoat(null, coat)).toEqual(coat);
      expect(parseCoat(null, coat).colors).not.toBe(coat.colors);
      expect(parseBody('{"cheeks":10}', body)).toEqual({ ...body, cheeks: 10 });
    }
  });

  it('always makes a random coat whose visible colours differ', () => {
    for (let i = 0; i < 200; i++) {
      const coat = randomCoat(DEFAULT_COAT);
      const visible = coat.colors.slice(0, COLOR_SLOTS[coat.pattern].length);
      expect(visible.length).toBeGreaterThan(0);
      expect(new Set(visible).size).toBe(visible.length);
      expect(parseCoat(JSON.stringify(coat))).toEqual(coat);
    }
  });
});
