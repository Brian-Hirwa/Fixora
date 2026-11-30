import { defineConfig } from 'vitest/config'

export default defineConfig({
  test: {
    environment: 'node',
    include: ['tests/**/*.test.ts'],
    // Each test file builds its own in-process Postgres (PGlite), so the files
    // are already isolated from one another. Running them one at a time keeps
    // peak memory sane - a WASM Postgres per worker adds up quickly.
    pool: 'forks',
    fileParallelism: false,
    testTimeout: 30_000,
    hookTimeout: 120_000,
  },
})
