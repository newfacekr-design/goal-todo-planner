import { expect, test } from '@playwright/test';
import { login } from './helpers';

// 이 파일은 로그인하지 않은 브라우저에서 시작한다
test.use({ storageState: { cookies: [], origins: [] } });

test('로그인하지 않으면 모든 화면이 로그인 화면으로 가고 API 는 401', async ({ page, request }) => {
  for (const path of ['/', '/goals', '/week', '/tasks']) {
    await page.goto(path);
    await expect(page).toHaveURL('/login');
    await expect(page.getByRole('link', { name: 'GitHub 으로 로그인' })).toBeVisible();
  }
  expect((await request.get('/api/planner')).status()).toBe(401);
  expect((await request.post('/api/tasks', { data: { id: 'x', title: 'x', weekStart: '2030-01-07' } })).status()).toBe(401);
});

test('로그인 → 할 일 저장 → 로그아웃 → 다른 사용자에게는 보이지 않는다', async ({ page, context }) => {
  await login(page, 'bob');
  const id = `bob-${Date.now()}`;
  const created = await page.request.post('/api/tasks', { data: { id, title: 'bob 의 비밀 할 일', weekStart: '2030-01-07' } });
  expect(created.status()).toBe(201);
  await page.goto('/tasks');
  await expect(page.getByText('bob 의 비밀 할 일')).toBeVisible();

  const [session] = (await context.cookies()).filter((c) => c.name === 'session');
  expect(session).toMatchObject({ httpOnly: true, sameSite: 'Lax' });

  await page.getByRole('button', { name: '로그아웃' }).click();
  await expect(page).toHaveURL('/login');
  expect((await context.cookies()).filter((c) => c.name === 'session')).toEqual([]);
  // 로그아웃 전에 복사해 둔 쿠키로도 들어갈 수 없다
  await context.addCookies([session]);
  expect((await page.request.get('/api/planner')).status()).toBe(401);
  await page.goto('/tasks');
  await expect(page).toHaveURL('/login');

  await login(page, 'alice');
  await page.goto('/tasks');
  await expect(page.getByRole('searchbox')).toBeVisible();
  await expect(page.getByText('bob 의 비밀 할 일')).toHaveCount(0);
  expect((await page.request.delete(`/api/tasks/${id}`)).status()).toBe(404);

  await context.clearCookies();
  await login(page, 'bob');
  expect((await page.request.delete(`/api/tasks/${id}`)).status()).toBe(204);
});

test('GitHub 에서 취소하거나 state 가 틀리면 로그인되지 않는다', async ({ page }) => {
  await page.goto('/login');
  await page.getByRole('link', { name: 'GitHub 으로 로그인' }).click();
  await page.getByRole('link', { name: 'cancel' }).click();
  await expect(page.getByText('GitHub 로그인을 취소했습니다.')).toBeVisible();

  await page.goto('/auth/github/callback?code=x&state=forged');
  await expect(page.getByText('로그인 요청이 만료되었거나 올바르지 않습니다.')).toBeVisible();
  expect((await page.request.get('/api/planner')).status()).toBe(401);
});

test('화면을 열어 둔 채 세션이 끝나면 다음 저장 때 로그인 화면으로 간다', async ({ page, context }) => {
  await login(page, 'bob');
  await page.goto('/goals');
  await context.clearCookies({ name: 'session' });
  await page.getByLabel('1년 목표 이름').fill('저장되지 않을 목표');
  await page.getByRole('button', { name: '1년 목표 추가' }).click();
  await expect(page).toHaveURL('/login');
});
