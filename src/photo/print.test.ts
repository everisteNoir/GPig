import { describe, expect, it } from 'vitest';
import { skyStops } from '../scene/sky';
import { LONG_SIDE, SHAPES, layOut, wrap, type Shape } from './print';

const widthOf = (line: string) => line.length;

describe('layOut', () => {
  it.each(Object.keys(SHAPES) as Shape[])('makes the longer side of a %s picture as long as it should be', (shape) => {
    for (const style of ['plain', 'polaroid', 'meme'] as const) {
      const { width, height, picture } = layOut(shape, style);
      expect(Math.max(width, height)).toBe(LONG_SIDE);
      expect(picture.width / picture.height).toBeCloseTo(SHAPES[shape], 2);
      expect(picture.x + picture.width).toBeLessThanOrEqual(width);
      expect(picture.y + picture.height).toBeLessThanOrEqual(height);
    }
  });

  it('leaves room to write below a polaroid, and nothing round the others', () => {
    const { height, picture } = layOut('square', 'polaroid');
    expect(height - picture.y - picture.height).toBeGreaterThan(3 * picture.y);
    expect(layOut('wide', 'meme').picture).toMatchObject({ x: 0, y: 0, width: LONG_SIDE });
  });
});

describe('wrap', () => {
  it('breaks a text between words', () => {
    expect(wrap('when the lettuce drawer opens', widthOf, 12)).toEqual(['when the', 'lettuce', 'drawer opens']);
  });
  it('breaks a word that is too long by itself, and loses nothing', () => {
    expect(wrap('a wheeeeeeeek!', widthOf, 5)).toEqual(['a', 'wheee', 'eeeee', 'k!']);
  });
  it('has no lines for no text', () => {
    expect(wrap('   ', widthOf, 5)).toEqual([]);
  });
});

describe('skyStops', () => {
  it('puts the colours above the horizon, in order', () => {
    const at = skyStops([['#111111'], ['#222222', 30], ['#333333', 0]], 0.5).map((stop) => stop.at);
    expect(at[0]).toBe(0);
    expect(at[1]).toBeCloseTo(0.2);
    expect(at[2]).toBeCloseTo(0.5);
    // The horizon is above the window: they are all at the top.
    expect(skyStops([['#111111'], ['#222222', 30], ['#333333', 0]], -1).map((stop) => stop.at)).toEqual([0, 0, 0]);
  });
});
