import { expect, test } from '@playwright/test';
import { appData, editor, expectPath, game, historyLength, seed, TEAM_A, TEAM_B, training } from './helpers';

const records = [
  training('2026-11-01', 'team-a', 90, { outsideEdge: 15, insideEdge: 15, puckHandling: 20, shooting: 10, miniGame: 30 }),
  game('2026-11-01', 'team-a', '레드윙즈', 3, 2, 60),
  game('2026-11-08', 'team-b', '레드윙즈', 1, 4, 60),
  game('2026-11-21', 'team-a', '블루샤크', 2, 2, 45),
  game('2026-11-22', 'team-a', '레드윙즈', 5, 1, 45),
  training('2026-11-23', 'team-b', 125, { goalie: 125 }),
  game('2025-12-20', 'team-a', '레드윙즈', 0, 1, 50),
];

test('한 페이지 리포트: 총·월별·팀별·훈련 항목별 시간과 경기 성적, 연도 전환', async ({ page }) => {
  await seed(page, appData(records));
  await page.goto('/calendar?month=2026-11');
  const overview = page.getByTestId('overview-stats');
  // 90+60+60+45+45+125 = 425분 = 7시간 5분 (기술 시간 중복 없음)
  await expect(overview).toContainText('7시간 5분');
  await expect(overview).toContainText('5일');
  await expect(overview).toContainText('6회');
  await expect(overview).toContainText('3시간 35분'); // 훈련 215분
  await expect(overview).toContainText('3시간 30분'); // 경기 210분

  // 월별: 보고 있는 달을 먼저 보여주고, 막대를 누르면 그 달로
  const months = page.getByTestId('month-stats');
  await expect(page.getByTestId('month-readout')).toContainText('11월');
  await expect(page.getByTestId('month-readout')).toContainText('7시간 5분');
  await expect(months.getByRole('button', { name: /^\d+월/ })).toHaveCount(12);
  await months.getByRole('button', { name: /^10월/ }).click();
  await expect(page.getByTestId('month-readout')).toContainText('기록 없음');

  await expect(page.getByTestId('team-stats')).toContainText('블랙핑크');
  await expect(page.getByTestId('team-stats')).toContainText('4시간');
  // 훈련 항목은 많이 한 순서, 한 번도 안 한 항목은 따로
  const skills = page.getByTestId('skill-stats');
  await expect(skills.locator('[data-skill-stat]').first()).toHaveAttribute('data-skill-stat', 'goalie');
  await expect(skills).toContainText('2시간 5분');
  await expect(skills).toContainText('안 한 항목');

  await expect(page.getByTestId('games-count')).toHaveText('4');
  await expect(page.getByTestId('wins-count')).toHaveText('2');
  await expect(page.getByTestId('win-rate')).toHaveText('50.0%');
  await expect(page.getByTestId('loss-rate')).toHaveText('25.0%');
  await expect(page.getByTestId('draw-rate')).toHaveText('25.0%');

  // 연도 전환은 같은 화면 안에서 (주소·이력 그대로)
  const before = await historyLength(page);
  await page.getByRole('button', { name: '이전 연도' }).click();
  await expect(page.getByTestId('stats-year')).toHaveText('2025년 통계');
  await expect(page.getByTestId('overview-stats')).toContainText('50분');
  await expect(page.getByTestId('games-count')).toHaveText('1');
  await expect(page.getByTestId('win-rate')).toHaveText('0.0%');
  await page.getByRole('button', { name: '다음 연도' }).click();
  await expect(page.getByTestId('stats-year')).toHaveText('2026년 통계');
  await expectPath(page, '/calendar?month=2026-11');

  // 내 팀 필터 → 경기 성적·상대 팀별 성적·목록에 함께 적용
  await page.getByRole('radiogroup', { name: '내 팀' }).getByRole('radio', { name: TEAM_B.name }).click();
  await expect(page.getByTestId('games-count')).toHaveText('1');
  await expect(page.getByTestId('opponent-stats')).toContainText('1경기 · 0승 0무 1패');
  await expect(page.getByTestId('match-history').locator('.history-item')).toHaveCount(1);
  await page.getByRole('radiogroup', { name: '내 팀' }).getByRole('radio', { name: TEAM_A.name }).click();
  await expect(page.getByTestId('games-count')).toHaveText('3');
  await expect(page.getByTestId('match-history').locator('.history-item')).toHaveCount(3);
  expect(await historyLength(page)).toBe(before);

  // 경기·대회 구분 없음, 별도 통계 메뉴 없음
  await expect(page.locator('body')).not.toContainText('대회');
  await page.goto('/settings');
  await expect(page.getByRole('button', { name: /통계/ })).toHaveCount(0);
});

test('리포트에서 연 기록을 고치면 같은 화면으로 돌아와 다시 계산하고, 예전 통계 주소는 달력으로 넘어간다', async ({ page }) => {
  await seed(page, appData(records));
  await page.goto('/calendar?month=2026-11');
  await page.getByRole('radiogroup', { name: '내 팀' }).getByRole('radio', { name: TEAM_A.name }).click();
  await page.getByTestId('match-history').locator('.history-item').first().click();
  await expect(editor(page)).toBeVisible();
  await expectPath(page, `/calendar?month=2026-11&panel=record&recordId=${records[4]?.id}`);
  for (let index = 0; index < 5; index += 1) await page.getByRole('button', { name: /레드윙즈 점수 1점 올리기/ }).click();
  await expect(page.getByTestId('match-result')).toContainText('패');
  await editor(page).getByRole('button', { name: '저장' }).click();
  await expectPath(page, '/calendar?month=2026-11');
  await expect(page.getByTestId('wins-count')).toHaveText('1');
  await expect(page.getByTestId('losses-count')).toHaveText('1');

  // 예전 통계 편집 주소 → 그 기록의 달 편집 화면
  await page.goto(`/statistics?year=2026&matchTeam=all&panel=record&recordId=${records[2]?.id}`);
  await expectPath(page, `/calendar?month=2026-11&panel=record&recordId=${records[2]?.id}`);
  await expect(editor(page)).toBeVisible();
  // 예전 연도 주소 → 그해 12월 달력
  await page.goto('/statistics?year=2025&matchTeam=ghost&matchKind=match');
  await expectPath(page, '/calendar?month=2025-12');
  await expect(page.getByTestId('stats-year')).toHaveText('2025년 통계');
});

test('경기가 없으면 0으로 나누지 않고 안내를 보여준다', async ({ page }) => {
  await seed(page, appData([training('2026-11-01', 'team-a', 60)]));
  await page.goto('/calendar?month=2026-11');
  await expect(page.getByTestId('match-overview')).toContainText('아직 경기 기록이 없어요');
  await expect(page.locator('body')).not.toContainText('NaN');
  await expect(page.locator('body')).not.toContainText('Infinity');
});

test('달력 아래로 스크롤하면 보고 있는 달의 연도 통계가 이어지고, 경기는 빨간 박스로 보인다', async ({ page }) => {
  await seed(page, appData(records));
  await page.goto('/calendar?month=2026-11');

  // 경기 칸은 팀 색 대신 빨간 박스, 훈련은 팀 색
  const matchChip = page.locator('[data-date="2026-11-08"] .cal-chip--match');
  await expect(matchChip).toHaveCSS('background-color', 'rgb(207, 46, 46)');
  await expect(page.locator('[data-date="2026-11-23"] .cal-chip--training')).not.toHaveCSS('background-color', 'rgb(207, 46, 46)');

  const stats = page.getByTestId('calendar-statistics');
  await stats.scrollIntoViewIfNeeded();
  await expect(stats.getByRole('heading', { name: '2026년 통계' })).toBeVisible();
  await expect(stats.getByTestId('overview-stats')).toContainText('7시간 5분');
  await expect(stats.getByTestId('skill-stats')).toContainText('2시간 5분');
  await expect(stats.getByTestId('games-count')).toHaveText('4');

  // 내 팀 선택은 이 화면 안에서만 바뀌고 주소는 그대로
  await stats.getByRole('radiogroup', { name: '내 팀' }).getByRole('radio', { name: TEAM_B.name }).click();
  await expect(stats.getByTestId('games-count')).toHaveText('1');
  await expectPath(page, '/calendar?month=2026-11');

  // 경기 목록에서 기록을 열고 닫으면 달력으로 돌아온다
  await stats.getByTestId('match-history').locator('.history-item').first().click();
  await expect(editor(page)).toBeVisible();
  await expectPath(page, `/calendar?month=2026-11&panel=record&recordId=${records[2]?.id}`);
  await page.goBack();
  await expect(editor(page)).toHaveCount(0);
  await expectPath(page, '/calendar?month=2026-11');

  // 다른 해의 달로 가면 그해 통계로 바뀐다
  await page.goto('/calendar?month=2025-12');
  await expect(page.getByTestId('calendar-statistics').getByRole('heading', { name: '2025년 통계' })).toBeVisible();
  await expect(page.getByTestId('calendar-statistics').getByTestId('games-count')).toHaveText('1');
});
