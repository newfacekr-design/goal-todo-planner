import { expect, test, type Page } from '@playwright/test';

const background = (page: Page) => page.evaluate(() => getComputedStyle(document.body).backgroundColor);
const LIGHT = 'rgb(250, 250, 250)';
const DARK = 'rgb(15, 15, 18)';

test('화면 모드: 기기 설정을 따르다가, 버튼으로 고르면 그 선택이 우선하고 새로고침해도 남는다', async ({ page }) => {
  await page.emulateMedia({ colorScheme: 'light' });
  await page.goto('/');
  expect(await background(page)).toBe(LIGHT);
  await page.emulateMedia({ colorScheme: 'dark' });
  expect(await background(page)).toBe(DARK);

  const toggle = page.getByRole('button', { name: '라이트·다크 모드 바꾸기' });
  await toggle.click();
  expect(await background(page)).toBe(LIGHT);
  await page.reload();
  expect(await background(page)).toBe(LIGHT);

  await page.emulateMedia({ colorScheme: 'light' });
  await toggle.click();
  expect(await background(page)).toBe(DARK);
  await page.getByRole('link', { name: '주간 계획', exact: true }).click();
  await expect(page).toHaveURL(/\/week/);
  expect(await background(page)).toBe(DARK);
});
