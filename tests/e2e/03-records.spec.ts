import { expect, test } from '@playwright/test';
import { allocateSkill, appData, daySheet, editor, expectPath, openDay, readData, seed, turnOnSkillTimes } from './helpers';

test('훈련 기록: 팀 기본 시간 반영, 기술 배분·초과 안내·해제, 저장 후 목록·달력 반영', async ({ page }) => {
  await seed(page, appData());
  await page.goto('/calendar?month=2026-11');
  await openDay(page, '2026-11-21');
  await expect(daySheet(page)).toContainText('아직 기록이 없어요');
  await daySheet(page).getByRole('button', { name: '기록 추가' }).click();
  await expectPath(page, '/calendar?month=2026-11&panel=record&date=2026-11-21&recordId=new');
  // 최상위 모달은 하나만
  await expect(daySheet(page)).toHaveCount(0);

  const total = page.locator('#record-total-time');
  await page.getByRole('radio', { name: '화이트베어스' }).click();
  await expect(total).toContainText('1시간');
  await expect(total).toContainText('0분');
  await page.getByRole('radio', { name: '블랙핑크' }).click();
  await expect(total).toContainText('30분');

  // 훈련 항목 21개가 정해진 순서로
  const skills = await editor(page).locator('[data-skill]').evaluateAll((rows) => rows.map((row) => row.getAttribute('data-skill')));
  expect(skills).toEqual(['insideEdge', 'outsideEdge', 'turn', 'stop', 'start', 'pivot', 'skating', 'backSkating', 'puckHandling', 'positioning', 'boardPlay', 'faceoff', 'shooting', 'goalie', 'miniGame', 'offIce', 'conditioning', 'mohak', 'stretching', 'warmup', 'other']);

  // 항목별 시간은 원할 때만: 스위치를 켜야 시간 입력과 배분 요약이 보인다
  await expect(page.getByTestId('summary-total')).toHaveCount(0);
  await turnOnSkillTimes(page);
  await allocateSkill(page, 'outsideEdge', '15분');
  await allocateSkill(page, 'shooting', '60분');
  await expect(page.getByTestId('summary-total')).toHaveText('90분');
  await expect(page.getByTestId('summary-allocated')).toHaveText('75분');
  await expect(page.getByTestId('summary-unclassified')).toHaveText('15분');

  // 초과하면 안내하고 저장을 막는다
  await allocateSkill(page, 'miniGame', '30분');
  await expect(page.getByTestId('summary-over')).toHaveText('15분');
  await expect(editor(page)).toContainText('15분 많아요');
  await editor(page).getByRole('button', { name: '저장' }).click();
  await expectPath(page, '/calendar?month=2026-11&panel=record&date=2026-11-21&recordId=new');

  // 선택 해제하면 그 시간도 빠진다
  await page.locator('label[for="skill-shooting"]').click();
  await expect(page.getByTestId('summary-allocated')).toHaveText('45분');
  await expect(page.getByTestId('summary-unclassified')).toHaveText('45분');

  // 체크만 하고 시간을 넣지 않은 기술은 0분
  await page.locator('label[for="skill-goalie"]').click();
  await page.locator('[data-skill="goalie"] .dp-panel').getByRole('button', { name: '완료' }).click();
  await expect(page.locator('#skill-time-goalie')).toContainText('0분');

  await editor(page).getByRole('button', { name: '저장' }).click();
  await expectPath(page, '/calendar?month=2026-11&panel=day&date=2026-11-21');
  await expect(daySheet(page)).toContainText('블랙핑크');
  await expect(daySheet(page)).toContainText('아웃사이드 엣지 15분 · 골리 · 미니게임 30분 · 미분류 45분');

  const data = await readData(page);
  expect(data.records).toHaveLength(1);
  expect(data.records[0]).toMatchObject({ kind: 'training', date: '2026-11-21', teamId: 'team-a', totalMinutes: 90, skillMinutes: { outsideEdge: 15, goalie: 0, miniGame: 30 } });
  expect(data.records[0]).not.toHaveProperty('unclassifiedMinutes');
  expect(data.records[0]).not.toHaveProperty('opponentName');

  await daySheet(page).getByRole('button', { name: '닫기' }).click();
  await expectPath(page, '/calendar?month=2026-11');
  await expect(page.locator('[data-date="2026-11-21"]')).toContainText('90분');
});

test('체크만 기록: 항목만 고르고 저장, 설정은 다음 기록에도 기억, 통계는 횟수로', async ({ page }) => {
  await seed(page, appData());
  await page.goto('/calendar?month=2026-11&panel=record&date=2026-11-21&recordId=new');
  await page.getByRole('radio', { name: '블랙핑크' }).click();
  const toggle = page.getByRole('switch', { name: '시간도 적기' });
  await expect(toggle).toHaveAttribute('aria-checked', 'false');

  // 눌러도 시간 선택이 열리지 않고 체크만 된다
  await page.locator('label[for="skill-shooting"]').click();
  await page.locator('label[for="skill-stop"]').click();
  await expect(page.locator('#skill-shooting')).toBeChecked();
  await expect(editor(page).locator('.dp-panel')).toHaveCount(0);
  await expect(page.locator('#skill-time-shooting')).toHaveCount(0);
  await expect(page.getByTestId('summary-total')).toHaveCount(0);

  // 잠깐 켜서 시간을 적었다가 다시 끄면, 저장할 때 시간은 빠지고 체크만 남는다
  await toggle.click();
  await page.locator('#skill-time-shooting').click();
  await page.locator('[data-skill="shooting"] .dp-panel').getByRole('button', { name: '30분', exact: true }).click();
  await expect(page.locator('#skill-time-shooting')).toContainText('30분');
  await toggle.click();
  await expect(editor(page)).toContainText('체크만 남아요');

  await editor(page).getByRole('button', { name: '저장' }).click();
  await expectPath(page, '/calendar?month=2026-11&panel=day&date=2026-11-21');
  await expect(daySheet(page)).toContainText('스탑 · 슈팅');
  await expect(daySheet(page)).not.toContainText('미분류');
  const data = await readData(page);
  expect(data.records[0]).toMatchObject({ kind: 'training', skillMinutes: { stop: 0, shooting: 0 } });

  // 다시 열면 체크만 상태 그대로, 고친 것 없으면 그냥 닫힌다
  await daySheet(page).locator('[data-record-id]').first().click();
  await expect(toggle).toHaveAttribute('aria-checked', 'false');
  await expect(page.locator('#skill-stop')).toBeChecked();

  // 켜면 다음 새 기록도 켜진 채로 (이 기기에 기억)
  await toggle.click();
  await page.goto('/calendar?month=2026-11&panel=record&date=2026-11-22&recordId=new');
  await expect(page.getByRole('switch', { name: '시간도 적기' })).toHaveAttribute('aria-checked', 'true');
  await page.goto('/calendar?month=2026-11');

  // 시간 없이 체크만 한 해는 항목별 횟수로 보여준다
  const skillStats = page.getByTestId('skill-stats');
  await expect(skillStats.getByRole('radio', { name: '횟수' })).toHaveAttribute('aria-checked', 'true');
  await expect(skillStats).toContainText('훈련 1회 중');
  await expect(skillStats.locator('[data-skill-stat="shooting"]')).toContainText('1회');
  await skillStats.getByRole('radio', { name: '시간' }).click();
  await expect(skillStats).toContainText('시간도 적기');
});

test('같은 날 여러 기록: 한쪽 점수만 넣으면 안내, 자동 결과, 상대 팀 중복 방지, 연속 저장에도 1건', async ({ page }) => {
  await seed(page, appData());
  await page.goto('/calendar?month=2026-11');
  await openDay(page, '2026-11-22');
  await daySheet(page).getByRole('button', { name: '기록 추가' }).click();
  await page.getByRole('radio', { name: '블랙핑크' }).click();
  await page.getByRole('radio', { name: '경기' }).click();
  await page.locator('#record-opponent').fill('  레드윙즈  ');
  // 점수판 하나에 양 팀 이름과 VS
  await expect(editor(page).locator('.scoreboard')).toContainText('블랙핑크');
  await expect(editor(page).locator('.scoreboard')).toContainText('레드윙즈');
  await expect(page.getByTestId('match-result')).toHaveText('VS');

  // 점수는 선택이지만 한쪽만 넣으면 안내
  for (let index = 0; index < 3; index += 1) await page.getByRole('button', { name: '블랙핑크 점수 1점 올리기' }).click();
  await editor(page).getByRole('button', { name: '저장' }).click();
  await expect(editor(page)).toContainText('상대 팀 점수도 넣거나, 둘 다 비워 주세요.');
  await page.getByRole('button', { name: '레드윙즈 점수 1점 올리기' }).click();
  await page.getByRole('button', { name: '레드윙즈 점수 1점 올리기' }).click();
  await expect(page.getByTestId('match-result')).toContainText('승');

  // 저장 버튼 연속 클릭
  await editor(page).getByRole('button', { name: '저장' }).dblclick();
  await expectPath(page, '/calendar?month=2026-11&panel=day&date=2026-11-22');
  expect((await readData(page)).records).toHaveLength(1);

  // 같은 날 경기 기록 하나 더 추가, 이전 상대 팀은 목록에서 선택. 기록 종류는 훈련·경기 두 가지뿐
  await daySheet(page).getByRole('button', { name: '기록 추가' }).click();
  await page.getByRole('radio', { name: '블랙핑크' }).click();
  await expect(editor(page).getByRole('radiogroup', { name: '기록 종류' }).getByRole('radio')).toHaveText(['훈련', '경기']);
  await page.getByRole('radio', { name: '경기' }).click();
  await page.locator('#record-opponent').fill('레드윙즈 ');
  // 이미 있는 상대 팀이면 그 칩이 눌린 모양으로 (안내 글 없이)
  await expect(editor(page).getByRole('button', { name: '레드윙즈', exact: true })).toHaveAttribute('aria-pressed', 'true');
  await page.getByRole('button', { name: '블랙핑크 점수 1점 내리기' }).click();
  await expect(page.getByRole('button', { name: /블랙핑크 점수 0점/ })).toBeVisible();
  await page.getByRole('button', { name: '레드윙즈 점수 1점 내리기' }).click();
  await expect(page.getByTestId('match-result')).toContainText('무');
  await editor(page).getByRole('button', { name: '저장' }).click();
  await expectPath(page, '/calendar?month=2026-11&panel=day&date=2026-11-22');

  const data = await readData(page);
  expect(data.records).toHaveLength(2);
  expect(data.records.map((record) => record.opponentName)).toEqual(['레드윙즈', '레드윙즈']);
  expect(data.records[1]).toMatchObject({ kind: 'match', myScore: 0, opponentScore: 0 });
  expect(data.records[0]).not.toHaveProperty('skillMinutes');
  expect(data.records[0]).not.toHaveProperty('result');
  await expect(daySheet(page).locator('.record-card')).toHaveCount(2);
});

test('기록 종류를 바꿔도 공통 입력은 유지, 수정·삭제 후 달력과 통계가 함께 바뀐다', async ({ page }) => {
  await seed(page, appData());
  await page.goto('/calendar?month=2026-11&panel=record&date=2026-11-10&recordId=new');
  await page.getByRole('radio', { name: '화이트베어스' }).click();
  await page.locator('#record-memo').fill('콘 드릴');
  await page.getByRole('radio', { name: '경기' }).click();
  await page.getByRole('radio', { name: '훈련' }).click();
  await expect(page.locator('#record-memo')).toHaveValue('콘 드릴');
  await expect(page.getByRole('radio', { name: '화이트베어스' })).toHaveAttribute('aria-checked', 'true');
  await editor(page).getByRole('button', { name: '저장' }).click();
  await expectPath(page, '/calendar?month=2026-11&panel=day&date=2026-11-10');

  // 수정: 실제 시간 변경 (팀 기본 시간은 그대로)
  await daySheet(page).locator('.record-card').click();
  await expect(page.locator('#record-total-time')).toContainText('1시간');
  await page.locator('#record-total-time').click();
  await page.getByRole('spinbutton', { name: '총 운동 시간 분' }).focus();
  await page.getByRole('spinbutton', { name: '총 운동 시간 분' }).press('ArrowUp');
  await page.getByRole('spinbutton', { name: '총 운동 시간 분' }).press('ArrowUp');
  await expect(page.locator('#record-total-time')).toContainText('2분');
  await editor(page).getByRole('button', { name: '저장' }).click();
  await expectPath(page, '/calendar?month=2026-11&panel=day&date=2026-11-10');
  await expect(daySheet(page)).toContainText('1시간 2분');
  const afterEdit = await readData(page);
  expect(afterEdit.teams.find((team) => team.id === 'team-b')?.defaultMinutes).toBe(60);

  await daySheet(page).getByRole('button', { name: '닫기' }).click();
  await expect(page.locator('[data-date="2026-11-10"]')).toContainText('62분');
  // 같은 화면 아래의 통계도 바로 바뀐다
  await expect(page.getByTestId('overview-stats')).toContainText('1시간 2분');

  // 삭제
  await page.goto('/calendar?month=2026-11');
  await openDay(page, '2026-11-10');
  await daySheet(page).locator('.record-card').click();
  await editor(page).getByRole('button', { name: '삭제' }).click();
  await expect(page.getByRole('alertdialog')).toContainText('이 기록을 삭제할까요?');
  await page.getByRole('alertdialog').getByRole('button', { name: '삭제' }).click();
  await expectPath(page, '/calendar?month=2026-11&panel=day&date=2026-11-10');
  await expect(daySheet(page)).toContainText('아직 기록이 없어요');
  await daySheet(page).getByRole('button', { name: '닫기' }).click();
  await expect(page.locator('[data-date="2026-11-10"] .cal-chip')).toHaveCount(0);
  await expect(page.getByTestId('overview-stats')).toContainText('2026년 기록이 아직 없어요');
});

test('경기 점수·상대 팀은 몰라도 저장된다: 달력은 빨간 박스에 시간, 통계는 점수 없음으로 따로 센다', async ({ page }) => {
  await seed(page, appData());
  await page.goto('/calendar?month=2026-11&panel=record&date=2026-11-12&recordId=new');
  await page.getByRole('radio', { name: '경기' }).click();
  await page.getByRole('radio', { name: '블랙핑크' }).click();
  // 경기는 팀 기본 시간(1시간 30분)이 아니라 1시간으로 시작
  await expect(page.locator('#record-total-time')).toContainText('1시간');
  await expect(page.locator('#record-total-time')).not.toContainText('30분');
  await expect(editor(page)).toContainText('몰라도 돼요');
  await editor(page).getByRole('button', { name: '저장' }).click();
  await expectPath(page, '/calendar?month=2026-11&panel=day&date=2026-11-12');
  // 상대 팀·점수 모두 비워도 저장
  await expect(daySheet(page)).toContainText('상대 미정');
  await expect(daySheet(page).locator('.kind-badge--match')).toHaveText('경기');
  const data = await readData(page);
  expect(data.records.at(-1)).toMatchObject({ kind: 'match', opponentName: '상대 미정', myScore: null, opponentScore: null, totalMinutes: 60 });
  await page.keyboard.press('Escape');
  await expect(page.locator('[data-date="2026-11-12"] .cal-chip--match')).toContainText('60');
  await expect(page.getByTestId('noscore-count')).toHaveText('점수 없음 1');
});

test('경기에 나의 골·페널티를 적으면 기록·통계·지금까지에 보인다', async ({ page }) => {
  await seed(page, appData());
  await page.goto('/calendar?month=2026-11&panel=record&date=2026-11-12&recordId=new');
  await page.getByRole('radio', { name: '경기' }).click();
  await page.getByRole('radio', { name: '블랙핑크' }).click();
  const goals = editor(page).getByRole('group', { name: '골' });
  const penalties = editor(page).getByRole('group', { name: '페널티' });
  await expect(goals.getByRole('button', { name: '골 하나 빼기' })).toBeDisabled();
  await goals.getByRole('button', { name: '골 하나 더하기' }).click();
  await goals.getByRole('button', { name: '골 하나 더하기' }).click();
  await penalties.getByRole('button', { name: '페널티 하나 더하기' }).click();
  await expect(page.getByTestId('record-my-goals-value')).toHaveText('2');
  await expect(page.getByTestId('record-my-penalties-value')).toHaveText('1');
  await editor(page).getByRole('button', { name: '저장' }).click();
  await expectPath(page, '/calendar?month=2026-11&panel=day&date=2026-11-12');
  await expect(daySheet(page).getByTestId('record-personal')).toHaveText('골 2 · 페널티 1');
  const data = await readData(page);
  expect(data.records.at(-1)).toMatchObject({ kind: 'match', myGoals: 2, myPenalties: 1 });
  await page.keyboard.press('Escape');
  await expect(page.getByTestId('my-goals')).toHaveText('2');
  await expect(page.getByTestId('my-penalties')).toHaveText('1');
  await expect(page.getByTestId('lifetime-goals')).toHaveText('2골');

  // 다시 열면 그대로, 0으로 줄이면 저장에서 빠진다
  await page.goto('/calendar?month=2026-11&panel=day&date=2026-11-12');
  await daySheet(page).getByTestId('record-personal').click();
  await page.getByRole('group', { name: '페널티' }).getByRole('button', { name: '페널티 하나 빼기' }).click();
  await editor(page).getByRole('button', { name: '저장' }).click();
  await expect(daySheet(page).getByTestId('record-personal')).toHaveText('골 2');
  const after = await readData(page);
  expect(after.records.at(-1)).not.toHaveProperty('myPenalties');
});
