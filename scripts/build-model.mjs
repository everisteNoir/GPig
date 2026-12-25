// Runs build-model.ts through Vite, which already knows how to read the project's TypeScript.
import { runnerImport } from 'vite';

await runnerImport('./scripts/build-model.ts');
