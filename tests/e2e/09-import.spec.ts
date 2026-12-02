import { expect, test } from '@playwright/test';
import { appData, expectPath, game, readData, seed, training } from './helpers';

test('기록 입력: 붙여 넣으면 줄마다 읽어 미리 보여주고, 처음 보는 팀은 새 팀으로 만들어 한 번에 넣는다', async ({ page }) => {
  // 3/8에는 점수 없는 경기 일정이 있다 (점수는 나중에 넣는다)
  const scheduled = { ...game('2025-03-08', 'team-a', '상대 미정', 0, 0), myScore: null, opponentScore: null };
  await seed(page, appData([training('2025-03-01', 'team-a', 90), scheduled]));
  await page.goto('/calendar?month=2026-11');
  await page.getByRole('button', { name: '설정' }).click();
  await page.getByRole('button', { name: /기록 입력/ }).click();
  await expectPath(page, '/settings/import');

  const importPage = page.getByTestId('import-page');
  await expect(importPage.locator('.import-team-chip')).toHaveText(['블랙핑크', '화이트베어스']);
  // 예시는 내 팀 이름으로
  await expect(page.getByTestId('import-example')).toContainText('2025/3/1 블랙핑크');
  const submit = importPage.getByRole('button', { name: /넣기$/ });
  await expect(submit).toBeDisabled();

  await page.locator('#import-text').fill(
    [
      '2025/3/1 블랙핑크', // 이미 있음
      '2025/3/4 화이트 베어스 1시간 슈팅 스탑',
      '2025.3.8 (토) 블랙핑크 경기 레드윙즈 3:2 첫 승',
      '2025/3/9 퀸즈', // 처음 보는 팀 → 새 팀
      '3/15 블랙핑크 스케이팅 위주',
      '2026/11/1 블랙핑크',
    ].join('\n'),
  );
  const preview = page.getByTestId('import-preview');
  await expect(page.getByTestId('import-ready-count')).toHaveText('5');
  await expect(preview).not.toContainText('못 읽은 줄');
  await expect(preview).toContainText('이미 있는 기록 1');
  const newTeams = page.getByTestId('import-new-teams');
  await expect(newTeams).toContainText('처음 보는 팀 1개');
  await expect(newTeams.getByRole('radio', { name: '새 팀으로 등록' })).toHaveAttribute('aria-checked', 'true');
  await expect(preview.locator('[data-line="4"]')).toContainText('퀸즈새 팀');
  // 팀 미정으로 바꾸면 팀 이름은 메모로
  await newTeams.getByRole('radio', { name: '팀 미정으로' }).click();
  await expect(preview.locator('[data-line="4"]')).toContainText('팀 미정');
  await expect(preview.locator('[data-line="4"]')).toContainText('퀸즈');
  await newTeams.getByRole('radio', { name: '새 팀으로 등록' }).click();
  await expect(preview.locator('[data-line="1"]')).toContainText('이미 달력에 있어요');
  await expect(preview.locator('[data-line="3"]')).toContainText('승 3:2');
  await expect(preview.locator('[data-line="3"]')).toContainText('vs 레드윙즈');
  await expect(preview.locator('[data-line="3"]')).toContainText('점수 추가');
  await expect(preview.locator('[data-line="2"]')).toContainText('스탑 · 슈팅');

  await expect(preview).toContainText('2025~2026년');
  // 미리보기가 곧 확인 단계: 한 번 누르면 바로 넣는다
  await expect(submit).toHaveText('기록 5개 넣기');
  await submit.click();

  // 가장 최근 기록의 달로 이동
  await expectPath(page, '/calendar?month=2026-11');
  await expect(page.getByText('기록 4개를 넣었어요 · 경기 1개에 점수를 넣었어요 · 새 팀 1개')).toBeVisible();
  const data = await readData(page);
  expect(data.records).toHaveLength(6);
  const queens = data.teams.find((team) => team.name === '퀸즈');
  expect(queens).toMatchObject({ icon: 'crown', active: true });
  // 3/8 경기 일정에 점수·상대가 들어가고, 나머지는 새 기록
  expect(data.records[1]).toEqual(expect.objectContaining({ kind: 'match', date: '2025-03-08', teamId: 'team-a', opponentName: '레드윙즈', myScore: 3, opponentScore: 2, memo: '첫 승' }));
  expect(data.records.slice(2)).toEqual([
    expect.objectContaining({ kind: 'training', date: '2025-03-04', teamId: 'team-b', totalMinutes: 60, skillMinutes: { stop: 0, shooting: 0 } }),
    expect.objectContaining({ kind: 'training', date: '2025-03-09', teamId: queens?.id }),
    expect.objectContaining({ kind: 'training', date: '2025-03-15', teamId: 'team-a', totalMinutes: 90, memo: '위주', skillMinutes: { skating: 0 } }),
    expect.objectContaining({ kind: 'training', date: '2026-11-01', teamId: 'team-a' }),
  ]);

  // 지난해 달력에도 들어가 있다
  await page.goto('/calendar?month=2025-03');
  await expect(page.locator('[data-date="2025-03-08"] .cal-chip--match')).toHaveCount(1);
  await expect(page.locator('[data-date="2025-03-04"] .cal-chip')).toHaveCount(1);
});

test('넣은 뒤 잠깐 뜨는 되돌리기로 방금 넣은 기록만 뺀다', async ({ page }) => {
  await seed(page, appData([training('2025-03-01', 'team-a', 90)]));
  await page.goto('/settings/import');
  await page.locator('#import-text').fill('2025/3/2 블랙핑크\n2025/3/3 화이트베어스\n2025/3/4 로켓츠 훈련');
  await page.getByRole('button', { name: '기록 3개 넣기' }).click();
  await expectPath(page, '/calendar?month=2025-03');
  await expect(page.locator('[data-date="2025-03-02"] .cal-chip')).toHaveCount(1);
  await page.getByRole('button', { name: '되돌리기' }).click();
  await expect(page.getByText('넣은 기록을 뺐어요')).toBeVisible();
  await expect(page.locator('[data-date="2025-03-02"] .cal-chip')).toHaveCount(0);
  const data = await readData(page);
  expect(data.records.map((record) => record.date)).toEqual(['2025-03-01']);
  // 같이 만든 새 팀도 뺀다
  expect(data.teams.map((team) => team.name)).toEqual(['블랙핑크', '화이트베어스']);
});

test('구글 캘린더 내보내기 ZIP을 고르면 하키 일정만 줄로 바뀌어 미리보기에 뜨고, 한 번에 넣는다', async ({ page }) => {
  await seed(page, appData([]));
  await page.goto('/settings/import');
  await page.getByTestId('calendar-file').setInputFiles('tests/fixtures/google-calendar.zip');
  // 치과·취소된 일정·미래 일정은 빼고, 등록된 팀과 '하키'·'경기' 일정만 (퀸즈 경기는 경기라서 들어온다)
  await expect(page.getByTestId('calendar-note')).toHaveText('하키 일정 11개를 가져왔어요 · 다른 일정 2개는 뺐어요');
  // 줄로 바뀌어 붙여 넣기 칸에 들어가므로 넣기 전에 고칠 수 있다
  await expect(page.locator('#import-text')).toHaveValue(/^2025\/3\/2 블랙핑크 훈련\n2025\/3\/9 블랙핑크 훈련\n/);
  // 팀을 추가하러 다녀와도 글은 그대로
  await page.getByRole('button', { name: '팀 추가' }).click();
  await expectPath(page, '/settings/teams');
  await page.goBack();
  await expect(page.locator('#import-text')).toHaveValue(/^2025\/3\/2 블랙핑크/);
  // 처음 보는 팀(퀸즈 경기·퀸즈 스케이팅)은 새 팀으로, 팀 이름 없는 하키 일정(하키 레슨)은 고른 팀으로 자동 등록: 기본은 팀 미정, 바꿀 수 있다
  const fallback = page.getByTestId('import-fallback');
  await expect(fallback).toContainText('팀 이름 없는 하키 일정 1개');
  await expect(page.getByTestId('import-new-teams')).toContainText('처음 보는 팀 1개');
  await expect(fallback.getByRole('radio', { name: '팀 미정' })).toHaveAttribute('aria-checked', 'true');
  await fallback.getByRole('radio', { name: '화이트베어스' }).click();
  await expect(page.getByTestId('import-ready-count')).toHaveText('11');
  const preview = page.getByTestId('import-preview');
  await expect(preview.locator('[data-status="error"]')).toHaveCount(0);
  // 팀 이름 없는 일정도 원래 제목(하키 레슨)과 들어갈 팀(고른 팀)이 같이 보인다
  const lesson = preview.locator('[data-status="ready"]').filter({ hasText: '하키 레슨' });
  await expect(lesson).toHaveCount(1);
  await expect(lesson).toContainText('화이트베어스');
  await page.getByRole('button', { name: '기록 11개 넣기' }).click();
  await expectPath(page, '/calendar?month=2025-08');
  const data = await readData(page);
  expect(data.records).toHaveLength(11);
  expect(data.records.filter((record) => record.teamId === 'team-b')).toHaveLength(6);
  const queens = data.teams.find((team) => team.name === '퀸즈');
  // 퀸즈 스케이팅은 훈련 (하키팀 이름이 있어도 훈련 항목이 적혀 있으면)
  expect(data.records.find((record) => record.date === '2025-06-01')).toMatchObject({ kind: 'training', teamId: queens?.id });
  expect(data.records.find((record) => record.date === '2025-04-05')).toMatchObject({ kind: 'match', teamId: queens?.id, opponentName: '레드윙즈', myScore: 3, opponentScore: 2, totalMinutes: 60 });
  // 팀 이름 없는 훈련은 캘린더 일정 길이(1시간)
  expect(data.records.find((record) => record.date === '2025-04-10')).toMatchObject({ teamId: 'team-b', totalMinutes: 60, memo: '레슨' });
  expect(data.records.find((record) => record.date === '2025-03-22')).toMatchObject({ teamId: 'team-a', totalMinutes: 90, memo: '토요일로' });
});

test('캘린더 파일 내용을 칸에 그대로 붙여 넣어도 하키 일정만 줄로 바뀐다', async ({ page }) => {
  await seed(page, appData([]));
  await page.goto('/settings/import');
  const ics = [
    'BEGIN:VCALENDAR',
    'PRODID:-//Apple Inc.//iOS 18.1//EN',
    'BEGIN:VEVENT',
    'DTSTART;TZID=Asia/Seoul:20250907T210000',
    'DTEND;TZID=Asia/Seoul:20250907T223000',
    'SUMMARY:아이스하키',
    'END:VEVENT',
    'BEGIN:VEVENT',
    'DTSTART;VALUE=DATE:20250908',
    'SUMMARY:블랙핑크 경기 vs 레드윙즈 2:1',
    'END:VEVENT',
    'BEGIN:VEVENT',
    'DTSTART;VALUE=DATE:20250909',
    'SUMMARY:병원',
    'END:VEVENT',
    'END:VCALENDAR',
  ].join('\n');
  await page.locator('#import-text').fill(ics);
  await expect(page.locator('#import-text')).toHaveValue('2025/9/7 아이스하키 90분\n2025/9/8 블랙핑크 경기 vs 레드윙즈 2:1 1시간');
  await expect(page.getByTestId('calendar-note')).toHaveText('하키 일정 2개를 가져왔어요 · 다른 일정 1개는 뺐어요');
  await expect(page.getByTestId('import-ready-count')).toHaveText('2');
  await page.getByRole('button', { name: '기록 2개 넣기' }).click();
  const data = await readData(page);
  const undecided = data.teams.find((team) => team.name === '팀 미정');
  expect(undecided).toBeTruthy();
  expect(data.records.map((record) => [record.date, record.teamId, record.kind])).toEqual([
    ['2025-09-07', undecided?.id, 'training'],
    ['2025-09-08', 'team-a', 'match'],
  ]);
});

test('점수·상대 팀을 몰라도 경기를 복원한다 (시간 없으면 1시간, 상대 미정)', async ({ page }) => {
  await seed(page, appData([]));
  await page.goto('/settings/import');
  await page.locator('#import-text').fill('2025/4/5 블랙핑크 경기\n2025/4/12 블랙핑크 경기 레드윙즈\n2025/4/19 한돈배');
  await expect(page.getByTestId('import-ready-count')).toHaveText('3');
  await expect(page.getByTestId('import-preview').locator('[data-status="error"]')).toHaveCount(0);
  await page.getByRole('button', { name: '기록 3개 넣기' }).click();
  const data = await readData(page);
  expect(data.records.map((record) => [record.kind, record.totalMinutes, record.opponentName, record.myScore, record.memo])).toEqual([
    ['match', 60, '상대 미정', null, ''],
    ['match', 60, '레드윙즈', null, ''],
    ['match', 60, '상대 미정', null, '한돈배'],
  ]);
});

test('경기 기록 표를 붙여 넣으면, 그날 이미 있는 경기에만 점수·상대를 넣고 경기 일정이 없는 날은 넣지 않는다', async ({ page }) => {
  await seed(page, appData([game('2025-09-11', 'team-a', '상대 미정', 0, 0)].map((record) => ({ ...record, myScore: null, opponentScore: null, memo: '레이디스컵' }))));
  await page.goto('/settings/import');
  await page.locator('#import-text').fill(
    ['2025 하남 아이스박스 레이디스컵 3대3 | 블랙핑크', '날짜 | 상대 팀 | 블랙핑크-상대 | 결과', '', '2025.09.11 | 로켓걸스 | 1-4 | 패', '2025.09.25 | 와이번즈걸스 | 1-4 | 패'].join('\n'),
  );
  const preview = page.getByTestId('import-preview');
  await expect(page.getByTestId('import-ready-count')).toHaveText('1');
  const update = preview.locator('[data-status="ready"]').filter({ hasText: '점수 추가' });
  await expect(update).toHaveCount(1);
  await expect(update).toContainText('로켓걸스');
  // 경기 일정이 없던 날은 나가지 않은 경기라 빠진다
  await expect(preview.getByTestId('review-already')).toContainText('그날 경기 일정이 없어요');
  await page.getByRole('button', { name: '기록 1개 넣기' }).click();
  await expect(page.getByText('경기 1개에 점수를 넣었어요')).toBeVisible();
  const data = await readData(page);
  expect(data.records.map((record) => [record.date, record.kind, record.opponentName, record.myScore, record.opponentScore])).toEqual([['2025-09-11', 'match', '로켓걸스', 1, 4]]);
  // 되돌리면 원래대로
  await page.getByRole('button', { name: '되돌리기' }).click();
  await expect(page.getByText('넣은 기록을 되돌렸어요')).toBeVisible();
  const undone = await readData(page);
  expect(undone.records.map((record) => [record.date, record.opponentName, record.myScore])).toEqual([['2025-09-11', '상대 미정', null]]);
});
