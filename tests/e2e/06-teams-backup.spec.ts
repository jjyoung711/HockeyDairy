import { readFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { expect, test } from '@playwright/test';
import { appData, daySheet, editor, expectPath, fixClock, game, openDay, readData, seed, training } from './helpers';

test('팀 이름 변경·기본 시간 변경·숨기기: 기록 연결과 통계 유지, 새 기록 목록에서만 제외', async ({ page }) => {
  await seed(page, appData([training('2026-11-02', 'team-b', 45), game('2026-11-03', 'team-b', '레드윙즈', 2, 1, 50)]));
  await page.goto('/settings/teams');
  await page.getByRole('button', { name: /화이트베어스/ }).click();
  await expectPath(page, '/settings/teams?panel=team&teamId=team-b');
  await page.locator('#team-editor-name').fill('화이트베어스 B');
  await page.locator('#team-editor-time').click();
  await page.getByRole('spinbutton', { name: '기본 운동 시간 시간' }).focus();
  await page.getByRole('spinbutton', { name: '기본 운동 시간 시간' }).press('ArrowUp');
  await expect(page.locator('#team-editor-time')).toContainText('2시간');
  // 팀 아이콘(모양) 고르기
  await page.getByRole('radiogroup', { name: '팀 아이콘' }).getByRole('radio', { name: '별' }).click();
  await page.getByRole('switch', { name: '팀 숨기기' }).click();
  await page.getByTestId('team-editor').getByRole('button', { name: '저장' }).click();
  await expectPath(page, '/settings/teams');
  await expect(page.getByRole('heading', { name: '숨긴 팀' })).toBeVisible();

  const data = await readData(page);
  const team = data.teams.find((item) => item.id === 'team-b');
  expect(team).toMatchObject({ name: '화이트베어스 B', icon: 'star', defaultMinutes: 120, active: false });
  // 아이콘이 없던 예전 팀 '블랙핑크'는 기본 선택지대로 분홍 하트가 된다
  expect(data.teams.find((item) => item.id === 'team-a')).toMatchObject({ icon: 'heart', color: '#ee7fac' });
  expect(data.records.map((record) => [record.teamId, record.totalMinutes])).toEqual([
    ['team-b', 45],
    ['team-b', 50],
  ]);

  // 달력·통계에는 새 이름으로 남는다
  await page.goto('/calendar?month=2026-11');
  await expect(page.locator('[data-date="2026-11-02"] .cal-cell-hit')).toHaveAttribute('aria-label', /화이트베어스 B/);
  // 숨긴 팀도 이 달에 기록이 있으면 팀 정보에 보인다
  await page.getByRole('button', { name: '팀 정보' }).click();
  await expect(page.getByTestId('team-legend')).toContainText('화이트베어스 B');
  await expect(page.getByTestId('team-stats')).toContainText('화이트베어스 B');
  await expect(page.getByTestId('team-stats').getByRole('img', { name: '숨긴 팀' })).toHaveCount(1);

  // 새 기록에는 숨긴 팀이 없고 (활동 팀이 하나뿐이라 자동 선택), 기존 기록 수정 시에는 표시
  await page.goto('/calendar?month=2026-11');
  await openDay(page, '2026-11-02');
  await daySheet(page).getByRole('button', { name: '기록 추가' }).click();
  await expect(editor(page).getByRole('radio', { name: /화이트베어스 B/ })).toHaveCount(0);
  await expect(editor(page).getByRole('radio', { name: '블랙핑크' })).toHaveAttribute('aria-checked', 'true');
  await expect(page.locator('#record-total-time')).toContainText('30분');
  await page.goBack();
  await daySheet(page).locator('.record-card').click();
  await expect(editor(page).getByRole('radio', { name: /화이트베어스 B/ })).toHaveAttribute('aria-checked', 'true');
  await expect(page.locator('#record-total-time')).toContainText('45분');
});

test('이름 수정은 짧은 모달로, 달력 제목에 바로 반영된다', async ({ page }) => {
  await seed(page, appData());
  await page.goto('/settings');
  // 이름 옆 연필: 이름을 누르면 바로 수정
  await expect(page.locator('.settings-profile .settings-edit svg')).toHaveCount(1);
  await page.getByRole('button', { name: /이름 수정/ }).click();
  await expectPath(page, '/settings?panel=profile');
  await page.getByTestId('profile-dialog').getByLabel('내 이름', { exact: true }).fill('  박코치 ');
  await page.getByTestId('profile-dialog').getByRole('button', { name: '저장' }).click();
  await expectPath(page, '/settings');
  await page.getByRole('button', { name: '달력으로 돌아가기' }).first().click();
  await expect(page.getByRole('heading', { name: '박코치님의 하키 기록' })).toBeVisible();
});

test('백업 파일로 저장·복원, 잘못된 파일은 기존 데이터를 지킨다, 새 기기에서도 복원', async ({ page, browser }) => {
  const first = training('2026-11-02', 'team-a', 90);
  await seed(page, appData([first, game('2026-11-03', 'team-a', '레드윙즈', 2, 1, 50)]));
  await page.goto('/settings/data');
  await expect(page.getByTestId('storage-notice')).toHaveText('기록은 이 기기에만 저장돼요. 기기를 바꾸기 전에 백업하세요.');

  const downloadPromise = page.waitForEvent('download');
  await page.getByRole('button', { name: '파일로 저장' }).click();
  const download = await downloadPromise;
  expect(download.suggestedFilename()).toBe('hockey-journal-backup-2026-11-27.json');
  // 결과 폴더 이름에 한글이 들어가므로 ASCII 경로에 저장해 파일 선택에 사용
  const backupPath = join(tmpdir(), `hockey-journal-e2e-${Date.now()}.json`);
  await download.saveAs(backupPath);
  const backup = JSON.parse(await readFile(backupPath, 'utf8'));
  expect(backup.data).toEqual(await readData(page));

  // 잘못된 파일
  await page.getByTestId('backup-file-input').setInputFiles({ name: 'broken.json', mimeType: 'application/json', buffer: Buffer.from('{"app":"hockey-journal","formatVersion":1,"data":{"schemaVersion":1}}') });
  await expect(page.getByTestId('restore-error')).toContainText('지금 데이터는 그대로예요');
  expect((await readData(page)).records).toHaveLength(2);

  // 데이터를 바꾼 뒤 백업으로 복원 (확인창을 거친다)
  await page.goto(`/calendar?month=2026-11&panel=record&recordId=${first.id}`);
  await editor(page).getByRole('button', { name: '삭제' }).click();
  await page.getByRole('alertdialog').getByRole('button', { name: '삭제' }).click();
  expect((await readData(page)).records).toHaveLength(1);
  await page.goto('/settings/data');
  await page.getByTestId('backup-file-input').setInputFiles(backupPath);
  await expect(page.getByTestId('restore-preview')).toContainText('2개');
  await page.getByRole('button', { name: '이 백업으로 복원' }).click();
  await expect(page.getByRole('alertdialog')).toContainText('백업으로 복원할까요?');
  await page.getByRole('alertdialog').getByRole('button', { name: '복원' }).click();
  await expect.poll(async () => (await readData(page)).records.length).toBe(2);

  // 새 기기: 등록 화면에서 바로 복원
  const fresh = await browser.newContext({ viewport: { width: 375, height: 760 }, isMobile: true, hasTouch: true, locale: 'ko-KR', timezoneId: 'Asia/Seoul' });
  const other = await fresh.newPage();
  await fixClock(other);
  await other.goto('/');
  await expectPath(other, '/onboarding/name');
  await other.getByRole('link', { name: '백업으로 복원' }).click();
  await expectPath(other, '/settings/data');
  await other.getByTestId('backup-file-input').setInputFiles(backupPath);
  await other.getByRole('button', { name: '이 백업으로 복원' }).click();
  await other.getByRole('alertdialog').getByRole('button', { name: '복원' }).click();
  await expectPath(other, '/calendar?month=2026-11');
  await expect(other.getByRole('heading', { name: '유정수님의 하키 기록' })).toBeVisible();
  await expect(other.locator('[data-date="2026-11-03"]')).toContainText('승');
  await fresh.close();
});

test('팀 이름 선택지를 누르면 그 팀의 아이콘·색이 함께 정해진다 (블랙핑크 = 분홍 하트)', async ({ page }) => {
  await fixClock(page);
  await page.goto('/favicon.png');
  await page.evaluate(() => localStorage.clear());
  await page.goto('/onboarding/name');
  await page.getByLabel('내 이름', { exact: true }).fill('정지영');
  await page.getByRole('button', { name: '다음' }).click();
  await page.getByRole('group', { name: '팀 이름 선택지' }).getByRole('button', { name: '블랙핑크' }).click();
  await expect(page.locator('#onboarding-team-name')).toHaveValue('블랙핑크');
  await expect(page.getByRole('radiogroup', { name: '팀 아이콘' }).getByRole('radio', { name: '하트' })).toHaveAttribute('aria-checked', 'true');
  await expect(page.getByRole('radiogroup', { name: '팀 색상' }).getByRole('radio', { name: '분홍' })).toHaveAttribute('aria-checked', 'true');
  await page.getByRole('button', { name: '팀 추가' }).click();
  // 이미 고른 이름은 다시 고를 수 없다
  await expect(page.getByRole('group', { name: '팀 이름 선택지' }).getByRole('button', { name: '블랙핑크' })).toBeDisabled();
  await page.getByRole('group', { name: '팀 이름 선택지' }).getByRole('button', { name: '캐피탈스' }).click();
  await expect(page.getByRole('radiogroup', { name: '팀 색상' }).getByRole('radio', { name: '검정' })).toHaveAttribute('aria-checked', 'true');
  await page.getByRole('button', { name: '시작하기' }).click();
  await expectPath(page, '/calendar?month=2026-11');
  const data = await readData(page);
  expect(data.teams.map((team) => [team.name, (team as unknown as { icon: string }).icon, team.color])).toEqual([
    ['블랙핑크', 'heart', '#ee7fac'],
    ['캐피탈스', 'circle', '#1f2329'],
  ]);
  // 예시 데이터로 둘러보기는 없다
  await page.goto('/favicon.png');
  await page.evaluate(() => localStorage.clear());
  await page.goto('/onboarding/name');
  await expect(page.getByText('예시 데이터')).toHaveCount(0);
});

test('설정의 처음부터 다시: 확인하면 이름·팀·기록을 모두 지우고 처음 등록 화면으로', async ({ page }) => {
  await seed(page, appData([training('2025-03-01', 'team-a', 90)]));
  await page.goto('/settings');
  await page.getByRole('button', { name: /처음부터 다시/ }).click();
  const dialog = page.getByRole('alertdialog').or(page.getByRole('dialog'));
  await expect(dialog).toContainText('기록 1개');
  await dialog.getByRole('button', { name: '취소' }).click();
  expect((await readData(page)).records).toHaveLength(1);
  await page.getByRole('button', { name: /처음부터 다시/ }).click();
  await dialog.getByRole('button', { name: '모두 지우기' }).click();
  await expect(page).toHaveURL(/onboarding/);
  const data = await readData(page);
  expect(data.records).toHaveLength(0);
  expect(data.teams).toHaveLength(0);
});
