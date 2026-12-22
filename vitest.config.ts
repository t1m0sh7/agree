import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  resolve: {
    alias: { '@': fileURLToPath(new URL('.', import.meta.url)).replace(/[\\/]$/, '') },
  },
  test: {
    environment: 'node',
    // e2e (*.spec.ts) и живой прогон (*.live.ts) сюда намеренно не попадают.
    include: ['tests/**/*.test.ts', 'lib/**/*.test.ts'],
  },
});
