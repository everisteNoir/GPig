import { describe, expect, it } from 'vitest';
import { LANDMARKS } from '../character/guineaPigConfig';
import { readTestModel } from '../character/testModel';
import { regionAt, REGIONS } from './regions';

describe('touch regions', () => {
  it('names the parts of the body', () => {
    expect(regionAt(LANDMARKS.nose)).toBe('nose');
    for (const cheek of LANDMARKS.cheeks) expect(regionAt(cheek)).toBe('cheek');
    for (const ear of LANDMARKS.earCenters) expect(regionAt(ear)).toBe('head');
    expect(regionAt([0, 0.5, 0.7])).toBe('head');
    expect(regionAt([0, 0.7, -0.3])).toBe('back');
    expect(regionAt([0.7, -0.1, -0.4])).toBe('back');
    expect(regionAt([0.7, -0.45, -0.1])).toBe('belly');
    for (const paw of LANDMARKS.frontPaws) expect(regionAt(paw)).toBe('belly');
  });

  it('gives every region a real share of the model', () => {
    const { positions } = readTestModel();
    const count = Object.fromEntries(REGIONS.map((region) => [region, 0]));
    for (let i = 0; i < positions.length; i += 3) count[regionAt([positions[i], positions[i + 1], positions[i + 2]])]++;
    for (const region of REGIONS) expect(count[region], region).toBeGreaterThan(200);
  });
});
