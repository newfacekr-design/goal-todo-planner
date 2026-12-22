import { expect, test, type Page } from '@playwright/test';
import { reset, saved } from './helpers';

test.beforeEach(async ({ request }) => reset(request));

/** 이번 주가 아닌, 다른 테스트와 겹치지 않는 주 */
const FAR_WEEK = '2030-01-07';

async function dragTo(page: Page, cardTitle: string, columnTestId: string) {
  const handle = page.getByRole('button', { name: `${cardTitle} 끌어서 옮기기` });
  const target = page.getByTestId(columnTestId);
  // 화면 가장자리에서 끌면 dnd-kit 자동 스크롤이 좌표를 흔든다 → 가운데로 맞춘다
  await handle.evaluate((el) => el.scrollIntoView({ block: 'center' }));
  const from = (await handle.boundingBox())!;
  const to = (await target.boundingBox())!;
  const x = from.x + from.width / 2;
  const y = from.y + from.height / 2;
  // 같은 행의 열들은 높이가 같으므로, 같은 높이에서 가로로만 옮긴다
  const toY = Math.min(Math.max(y, to.y + 40), to.y + to.height - 10);
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x + 10, y, { steps: 3 });
  await page.mouse.move(to.x + to.width / 2, toY, { steps: 15 });
  await page.mouse.up();
}

test('최초 사용: 1년 목표 → 주간 목표 → 할 일, 새로고침 후에도 MongoDB 에서 다시 불러온다', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('heading', { name: '시작하기' })).toBeVisible();
  await page.getByRole('link', { name: '1년 목표 만들기' }).click();

  await page.getByLabel('1년 목표 이름').fill('백엔드 개발자로 취업');
  await page.getByLabel('목표 설명', { exact: true }).fill('포트폴리오 2개와 알고리즘 실력');
  await page.getByRole('button', { name: '1년 목표 추가' }).click();
  await expect(page.getByRole('listitem', { name: '백엔드 개발자로 취업' })).toBeVisible();

  await page.getByRole('navigation').getByRole('link', { name: '주간 계획' }).click();
  await page.getByLabel('주간 목표 이름').fill('알고리즘 10문제');
  await page.getByRole('button', { name: '주간 목표 추가' }).click();
  await expect(page.getByRole('listitem', { name: '알고리즘 10문제' })).toContainText('백엔드 개발자로 취업');

  await page.getByLabel('할 일 이름').first().fill('DP 3문제 풀기');
  await page.getByLabel('주간 목표', { exact: true }).first().selectOption({ label: '알고리즘 10문제' });
  await saved(page, () => page.getByRole('button', { name: '할 일 추가' }).click());
  const card = page.getByTestId('task-card').filter({ hasText: 'DP 3문제 풀기' });
  await expect(card).toContainText('알고리즘 10문제 › 백엔드 개발자로 취업');

  // 새로고침 → 서버(MongoDB)에서 다시 불러온다
  await page.reload();
  await expect(page.getByTestId('task-card').filter({ hasText: 'DP 3문제 풀기' })).toBeVisible();

  await page.getByRole('link', { name: '대시보드' }).click();
  await expect(page).toHaveURL(/\/$/);
  const goalsCard = page.locator('.card').filter({ has: page.getByRole('heading', { name: '이번 주 목표' }) });
  await expect(goalsCard.getByRole('progressbar', { name: '알고리즘 10문제 진행률' })).toBeVisible();
  await expect(goalsCard).toContainText('백엔드 개발자로 취업');
});

test('일상 사용: 드래그로 완료하면 진행률이 바뀌고, 목표 개수 제한·메모·삭제가 동작한다', async ({ page, request }) => {
  // API 로 데이터 준비
  expect((await request.post('/api/year-goals', { data: { id: 'y-e2e', title: '건강', year: 2030 } })).status()).toBe(201);
  expect(
    (await request.post('/api/week-goals', { data: { id: 'w-e2e', weekStart: FAR_WEEK, title: '운동', yearGoalId: 'y-e2e' } })).status(),
  ).toBe(201);
  for (const [i, title] of ['달리기', '스트레칭', '수영', '요가'].entries()) {
    const r = await request.post('/api/tasks', { data: { id: `t-e2e-${i}`, title, weekStart: FAR_WEEK, weekGoalId: 'w-e2e' } });
    expect(r.status()).toBe(201);
  }

  await page.goto(`/week?w=${FAR_WEEK}`);
  const weekBar = page.getByRole('progressbar', { name: '주간 진행률' });
  await expect(weekBar).toHaveAttribute('aria-valuenow', '0');

  // 드래그앤드랍: 할 일 → 완료
  await saved(page, () => dragTo(page, '달리기', 'column-done'));
  await expect(page.getByTestId('column-done').getByTestId('task-card')).toHaveCount(1);
  await expect(weekBar).toHaveAttribute('aria-valuenow', '25');
  await expect(page.getByRole('progressbar', { name: '운동 진행률' })).toHaveAttribute('aria-valuenow', '25');

  // 키보드로도 옮길 수 있다 (스페이스 → 오른쪽 → 스페이스)
  await page.getByRole('button', { name: '스트레칭 끌어서 옮기기' }).focus();
  const live = page.locator('[id^="DndLiveRegion"]');
  await page.keyboard.press('Space');
  await expect(live).toContainText('스트레칭: 할 일 위');
  await page.waitForTimeout(50); // dnd-kit 은 집은 뒤 setTimeout 으로 방향키 리스너를 붙인다
  await page.keyboard.press('ArrowRight');
  await expect(live).toContainText('스트레칭: 진행 중 위');
  await saved(page, () => page.keyboard.press('Space'));
  await expect(page.getByTestId('column-doing').getByTestId('task-card')).toHaveCount(1);

  // 요일별 보기에서 요일 배치
  await page.getByRole('button', { name: '요일별' }).click();
  await saved(page, () => dragTo(page, '수영', 'column-2'));
  await expect(page.getByTestId('column-2')).toContainText('수영');

  // 새로고침 후에도 유지
  await page.reload();
  await expect(page.getByRole('progressbar', { name: '주간 진행률' })).toHaveAttribute('aria-valuenow', '25');
  await page.getByRole('button', { name: '요일별' }).click();
  await expect(page.getByTestId('column-2')).toContainText('수영');

  // 주간 목표 6번째는 막힌다
  for (const t of ['g2', 'g3', 'g4', 'g5']) {
    await page.getByLabel('주간 목표 이름').fill(t);
    await saved(page, () => page.getByRole('button', { name: '주간 목표 추가' }).click());
    await expect(page.getByRole('listitem', { name: t })).toBeVisible();
  }
  await page.getByLabel('주간 목표 이름').fill('g6');
  await page.getByRole('button', { name: '주간 목표 추가' }).click();
  await expect(page.getByRole('alert').filter({ hasText: '최대' })).toHaveText('주간 목표는 최대 5개까지 만들 수 있습니다.');

  // 메모·회고 저장 (메모는 지우지 않으므로 실행마다 다른 문구를 쓴다)
  const stamp = Date.now();
  await page.getByLabel('주간 메모').fill(`월요일 아침 운동 ${stamp}`);
  await saved(page, () => page.getByLabel('주간 회고').fill(`꾸준히 했다 ${stamp}`), '/api/week-notes/');
  await page.reload();
  await expect(page.getByLabel('주간 메모')).toHaveValue(`월요일 아침 운동 ${stamp}`);
  await expect(page.getByLabel('주간 회고')).toHaveValue(`꾸준히 했다 ${stamp}`);

  // 연결된 1년 목표 삭제: 확인 창을 띄우고, 주간 목표 연결이 풀린다
  await page.goto('/goals');
  page.once('dialog', (d) => {
    expect(d.message()).toContain('연결된 주간 목표 5개');
    void d.accept();
  });
  await saved(page, () => page.getByRole('listitem', { name: '건강' }).getByRole('button', { name: '삭제' }).click());
  await expect(page.getByRole('listitem', { name: '건강' })).toHaveCount(0);
  await page.goto(`/week?w=${FAR_WEEK}`);
  await expect(page.getByRole('listitem', { name: '운동' })).toContainText('연결된 1년 목표 없음');
  await expect(page.getByRole('listitem', { name: 'g5' })).toContainText('연결된 1년 목표 없음');
});

test('저장 순서와 실패 처리: 만들자마자 옮겨도 저장되고, 한 저장이 실패해도 다른 변경은 남는다', async ({ page, request }) => {
  const WEEK = '2030-02-04';
  for (const [i, title] of ['실패할 일', '성공할 일'].entries()) {
    await request.post('/api/tasks', { data: { id: `t-sync-${i}`, title, weekStart: WEEK } });
  }
  await page.goto(`/week?w=${WEEK}`);

  // 1) 할 일을 추가하고 곧바로 상태를 바꾼다 → POST 다음에 PATCH 가 가야 한다
  await page.getByLabel('할 일 이름').first().fill('바로 옮길 일');
  await page.getByRole('button', { name: '할 일 추가' }).click();
  await saved(page, () => page.getByLabel('바로 옮길 일 상태').selectOption('done'), '/api/tasks/');

  // 2) 한 PATCH 는 실패시키고, 그 뒤의 다른 PATCH 는 성공시킨다
  await page.route('**/api/tasks/t-sync-0', (route) =>
    route.request().method() === 'PATCH'
      ? route.fulfill({ status: 500, contentType: 'application/json', body: '{"error":"테스트 실패"}' })
      : route.continue(),
  );
  await page.getByLabel('실패할 일 상태').selectOption('done');
  await saved(page, () => page.getByLabel('성공할 일 상태').selectOption('doing'), '/api/tasks/t-sync-1');

  await expect(page.getByRole('alert').filter({ hasText: '저장하지 못했습니다' })).toContainText('테스트 실패');
  // 실패한 변경만 서버 상태(할 일)로 돌아가고, 성공한 변경은 그대로
  await expect(page.getByLabel('실패할 일 상태')).toHaveValue('todo');
  await expect(page.getByLabel('성공할 일 상태')).toHaveValue('doing');

  await page.unroute('**/api/tasks/t-sync-0');
  await page.reload();
  await expect(page.getByLabel('바로 옮길 일 상태')).toHaveValue('done');
  await expect(page.getByLabel('성공할 일 상태')).toHaveValue('doing');
  await expect(page.getByLabel('실패할 일 상태')).toHaveValue('todo');
});
