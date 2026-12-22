import { vi } from 'vitest';

// 라우트 핸들러를 Next 서버 없이 직접 부르므로 요청 쿠키를 흉내 낸다
vi.mock('next/headers', async () => {
  const { jar } = await import('./cookies');
  return { cookies: async () => jar };
});
