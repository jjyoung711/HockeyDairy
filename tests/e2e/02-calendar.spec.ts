import { expect, test } from '@playwright/test';
import { appData, expectPath, game, historyLength, noHorizontalOverflow, seed, training } from './helpers';

test('2026년 11월 1일은 일요일 칸, 요일 색, 오늘 표시, 월 이동은 이력을 늘리지 않는다', async ({ page }) => {
  await seed(page, appData([training('2026-11-03', 'team-a', 90)]));
  await page.goto('/calendar');
  await expectPath(page, '/calendar?month=2026-11');

  const weekdays = await page.locator('.cal-weekday').allTextContents();
  expect(weekdays).toEqual(['일', '월', '화', '수', '목', '금', '토']);
  const firstWeek = page.locator('.cal-week').first().locator('> *');
  await expect(firstWeek.first()).toHaveAttribute('data-date', '2026-11-01');

  const sundayColor = await page.locator('[data-date="2026-11-01"] .cal-date').evaluate((el) => getComputedStyle(el).color);
  const saturdayColor = await page.locator('[data-date="2026-11-07"] .cal-date').evaluate((el) => getComputedStyle(el).color);
  expect(sundayColor).toBe('rgb(211, 58, 58)');
  expect(saturdayColor).toBe('rgb(37, 99, 235)');
  await expect(page.locator('[data-date="2026-11-27"]')).toHaveClass(/is-today/);

  // 기록 없는 날은 비워 두고, 오늘 칸에만 연필 (등록 글자 반복 없음), 기록 있는 날: 팀·시간
  await expect(page.locator('[data-date="2026-11-02"] .cal-pencil')).toHaveCount(0);
  await expect(page.locator('[data-date="2026-11-27"] .cal-pencil')).toHaveCount(1);
  // 이번 달을 볼 때는 '오늘' 단추가 숨는다
  await expect(page.getByRole('button', { name: '오늘', exact: true })).toBeHidden();
  await expect(page.getByTestId('calendar-grid')).not.toContainText('등록');
  // 달력 칸에는 팀 이름 없이 팀 아이콘만. 이름은 칸 버튼의 접근성 이름에, '팀 정보'를 누르면 펼쳐진다
  const chip = page.locator('[data-date="2026-11-03"] .cal-chip').first();
  await expect(chip.locator('svg')).toHaveCount(1);
  await expect(page.getByTestId('calendar-grid')).not.toContainText('블랙핑크');
  await expect(page.locator('[data-date="2026-11-03"] .cal-cell-hit')).toHaveAttribute('aria-label', /블랙핑크/);
  await expect(page.locator('[data-date="2026-11-03"]')).toContainText('90분');
  // 팀 정보: 누르면 아이콘 + 팀 이름, 다시 누르면 접힘
  const teamInfo = page.getByRole('button', { name: '팀 정보' });
  await expect(page.getByTestId('team-legend')).toHaveCount(0);
  await teamInfo.click();
  await expect(teamInfo).toHaveAttribute('aria-expanded', 'true');
  await expect(page.getByTestId('team-legend').locator('li')).toHaveText(['블랙핑크', '화이트베어스']);
  await expect(page.getByTestId('team-legend').locator('li').first().locator('svg')).toHaveCount(1);
  await teamInfo.click();
  await expect(page.getByTestId('team-legend')).toHaveCount(0);

  // 칸 안의 팀 아이콘을 눌러도 그날 기록이 열린다 (아이콘 자리를 누르면 칸이 눌림)
  await chip.click({ force: true });
  await expectPath(page, '/calendar?month=2026-11&panel=day&date=2026-11-03');
  await page.goBack();
  await expectPath(page, '/calendar?month=2026-11');

  const before = await historyLength(page);
  await page.getByRole('button', { name: '이전 달' }).click();
  await expectPath(page, '/calendar?month=2026-10');
  // 2026년 10월 1일은 목요일
  const octFirst = page.locator('.cal-week').first().locator('> *').nth(4);
  await expect(octFirst).toHaveAttribute('data-date', '2026-10-01');
  await page.getByRole('button', { name: '다음 달' }).click();
  await page.getByRole('button', { name: '다음 달' }).click();
  await expectPath(page, '/calendar?month=2026-12');
  await expect(page.locator('.cal-week').first().locator('> *').nth(2)).toHaveAttribute('data-date', '2026-12-01');
  await page.getByRole('button', { name: '오늘', exact: true }).click();
  await expectPath(page, '/calendar?month=2026-11');
  expect(await historyLength(page)).toBe(before);
});

test('기록이 많아도 칸 높이가 그대로이고 +N으로 나머지를 알린다, 320px에서도 가로 스크롤 없음', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 });
  await seed(
    page,
    appData([
      training('2026-11-21', 'team-a', 40),
      game('2026-11-21', 'team-a', '썬더볼트', 2, 1, 45),
      game('2026-11-21', 'team-a', '아이언맨스', 1, 2, 45),
      game('2026-11-21', 'team-b', '레드윙즈', 3, 3, 50),
    ]),
  );
  await page.goto('/calendar?month=2026-11');
  const busy = page.locator('[data-date="2026-11-21"]');
  const quiet = page.locator('[data-date="2026-11-20"]');
  await expect(busy.locator('.cal-more')).toHaveText('+2');
  await expect(busy).toContainText('승');
  const busyBox = await busy.boundingBox();
  const quietBox = await quiet.boundingBox();
  expect(busyBox?.height).toBe(quietBox?.height);
  await noHorizontalOverflow(page);
});

test('잘못된 월 주소는 정리하고 알 수 없는 경로는 안내 화면', async ({ page }) => {
  await seed(page, appData());
  await page.goto('/calendar?month=2026-13');
  await expectPath(page, '/calendar?month=2026-11');
  await page.goto('/nope/path');
  await expect(page.getByTestId('not-found')).toBeVisible();
});

test('통계 맨 위 지금까지: 하키 몇 년 몇 개월 · 총 횟수 · 총 시간, 연도를 바꿔도 그대로', async ({ page }) => {
  await seed(page, appData([training('2024-03-10', 'team-a', 90), training('2026-11-02', 'team-a', 60), training('2026-11-03', 'team-b', 30)]));
  await page.goto('/calendar?month=2026-11');
  const life = page.getByTestId('lifetime-stats');
  await expect(life.getByTestId('lifetime-period')).toContainText('하키 2년 8개월');
  await expect(life.getByTestId('lifetime-count')).toHaveText('3회');
  await expect(life.getByTestId('lifetime-time')).toHaveText('3시간');
  await page.getByRole('button', { name: '이전 연도' }).click();
  await expect(life.getByTestId('lifetime-count')).toHaveText('3회');
  // 시간 옆에 횟수
  await page.getByRole('button', { name: '다음 연도' }).click();
  await expect(page.locator('.split-legend')).toContainText('2회');
});

test('팀 정보에서 팀 이름을 누르면 달력·이달 요약에 그 팀 기록만, 다시 누르거나 팀 정보를 닫으면 모두', async ({ page }) => {
  await seed(page, appData([training('2026-11-03', 'team-a', 90), training('2026-11-04', 'team-b', 60), game('2026-11-05', 'team-a', '트리걸스', 3, 1)]));
  await page.goto('/calendar?month=2026-11');
  const cell = (date: string) => page.locator(`[data-date="${date}"] .cal-chip`);
  await expect(cell('2026-11-04')).toHaveCount(1);
  await page.getByRole('button', { name: '팀 정보' }).click();
  const legend = page.getByTestId('team-legend');
  await legend.getByRole('button', { name: '블랙핑크' }).click();
  await expect(legend.getByRole('button', { name: '블랙핑크' })).toHaveAttribute('aria-pressed', 'true');
  await expect(cell('2026-11-03')).toHaveCount(1);
  await expect(cell('2026-11-05')).toHaveCount(1);
  await expect(cell('2026-11-04')).toHaveCount(0);
  // 다른 팀으로 바꾸기
  await legend.getByRole('button', { name: '화이트베어스' }).click();
  await expect(cell('2026-11-03')).toHaveCount(0);
  await expect(cell('2026-11-04')).toHaveCount(1);
  // 한 번 더 누르면 모두
  await legend.getByRole('button', { name: '화이트베어스' }).click();
  await expect(cell('2026-11-03')).toHaveCount(1);
  await expect(cell('2026-11-04')).toHaveCount(1);
  // 팀을 고른 채 팀 정보를 닫으면 모두
  await legend.getByRole('button', { name: '블랙핑크' }).click();
  await expect(cell('2026-11-04')).toHaveCount(0);
  await page.getByRole('button', { name: '팀 정보' }).click();
  await expect(cell('2026-11-04')).toHaveCount(1);
});
