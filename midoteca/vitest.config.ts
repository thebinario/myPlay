import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    environment: 'node',
    include: ['test/**/*.spec.ts'],
    // Integration tests run real ffmpeg, SQLite and job runners; under the
    // parallel load of the pre-commit/CI the 5 s default is too tight.
    testTimeout: 20_000,
    reporters: ['default'],
    coverage: {
      provider: 'v8',
      reportsDirectory: './coverage',
      include: ['src/**/*.ts'],
    },
  },
});
