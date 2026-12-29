import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    projects: [
      { test: { name: 'unit', include: ['test/unit/**/*.test.ts'] } },
      // Reads the downloaded part library: needs `npm run data` first.
      { test: { name: 'library', include: ['test/library/**/*.test.ts'], testTimeout: 120_000 } },
    ],
  },
});
