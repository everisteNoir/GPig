import { describe, expect, it } from 'vitest';
import { NO_OUTFIT, parseOutfit } from './outfit';

describe('outfit', () => {
  it('reads back what was saved', () => {
    for (const outfit of [{ hat: 'santa', glasses: 'sun', extra: 'donut', mouth: 'none' }, { hat: 'crown', glasses: 'scholar', extra: 'chain', mouth: 'rose' }] as const) {
      expect(parseOutfit(JSON.stringify(outfit))).toEqual(outfit);
    }
  });

  it('still knows an outfit from before it could hold things in its mouth, and from when there were only sunglasses', () => {
    expect(parseOutfit('{"hat":"cape","glasses":"hearts","extra":"wings"}')).toEqual({ hat: 'cape', glasses: 'hearts', extra: 'wings', mouth: 'none' });
    expect(parseOutfit('{"hat":"santa","glasses":true}')).toEqual({ hat: 'santa', glasses: 'sun', extra: 'none', mouth: 'none' });
    expect(parseOutfit('{"hat":"none","glasses":false}')).toEqual(NO_OUTFIT);
  });

  it('takes nothing on when the saved outfit is missing or broken', () => {
    for (const json of [null, '', '{', 'null', '{"hat":"tiara","glasses":1}', '{"hat":"toString"}']) expect(parseOutfit(json)).toEqual(NO_OUTFIT);
  });
});
