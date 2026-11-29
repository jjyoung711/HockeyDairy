import { expect, test } from '@playwright/test';
import { expectPath, fixClock, readData } from './helpers';

test('시작 화면 → 이름 → 팀 등록 → 달력, 재방문 시 등록 화면 없이 달력', async ({ page }) => {
  await fixClock(page);
  const started = Date.now();
  await page.goto('/');
  await expect(page.getByTestId('splash')).toBeVisible();
  await expect(page.getByTestId('splash').getByRole('img', { name: '나의 하키일지' })).toBeVisible();
  await expectPath(page, '/onboarding/name');
  expect(Date.now() - started).toBeLessThan(2500);

  // 빈 이름·공백만으로는 진행 불가
  const next = page.getByRole('button', { name: '다음' });
  await expect(page.getByLabel('내 이름')).toHaveAttribute('placeholder', '정지영');
  await expect(next).toBeDisabled();
  await page.getByLabel('내 이름').fill('   ');
  await expect(next).toBeDisabled();
  await page.getByLabel('내 이름').fill('  유정수  ');
  await expect(next).toBeEnabled();
  await next.click();
  await expectPath(page, '/onboarding/teams');
  await expect(page.getByRole('heading', { name: '어느 팀에서 뛰나요?' })).toBeVisible();

  // 첫 팀: 기본 1시간 30분
  await page.locator('#onboarding-team-name').fill('블랙핑크');
  await expect(page.locator('#onboarding-team-time')).toContainText('1시간');
  await expect(page.locator('#onboarding-team-time')).toContainText('30분');
  await page.getByRole('button', { name: '팀 추가' }).click();
  await expect(page.getByRole('list', { name: '등록한 팀' })).toContainText('블랙핑크');

  // 둘째 팀: 휠(키보드)로 1시간 0분
  await page.locator('#onboarding-team-name').fill('화이트베어스');
  await page.locator('#onboarding-team-time').click();
  const minutes = page.getByRole('spinbutton', { name: '기본 운동 시간 분' });
  await minutes.focus();
  await minutes.press('Home');
  await expect(page.locator('#onboarding-team-time')).toContainText('0분');
  await page.getByRole('button', { name: '완료' }).click();
  await page.getByRole('button', { name: '팀 추가' }).click();
  await expect(page.getByRole('list', { name: '등록한 팀' })).toContainText('1시간');

  await page.getByRole('button', { name: '시작하기' }).click();
  await expectPath(page, '/calendar?month=2026-11');
  await expect(page.getByRole('heading', { name: '유정수님의 하키 기록' })).toBeVisible();

  const saved = await readData(page);
  expect(saved.onboarded).toBe(true);
  expect(saved.user.name).toBe('유정수');
  expect(saved.teams.map((team) => [team.name, team.defaultMinutes])).toEqual([
    ['블랙핑크', 90],
    ['화이트베어스', 60],
  ]);

  // 새로고침·재방문
  await page.reload();
  await expectPath(page, '/calendar?month=2026-11');
  await page.goto('/');
  await expect(page.getByTestId('splash')).toBeVisible();
  await expectPath(page, '/calendar?month=2026-11');
  await expect(page.getByTestId('onboarding-name')).toHaveCount(0);
});

test('등록 전 기록 URL로 들어오면 등록 후 원래 경로로 돌아간다 (외부 returnTo는 거부)', async ({ page }) => {
  await fixClock(page);
  await page.goto('/statistics?year=2025');
  await expectPath(page, `/onboarding/name?returnTo=${encodeURIComponent('/statistics?year=2025')}`);

  await page.goto('/onboarding/name?returnTo=https%3A%2F%2Fevil.example%2F');
  await expectPath(page, '/onboarding/name');

  await page.goto('/statistics?year=2025');
  await page.getByLabel('내 이름').fill('김하키');
  await page.getByRole('button', { name: '다음' }).click();
  await page.locator('#onboarding-team-name').fill('블랙핑크');
  // 팀 추가를 누르지 않아도 입력 중인 팀으로 시작할 수 있다
  await page.getByRole('button', { name: '시작하기' }).click();
  // 통계는 메인 달력 아래로 합쳤으므로 예전 통계 주소는 그해의 달력으로 넘어간다
  await expectPath(page, '/calendar?month=2025-12');
  await expect(page.getByTestId('stats-year')).toHaveText('2025년 통계');
});
