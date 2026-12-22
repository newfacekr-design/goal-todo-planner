import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    environment: 'node',
    globals: true,
    setupFiles: ['src/test/setup.ts'],
    include: ['src/**/*.test.{ts,tsx}'],
    // 첫 실행 때 mongodb-memory-server 가 mongod 바이너리를 내려받는다
    hookTimeout: 180_000,
    testTimeout: 20_000,
  },
});
