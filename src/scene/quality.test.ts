import { describe, expect, it } from 'vitest';
import { createAutoLevel } from './quality';

/** Runs at a steady rate for some seconds. */
function run(auto: ReturnType<typeof createAutoLevel>, fps: number, seconds: number) {
  for (let i = 0; i < fps * seconds; i++) auto.watch(1000 / fps);
  return auto.level;
}

describe('automatic quality', () => {
  it('stays at medium while it runs smoothly, even after a hiccup', () => {
    const auto = createAutoLevel();
    expect(run(auto, 60, 10)).toBe('medium');
    run(auto, 20, 1.5);
    auto.watch(5000);
    expect(run(auto, 60, 10)).toBe('medium');
  });

  it('goes down only as far as it takes, and stays there', () => {
    const auto = createAutoLevel();
    expect(run(auto, 25, 6)).toBe('low');
    expect(run(auto, 55, 20)).toBe('low');
    expect(run(auto, 15, 20)).toBe('lowest');
    expect(run(auto, 60, 20)).toBe('lowest');
  });
});
