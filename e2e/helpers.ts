import { expect, type APIRequestContext, type Page } from '@playwright/test';

/** 테스트마다 API 로 목표·할 일·반복을 모두 지워 빈 상태에서 시작한다 (메모는 남는다) */
export async function reset(request: APIRequestContext) {
  const data = await (await request.get('/api/planner')).json();
  for (const r of data.recurrences ?? []) await request.delete(`/api/recurrences/${r.id}`);
  for (const t of data.tasks) await request.delete(`/api/tasks/${encodeURIComponent(t.id)}`);
  for (const g of data.weekGoals) await request.delete(`/api/week-goals/${g.id}`);
  for (const g of data.yearGoals) await request.delete(`/api/year-goals/${g.id}`);
  for (const g of data.threeYearGoals ?? []) await request.delete(`/api/three-year-goals/${g.id}`);
}

/** action 이 일으킨 저장 요청(POST/PATCH/DELETE)이 끝날 때까지 기다린다 */
export async function saved(page: Page, action: () => Promise<unknown>, path = '/api/') {
  const res = page.waitForResponse((r) => r.url().includes(path) && r.request().method() !== 'GET');
  await action();
  expect((await res).ok()).toBe(true);
}

/** 로그인 화면에서 가짜 GitHub 을 거쳐 로그인한다 */
export async function login(page: Page, username: 'alice' | 'bob') {
  await page.goto('/login');
  await page.getByRole('link', { name: 'GitHub 으로 로그인' }).click();
  await page.getByRole('link', { name: username }).click();
  await expect(page.getByRole('banner')).toContainText(username);
}
