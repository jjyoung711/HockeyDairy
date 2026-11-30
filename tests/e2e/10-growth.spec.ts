import { expect, test, type Page } from '@playwright/test';
import { appData, daySheet, editor, seed, training } from './helpers';

/** count개 기록으로 총 minutes분 (기록 하나는 24시간 미만) */
function played(minutes: number, count: number) {
  const each = Math.floor(minutes / count);
  return Array.from({ length: count }, (_, index) =>
    training(`2026-0${1 + (index % 9)}-${String(1 + Math.floor(index / 9)).padStart(2, '0')}`, index % 2 ? 'team-b' : 'team-a', index === count - 1 ? minutes - each * (count - 1) : each),
  );
}

async function card(page: Page) {
  const growth = page.getByTestId('growth-card');
  await growth.scrollIntoViewIfNeeded();
  return growth;
}

test('달력 맨 아래 성장 카드: 236 XP면 Lv.2 하키 어린이, 34%, 136 / 400 XP, 하키 청소년까지 264 XP', async ({ page }) => {
  await seed(page, appData([...played(236 * 60 + 59, 12)]));
  await page.goto('/calendar?month=2026-11');
  const growth = await card(page);
  await expect(growth.getByTestId('growth-name')).toHaveText('Lv.2 하키 어린이');
  await expect(growth.getByTestId('growth-xp')).toHaveText('누적 236 XP');
  await expect(growth.getByTestId('xp-percent')).toHaveText('34%');
  await expect(growth.getByTestId('xp-in-level')).toHaveText('136 / 400 XP');
  await expect(growth.getByTestId('xp-to-next')).toHaveText('하키 청소년까지 264 XP');
  await expect(growth.getByTestId('growth-image')).toHaveAttribute('alt', '하키 어린이');
  // 숫자는 바 한가운데, 이미지는 contain
  const box = await growth.locator('.xp-bar').boundingBox();
  const label = await growth.getByTestId('xp-percent').boundingBox();
  expect(Math.abs((label?.x ?? 0) + (label?.width ?? 0) / 2 - ((box?.x ?? 0) + (box?.width ?? 0) / 2))).toBeLessThan(2);
  await expect(growth.getByTestId('growth-image')).toHaveCSS('object-fit', 'contain');
  // 달을 바꿔도 같은 값
  await page.goto('/calendar?month=2025-03');
  await expect((await card(page)).getByTestId('growth-xp')).toHaveText('누적 236 XP');
});

test('3000 XP부터 Lv.8 하키 선인, 100% · MAX, 다음 단계 안내 없음, 그 뒤에도 XP는 쌓인다', async ({ page }) => {
  await seed(page, appData(played(3105 * 60, 135)));
  await page.goto('/calendar?month=2026-11');
  const growth = await card(page);
  await expect(growth.getByTestId('growth-name')).toHaveText('Lv.8 하키 선인');
  await expect(growth.getByTestId('growth-xp')).toHaveText('누적 3,105 XP');
  await expect(growth.getByTestId('xp-percent')).toHaveText('100% · MAX');
  await expect(growth.getByTestId('xp-to-next')).toHaveCount(0);
});

test('99 XP에서 1시간 30분을 더하면 하키 어린이로 오르고 새 바는 0%, 새로고침해도 축하는 다시 안 나온다', async ({ page }) => {
  await seed(page, appData(played(99 * 60, 5)));
  await page.goto('/calendar?month=2026-11');
  let growth = await card(page);
  await expect(growth.getByTestId('growth-name')).toHaveText('Lv.1 하키 아기');
  await expect(growth.getByTestId('xp-percent')).toHaveText('99%');

  // 달력 위에서 기록을 저장하면 그 자리에서 차오른다
  await page.goto('/calendar?month=2026-11&panel=record&date=2026-11-20&recordId=new');
  await page.getByRole('radio', { name: '블랙핑크' }).click();
  await editor(page).getByRole('button', { name: '저장' }).click();
  await expect(daySheet(page)).toBeVisible();
  await page.keyboard.press('Escape');

  growth = await card(page);
  await expect(growth.getByTestId('growth-name')).toHaveText('Lv.2 하키 어린이', { timeout: 4000 });
  await expect(growth.getByTestId('growth-xp')).toHaveText('누적 100 XP');
  await expect(growth.getByTestId('xp-percent')).toHaveText('0%');
  await expect(growth.getByTestId('xp-to-next')).toHaveText('하키 청소년까지 400 XP');
  await page.reload();
  growth = await card(page);
  await expect(growth.getByTestId('growth-name')).toHaveText('Lv.2 하키 어린이');
  await expect(growth.locator('.growth-sparkle')).toHaveCount(0);
});

test('Lv.1 진행 중에 3시간을 더하면 차오르며 단계를 넘어 정해진 값에 멈춘다', async ({ page }) => {
  await seed(page, appData(played(99 * 60, 5)));
  await page.goto('/calendar?month=2026-11');
  await expect((await card(page)).getByTestId('xp-percent')).toHaveText('99%');
  // 다른 화면에서 기록이 늘어난 뒤 돌아오면 (여기서는 저장소에 직접 3시간 추가)
  await page.evaluate(() => {
    const data = JSON.parse(localStorage.getItem('hockey-journal:data:v1') as string);
    data.records.push({ id: 'extra', kind: 'training', date: '2026-11-21', teamId: 'team-a', totalMinutes: 180, skillMinutes: {}, memo: '', createdAt: '2026-11-21T00:00:00.000Z', updatedAt: '2026-11-21T00:00:00.000Z' });
    localStorage.setItem('hockey-journal:data:v1', JSON.stringify(data));
  });
  await page.reload();
  const growth = await card(page);
  await expect(growth.getByTestId('growth-name')).toHaveText('Lv.2 하키 어린이', { timeout: 4000 });
  await expect(growth.getByTestId('xp-in-level')).toHaveText('2 / 400 XP', { timeout: 4000 });
  await expect(growth.getByTestId('xp-percent')).toHaveText('0%');
});
