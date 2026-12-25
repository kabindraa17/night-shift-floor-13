import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  resolve: {
    // Test against source so a stale shared/dist can never hide a failure.
    alias: { '@ns13/shared': fileURLToPath(new URL('./shared/src/index.ts', import.meta.url)) }
  },
  test: { include: ['tests/**/*.test.ts'], testTimeout: 60_000 }
});
