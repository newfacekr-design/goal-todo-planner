import { expect, test } from '@playwright/test';
import { addWeeks, weekStartOf } from '../src/domain/dates';
import { reset, saved } from './helpers';

test.beforeEach(async ({ request }) => reset(request));

const cards = (page: import('@playwright/test').Page, title: string) =>
  page.getByTestId('task-card').filter({ hasText: title });

test('반복 할 일: 이번 주와 다음 주에 자동으로 생기고, 지난 주에는 생기지 않으며, 중복되지 않는다', async ({ page }) => {
  const thisWeek = weekStartOf(new Date());
  await page.goto(`/week?w=${thisWeek}`);

  await page.getByLabel('반복 할 일 이름').fill('아침 운동');
  await page.getByRole('checkbox', { name: '월' }).check();
  await page.getByRole('checkbox', { name: '수' }).check();
  await page.getByLabel('반복 우선순위').selectOption('high');
  await saved(page, () => page.getByRole('button', { name: '반복 추가' }).click(), '/materialize');

  await expect(cards(page, '아침 운동')).toHaveCount(2);
  await expect(cards(page, '아침 운동').first()).toContainText('반복');
  await expect(cards(page, '아침 운동').first()).toContainText('높음');
  await expect(page.getByRole('listitem', { name: '반복: 아침 운동' })).toContainText('매주 월·수');

  // 다음 주로 가면 그 주에도 생긴다
  await saved(page, () => page.getByRole('button', { name: '다음 주 →' }).click(), '/materialize');
  await expect(cards(page, '아침 운동')).toHaveCount(2);

  // 지난 주에는 생기지 않는다
  await page.goto(`/week?w=${addWeeks(thisWeek, -1)}`);
  await expect(page.getByRole('heading', { name: /주간 목표/ })).toBeVisible();
  await expect(cards(page, '아침 운동')).toHaveCount(0);

  // 새로고침해도 중복되지 않는다
  await page.goto(`/week?w=${thisWeek}`);
  await expect(cards(page, '아침 운동')).toHaveCount(2);
  await page.reload();
  await expect(cards(page, '아침 운동')).toHaveCount(2);

  // '매일' 버튼은 7개 요일을 고른다
  await page.getByRole('button', { name: '매일', exact: true }).click();
  await expect(page.getByRole('checkbox', { checked: true })).toHaveCount(7);

  // 반복을 지워도 만든 할 일은 남는다
  page.once('dialog', (d) => void d.accept());
  await saved(page, () => page.getByRole('button', { name: '반복 삭제' }).click());
  await expect(page.getByRole('listitem', { name: '반복: 아침 운동' })).toHaveCount(0);
  await page.reload();
  await expect(cards(page, '아침 운동')).toHaveCount(2);
});

test('미완료 이월: 지난 주 미완료만 이번 주로 옮기고, 새로고침 후에도 유지된다', async ({ page, request }) => {
  const WEEK = '2030-03-04';
  const PREV = '2030-02-25';
  await request.post('/api/year-goals', { data: { id: 'y', title: 'y', year: 2030 } });
  await request.post('/api/week-goals', { data: { id: 'w', weekStart: PREV, title: '지난 주 목표', yearGoalId: 'y' } });
  await request.post('/api/tasks', { data: { id: 'a', title: '못 끝낸 일', weekStart: PREV, day: 2, weekGoalId: 'w' } });
  await request.post('/api/tasks', { data: { id: 'b', title: '하던 일', weekStart: PREV, status: 'doing' } });
  await request.post('/api/tasks', { data: { id: 'c', title: '끝낸 일', weekStart: PREV, status: 'done' } });

  await page.goto(`/week?w=${WEEK}`);
  const button = page.getByRole('button', { name: '지난 주 미완료 2개 가져오기' });
  await expect(button).toBeVisible();
  page.once('dialog', (d) => {
    expect(d.message()).toContain('2개');
    void d.accept();
  });
  await saved(page, () => button.click(), '/api/tasks/carry-over');

  await expect(cards(page, '못 끝낸 일')).toHaveCount(1);
  await expect(cards(page, '하던 일')).toHaveCount(1);
  await expect(cards(page, '못 끝낸 일')).not.toContainText('지난 주 목표');
  await expect(page.getByRole('button', { name: /지난 주 미완료/ })).toHaveCount(0);

  await page.reload();
  await expect(page.getByTestId('task-card')).toHaveCount(2);
  await page.goto(`/week?w=${PREV}`);
  await expect(page.getByTestId('task-card')).toHaveCount(1);
  await expect(cards(page, '끝낸 일')).toHaveCount(1);
});

test('3년 목표: 1년 목표를 연결하면 할 일 경로에 보이고, 지우면 연결이 풀린다', async ({ page, request }) => {
  await page.goto('/goals');
  await page.getByLabel('3년 목표 이름').fill('리드 개발자');
  await page.getByLabel('시작 연도').fill('2030');
  await saved(page, () => page.getByRole('button', { name: '3년 목표 추가' }).click());

  await page.getByLabel('1년 목표 이름').fill('백엔드 취업');
  await page.getByLabel('연결할 3년 목표').selectOption({ label: '2030–2032 · 리드 개발자' });
  await saved(page, () => page.getByRole('button', { name: '1년 목표 추가' }).click());
  await expect(page.getByRole('listitem', { name: '백엔드 취업' })).toContainText('3년 목표: 리드 개발자');
  await expect(page.getByRole('listitem', { name: '리드 개발자' })).toContainText('연결된 1년 목표 1개');

  const data = await (await request.get('/api/planner')).json();
  const yearId = data.yearGoals[0].id;
  await request.post('/api/week-goals', { data: { id: 'w3', weekStart: '2030-01-07', title: '포트폴리오', yearGoalId: yearId } });
  await request.post('/api/tasks', { data: { id: 't3', title: 'API 만들기', weekStart: '2030-01-07', weekGoalId: 'w3', status: 'done' } });

  await page.goto('/week?w=2030-01-07');
  await expect(cards(page, 'API 만들기')).toContainText('포트폴리오 › 백엔드 취업 › 리드 개발자');

  await page.goto('/goals');
  await expect(page.getByRole('progressbar', { name: '리드 개발자 진행률' })).toHaveAttribute('aria-valuenow', '100');
  page.once('dialog', (d) => {
    expect(d.message()).toContain('연결된 1년 목표 1개');
    void d.accept();
  });
  await saved(page, () => page.getByRole('listitem', { name: '리드 개발자' }).getByRole('button', { name: '삭제' }).click());
  await expect(page.getByRole('listitem', { name: '리드 개발자' })).toHaveCount(0);
  await expect(page.getByRole('listitem', { name: '백엔드 취업' })).not.toContainText('3년 목표');

  await page.goto('/week?w=2030-01-07');
  await expect(cards(page, 'API 만들기')).toContainText('포트폴리오 › 백엔드 취업');
  await expect(cards(page, 'API 만들기')).not.toContainText('리드 개발자');
});

test('검색·필터: 조건을 조합하고, URL 에 남아 새로고침해도 유지된다', async ({ page, request }) => {
  const seed = [
    { id: 's1', title: 'Algorithm 문제 풀기', weekStart: '2030-01-07', priority: 'high', status: 'doing' },
    { id: 's2', title: 'algorithm 복습', weekStart: '2030-01-14', priority: 'high', status: 'todo' },
    { id: 's3', title: '알고리즘 아님', weekStart: '2030-01-14', priority: 'low', status: 'doing' },
    { id: 's4', title: 'algorithm 정리', weekStart: '2030-01-21', priority: 'low', status: 'doing' },
  ];
  for (const t of seed) await request.post('/api/tasks', { data: t });

  await page.goto('/');
  await page.getByRole('navigation').getByRole('link', { name: '전체 할 일' }).click();
  await expect(page.getByTestId('result-count')).toHaveText('4개');

  // 한 글자씩 입력 (실제 타이핑처럼): 한글 검색 후 지우고 영어 검색
  await page.getByLabel('할 일 검색').pressSequentially('알고리즘', { delay: 30 });
  await expect(page.getByLabel('할 일 검색')).toHaveValue('알고리즘');
  await expect(page.getByTestId('result-count')).toHaveText('1개');
  await page.getByLabel('할 일 검색').clear();
  await page.getByLabel('할 일 검색').pressSequentially('ALGORITHM', { delay: 30 });
  await expect(page.getByLabel('할 일 검색')).toHaveValue('ALGORITHM');
  await expect(page.getByTestId('result-count')).toHaveText('3개');
  await page.getByLabel('상태 필터').selectOption('doing');
  await expect(page.getByTestId('result-count')).toHaveText('2개');
  await page.getByLabel('우선순위 필터').selectOption('high');
  await expect(page.getByTestId('result-count')).toHaveText('1개');
  await expect(cards(page, 'Algorithm 문제 풀기')).toHaveCount(1);

  await expect(page).toHaveURL(/q=ALGORITHM/); // 잠시 뒤 URL 에 반영
  await expect(page).toHaveURL(/status=doing/);
  await expect(page).toHaveURL(/priority=high/);
  await page.reload();
  await expect(page.getByLabel('할 일 검색')).toHaveValue('ALGORITHM');
  await expect(page.getByTestId('result-count')).toHaveText('1개');

  await page.getByLabel('마감 필터').selectOption('overdue');
  await expect(page.getByText('조건에 맞는 할 일이 없습니다.')).toBeVisible();

  // 밖에서 URL 이 바뀌면(메뉴 링크로 검색어 없는 /tasks 로 이동) 입력창도 비고, 잠시 뒤 옛 검색어로 되돌려지지 않는다
  await page.getByLabel('할 일 검색').clear();
  await page.getByLabel('할 일 검색').pressSequentially('복습', { delay: 30 });
  await expect(page).toHaveURL(/q=%EB%B3%B5%EC%8A%B5/);
  await page.getByRole('navigation').getByRole('link', { name: '전체 할 일' }).click();
  await expect(page).toHaveURL(/\/tasks$/);
  await expect(page.getByLabel('할 일 검색')).toHaveValue('');
  await page.waitForTimeout(600);
  await expect(page).toHaveURL(/\/tasks$/);
  await expect(page.getByTestId('result-count')).toHaveText('4개');
  await page.getByLabel('할 일 검색').pressSequentially('ALGORITHM', { delay: 30 });
  await page.getByLabel('마감 필터').selectOption('overdue');
  await expect(page.getByText('조건에 맞는 할 일이 없습니다.')).toBeVisible();

  await page.getByRole('button', { name: '조건 지우기' }).click();
  await expect(page.getByTestId('result-count')).toHaveText('4개');

  await page.getByRole('link', { name: /2030\. 1\/21 – 1\/27 주간 계획/ }).click();
  await expect(page).toHaveURL(/\/week\?w=2030-01-21/);
  await expect(cards(page, 'algorithm 정리')).toHaveCount(1);
});

test('검색·필터: 서버 응답이 느려도 연달아 고른 조건이 사라지지 않는다', async ({ page }) => {
  await page.goto('/tasks');
  await expect(page.getByTestId('result-count')).toBeVisible();
  await page.route(/_rsc=/, async (route) => {
    await new Promise((done) => setTimeout(done, 700));
    await route.continue();
  });
  await page.getByLabel('할 일 검색').fill('abc');
  await page.getByLabel('우선순위 필터').selectOption('high');
  await page.getByLabel('상태 필터').selectOption('doing');
  await expect(page).toHaveURL(/q=abc/);
  await page.waitForTimeout(1500); // 늦은 응답이 있다면 도착할 시간
  await expect(page).toHaveURL(/priority=high/);
  await expect(page).toHaveURL(/status=doing/);
  await expect(page.getByLabel('우선순위 필터')).toHaveValue('high');
  await expect(page.getByLabel('상태 필터')).toHaveValue('doing');
});
