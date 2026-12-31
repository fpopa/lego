import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    projects: [
      { test: { name: 'unit', include: ['test/unit/**/*.test.ts'] } },
      // Reads the downloaded part library: needs `npm run data` first.
      { test: { name: 'library', include: ['test/library/**/*.test.ts'], testTimeout: 120_000 } },
      // The same, and draws in Chrome. After the rest: on a busy computer Chrome may take more than the 30 seconds it is given to
      // start. Without a Mac's graphics chip one Chrome takes every core, so there these files take turns.
      {
        test: {
          name: 'browser', include: ['test/browser/**/*.test.ts'], testTimeout: 120_000, hookTimeout: 60_000,
          maxWorkers: process.platform === 'darwin' ? 3 : 1, sequence: { groupOrder: 1 },
        },
      },
    ],
  },
});
