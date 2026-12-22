import { test } from '@playwright/test';
import { STORAGE_STATE } from '../playwright.config';
import { login } from './helpers';

/** 한 번 로그인해 두고 다른 e2e 가 그 쿠키를 같이 쓴다 */
test('alice 로 로그인', async ({ page }) => {
  await login(page, 'alice');
  await page.context().storageState({ path: STORAGE_STATE });
});
