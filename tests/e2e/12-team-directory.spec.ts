import { expect, test } from '@playwright/test';
import { appData, daySheet, openDay, readData, seed } from './helpers';

test("팀 이름 칸에 '블'만 쳐도 '블'로 시작하는 하키팀이 아래에 뜨고, 누르면 그 이름으로 정해진다", async ({ page }) => {
  await page.goto('/onboarding/name');
  await page.getByLabel('내 이름', { exact: true }).fill('정지영');
  await page.getByRole('button', { name: '다음' }).click();
  const name = page.locator('#onboarding-team-name');
  await name.fill('블');
  const search = page.getByRole('group', { name: '하키팀 찾기' });
  for (const team of ['블랙나이츠', '블랙머신', '블랙베어스', '블랙폭스', '블랙핑크', '블루베어스', '부산 블루윙스']) await expect(search.getByRole('button', { name: team, exact: true })).toBeVisible();
  // 기본 선택지는 찾는 동안 숨긴다
  await expect(page.getByRole('group', { name: '팀 이름 선택지' })).toHaveCount(0);
  // 띄어쓰기 없이 쳐도
  await name.fill('부산블');
  await expect(search.getByRole('button')).toHaveText(['부산 블루윙스']);
  await name.fill('블루');
  await search.getByRole('button', { name: '블루베어스' }).click();
  await expect(name).toHaveValue('블루베어스');
  // 이름에 맞는 아이콘(곰)·색(파랑)
  await expect(page.getByRole('radiogroup', { name: '팀 아이콘' }).getByRole('radio', { name: '곰' })).toHaveAttribute('aria-checked', 'true');
  await page.getByRole('button', { name: '시작하기' }).click();
  const data = await readData(page);
  expect(data.teams.map((team) => team.name)).toEqual(['블루베어스']);
});

test('경기 상대 팀 칸에서도 글자를 치면 하키팀 목록에서 고를 수 있다', async ({ page }) => {
  await seed(page, appData());
  await page.goto('/calendar?month=2026-11');
  await openDay(page, '2026-11-22');
  await daySheet(page).getByRole('button', { name: '기록 추가' }).click();
  await page.getByRole('radio', { name: '블랙핑크' }).click();
  await page.getByRole('radio', { name: '경기' }).click();
  await page.locator('#record-opponent').fill('트리');
  const chips = page.getByTestId('record-opponent-suggestions');
  await expect(chips.getByRole('button')).toHaveText(['트리걸스']);
  await chips.getByRole('button', { name: '트리걸스' }).click();
  await expect(page.locator('#record-opponent')).toHaveValue('트리걸스');
});
