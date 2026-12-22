import { defineConfig, devices } from '@playwright/test';

const PORT = 3199;
const GITHUB_PORT = 3198;
/** auth.setup.ts 가 로그인한 뒤 쿠키를 저장하는 곳 */
export const STORAGE_STATE = 'test-results/.auth/alice.json';

export default defineConfig({
  testDir: './e2e',
  workers: 1, // 같은 DB 를 쓰므로 순서대로
  expect: { timeout: 10_000 }, // 개발 서버는 페이지를 처음 열 때 컴파일한다
  use: { baseURL: `http://localhost:${PORT}`, ...devices['Desktop Chrome'], locale: 'ko-KR' },
  projects: [
    { name: 'setup', testMatch: 'auth.setup.ts' },
    { name: 'e2e', testMatch: '*.spec.ts', dependencies: ['setup'], use: { storageState: STORAGE_STATE } },
  ],
  webServer: [
    {
      command: `node e2e/fake-github.ts ${GITHUB_PORT}`,
      url: `http://localhost:${GITHUB_PORT}/health`,
      reuseExistingServer: false,
    },
    {
      command: `node scripts/with-local-db.mjs --ephemeral dev --port ${PORT}`,
      url: `http://localhost:${PORT}`,
      timeout: 180_000,
      reuseExistingServer: false,
      env: {
        MONGODB_DB: 'planner-e2e',
        // 실제 GitHub 과 .env 의 비밀값을 쓰지 않는다
        GITHUB_URL: `http://localhost:${GITHUB_PORT}`,
        GITHUB_API_URL: `http://localhost:${GITHUB_PORT}`,
        GITHUB_CLIENT_ID: 'e2e-client',
        GITHUB_CLIENT_SECRET: 'e2e-secret',
        APP_URL: `http://localhost:${PORT}`,
      },
    },
  ],
});
