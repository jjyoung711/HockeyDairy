import { expect, test } from '@playwright/test';
import { appData, readData, seed } from './helpers';

test('복원 전에 줄마다 훈련·경기·삭제를 고르고, 누른 채 끌면 지나간 줄이 한 번에 골라진다', async ({ page }) => {
  await seed(page, appData([]));
  await page.goto('/settings/import');
  await page.locator('#import-text').fill(
    [
      '2025/3/1 블랙핑크 훈련',
      '2025/3/2 블랙핑크 경기 트리걸스 3:0',
      '2025/3/3 노래대회 1시간 30분 [확인]',
      '2025/3/4 영어말하기 대회 1시간 30분 [확인]',
      '2025/3/5 목동 링크 1시간 30분 [확인]',
      '2025/3/6 친선 경기 1시간 [확인]',
    ].join('\n'),
  );
  const preview = page.getByTestId('import-preview');
  // 애매한 일정은 '확인할 일정'에 삭제로 골라져 있고, 하키로 읽은 줄은 읽은 대로
  const doubt = page.getByTestId('review-doubt');
  await expect(doubt).toContainText('확인할 일정 4');
  for (const line of [3, 4, 5, 6]) await expect(preview.locator(`[data-line="${line}"]`).getByRole('radio', { name: '삭제' })).toHaveAttribute('aria-checked', 'true');
  await expect(preview.locator('[data-line="1"]').getByRole('radio', { name: '훈련' })).toHaveAttribute('aria-checked', 'true');
  await expect(preview.locator('[data-line="2"]').getByRole('radio', { name: '경기' })).toHaveAttribute('aria-checked', 'true');
  await expect(page.getByTestId('import-ready-count')).toHaveText('2');

  // 3·4·5번 줄 '훈련'을 누른 채 아래로 끌기
  await preview.locator('[data-line="4"]').evaluate((element) => element.scrollIntoView({ block: 'center' }));
  const from = await preview.locator('[data-line="3"]').getByRole('radio', { name: '훈련' }).boundingBox();
  const to = await preview.locator('[data-line="5"]').getByRole('radio', { name: '훈련' }).boundingBox();
  if (!from || !to) throw new Error('버튼 위치를 못 찾았어요');
  await page.mouse.move(from.x + from.width / 2, from.y + from.height / 2);
  await page.mouse.down();
  await page.mouse.move(to.x + to.width / 2, to.y + to.height / 2, { steps: 4 });
  await page.mouse.up();
  for (const line of [3, 4, 5]) await expect(preview.locator(`[data-line="${line}"]`).getByRole('radio', { name: '훈련' })).toHaveAttribute('aria-checked', 'true');
  await expect(preview.locator('[data-line="6"]').getByRole('radio', { name: '삭제' })).toHaveAttribute('aria-checked', 'true');

  // 하나씩 누르기: 3·4번은 다시 삭제, 6번은 경기
  await preview.locator('[data-line="3"]').getByRole('radio', { name: '삭제' }).click();
  await preview.locator('[data-line="4"]').getByRole('radio', { name: '삭제' }).click();
  await preview.locator('[data-line="6"]').getByRole('radio', { name: '경기' }).click();
  await expect(page.getByTestId('import-ready-count')).toHaveText('4');

  // 그룹 전체 버튼
  await page.getByTestId('review-ready').getByRole('button', { name: '모두 삭제' }).click();
  await expect(page.getByTestId('import-ready-count')).toHaveText('2');
  await page.getByTestId('review-ready').getByRole('button', { name: '모두 훈련' }).click();

  await page.getByRole('button', { name: '기록 4개 넣기' }).click();
  await expect(page.getByText(/기록 4개를 넣었어요/)).toBeVisible();
  const data = await readData(page);
  const undecided = data.teams.find((team) => team.name === '팀 미정');
  expect(data.records.map((record) => [record.date, record.kind, record.teamId, record.totalMinutes])).toEqual([
    ['2025-03-01', 'training', 'team-a', 90],
    ['2025-03-02', 'training', 'team-a', 90],
    ['2025-03-05', 'training', undecided?.id, 90],
    ['2025-03-06', 'match', undecided?.id, 60],
  ]);
  // 경기를 훈련으로 바꾸면 상대·점수는 메모로
  expect(data.records[1]).toMatchObject({ memo: '트리걸스 3:0' });
});
