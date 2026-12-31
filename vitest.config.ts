import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    projects: [
      { test: { name: 'unit', include: ['test/unit/**/*.test.ts'] } },
      // Reads the downloaded part library: needs `npm run data` first.
      { test: { name: 'library', include: ['test/library/**/*.test.ts'], testTimeout: 120_000 } },
      // The same, and draws in Chrome. Without a Mac's graphics chip one Chrome takes every core, so there they take turns, after the rest.
      {
        test: {
          name: 'browser', include: ['test/browser/**/*.test.ts'], testTimeout: 120_000, hookTimeout: 60_000,
          ...(process.platform !== 'darwin' && { maxWorkers: 1, sequence: { groupOrder: 1 } }),
        },
      },
    ],
  },
});
