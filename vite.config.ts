import { defineConfig } from 'vitest/config';

export default defineConfig({
  // Relative base so the build works under a GitHub Pages sub-path.
  base: './',
  // Posing the whole model takes a few seconds on a busy machine.
  test: { testTimeout: 30_000 },
});
