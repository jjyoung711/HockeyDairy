import { expect, test } from '@playwright/test';
import { appData, daySheet, editor, expectPath, historyLength, openDay, seed, training } from './helpers';

test('달력 → 날짜 목록 → 기록 편집 → 뒤로 → 날짜 목록 → 뒤로 → 달력', async ({ page }) => {
  await seed(page, appData());
  await page.goto('/calendar?month=2026-11');
  await openDay(page, '2026-11-27');
  await expectPath(page, '/calendar?month=2026-11&panel=day&date=2026-11-27');
  await daySheet(page).getByRole('button', { name: '기록 추가' }).click();
  await expectPath(page, '/calendar?month=2026-11&panel=record&date=2026-11-27&recordId=new');
  await page.goBack();
  await expectPath(page, '/calendar?month=2026-11&panel=day&date=2026-11-27');
  await expect(daySheet(page)).toBeVisible();
  await page.goBack();
  await expectPath(page, '/calendar?month=2026-11');
  await expect(daySheet(page)).toHaveCount(0);
});

test('미저장 편집에서 뒤로가기: 계속 작성하면 URL·초안 유지, 버리면 이동', async ({ page }) => {
  await seed(page, appData());
  await page.goto('/calendar?month=2026-11');
  await openDay(page, '2026-11-12');
  await daySheet(page).getByRole('button', { name: '기록 추가' }).click();
  await page.locator('#record-memo').fill('저장 전 메모');
  await page.goBack();
  const dialog = page.getByRole('alertdialog');
  await expect(dialog).toContainText('변경사항을 버릴까요?');
  await dialog.getByRole('button', { name: '계속 작성' }).click();
  await expectPath(page, '/calendar?month=2026-11&panel=record&date=2026-11-12&recordId=new');
  await expect(page.locator('#record-memo')).toHaveValue('저장 전 메모');

  // 닫기 버튼도 같은 규칙
  await editor(page).getByRole('button', { name: '닫기' }).click();
  await expect(dialog).toBeVisible();
  await dialog.getByRole('button', { name: '버리기' }).click();
  await expectPath(page, '/calendar?month=2026-11&panel=day&date=2026-11-12');
});

test('직접 링크로 연 모달은 닫아도 앱 밖으로 나가지 않고 기본 목적지로 replace', async ({ page }) => {
  const record = training('2026-10-05', 'team-a', 90);
  await seed(page, appData([record]));
  const recordId = record.id;
  await page.goto('about:blank');
  await page.goto(`/calendar?month=2026-11&panel=record&recordId=${recordId}`);
  await expect(editor(page)).toBeVisible();
  const before = await historyLength(page);
  await editor(page).getByRole('button', { name: '닫기' }).click();
  // 기존 기록을 직접 열었으면 그 기록 날짜의 월·목록으로
  await expectPath(page, '/calendar?month=2026-10&panel=day&date=2026-10-05');
  await daySheet(page).getByRole('button', { name: '닫기' }).click();
  await expectPath(page, '/calendar?month=2026-10');
  expect(await historyLength(page)).toBe(before);
  expect(page.url()).toContain('127.0.0.1:4173');
});

test('모달 URL을 새로고침하면 같은 모달이 열리고, 없는 기록은 안내 후 달력으로', async ({ page }) => {
  const record = training('2026-11-05', 'team-a', 75);
  await seed(page, appData([record]));
  await page.goto('/calendar?month=2026-11&panel=day&date=2026-11-05');
  await expect(daySheet(page)).toContainText('블랙핑크');
  await page.reload();
  await expect(daySheet(page)).toContainText('블랙핑크');

  await page.goto(`/calendar?month=2026-11&panel=record&recordId=${record.id}`);
  await expect(page.locator('#record-total-time')).toContainText('15분');
  await page.reload();
  await expect(page.locator('#record-total-time')).toContainText('1시간');

  await page.goto('/calendar?month=2026-11&panel=record&recordId=missing-record');
  await expect(page.getByRole('status').filter({ hasText: '기록을 찾을 수 없어요' })).toBeVisible();
  await expectPath(page, '/calendar?month=2026-11');
});

test('설정 화면 뒤로: 달력에서 왔으면 이전 월 그대로, 직접 열었으면 달력으로 replace', async ({ page }) => {
  await seed(page, appData());
  await page.goto('/calendar?month=2026-11');
  await page.getByRole('button', { name: '이전 달' }).click();
  await expectPath(page, '/calendar?month=2026-10');
  await page.getByRole('button', { name: '설정' }).click();
  await expectPath(page, '/settings');
  await page.getByRole('button', { name: '달력으로 돌아가기' }).first().click();
  await expectPath(page, '/calendar?month=2026-10');

  await page.goto('/settings');
  await page.getByRole('button', { name: '달력으로 돌아가기' }).first().click();
  await expectPath(page, '/calendar?month=2026-11');
});
