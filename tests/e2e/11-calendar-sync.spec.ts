import { expect, test, type Page } from '@playwright/test';
import { appData, expectPath, readData, seed, training } from './helpers';

const URL_ICLOUD = 'webcal://p12-caldav.icloud.com/published/2/hockey';

function ics(events: [string, string][]): string {
  return [
    'BEGIN:VCALENDAR',
    ...events.flatMap(([date, summary]) => ['BEGIN:VEVENT', `UID:${date}`, `DTSTART;TZID=Asia/Seoul:${date}T200000`, `DTEND;TZID=Asia/Seoul:${date}T213000`, `SUMMARY:${summary}`, 'END:VEVENT']),
    'END:VCALENDAR',
  ].join('\n');
}

/** 넷리파이 서버 함수(/api/calendar) 대신 캘린더 내용을 돌려준다 */
async function serveCalendar(page: Page, body: () => string) {
  const asked: string[] = [];
  await page.route('**/api/calendar?*', async (route) => {
    asked.push(new URL(route.request().url()).searchParams.get('url') ?? '');
    await route.fulfill({ status: 200, contentType: 'text/calendar', body: body() });
  });
  return asked;
}

test('캘린더 연결: 주소를 넣으면 지난 하키 일정을 찾아 주고, 이후 새 일정은 지금 확인·앱 열기로 저절로 들어온다', async ({ page }) => {
  await seed(page, appData([training('2025-09-01', 'team-a', 90)]));
  let calendar = ics([
    ['20250901', '블랙핑크 훈련'],
    ['20250903', '아이스하키'],
    ['20250904', '병원'],
  ]);
  const asked = await serveCalendar(page, () => calendar);

  await page.goto('/settings');
  await page.getByRole('button', { name: /캘린더 연결/ }).click();
  await expectPath(page, '/settings/calendar');
  const input = page.getByLabel('캘린더 주소');
  await input.fill('https://example.com/a.ics');
  await page.getByRole('button', { name: '연결', exact: true }).click();
  await expect(page.getByRole('alert')).toHaveText('구글·아이폰·아웃룩 캘린더 주소만 연결할 수 있어요.');

  await input.fill(URL_ICLOUD);
  await page.getByRole('button', { name: '연결', exact: true }).click();
  expect(asked).toEqual(['https://p12-caldav.icloud.com/published/2/hockey']);
  const found = page.getByTestId('sync-found');
  // 병원은 빼고, 이미 있는 9/1은 건너뛴다
  await expect(found).toContainText('지난 하키 일정 2개를 찾았어요');
  await expect(found).toContainText('이미 앱에 있는 1개는 빼요');
  await found.getByRole('button', { name: '1개 미리 보고 넣기' }).click();

  // 지난 일정은 복원 화면에서 확인하고 넣는다
  await expectPath(page, '/settings/import');
  await expect(page.locator('#import-text')).toHaveValue('2025/9/1 블랙핑크 훈련\n2025/9/3 아이스하키 90분');
  await page.getByRole('button', { name: '기록 1개 넣기' }).click();
  await expect(page.getByText('기록 1개를 넣었어요 · 새 팀 1개')).toBeVisible();

  // 캘린더에 새 일정이 생기면 그것만 들어온다
  calendar = ics([
    ['20250901', '블랙핑크 훈련'],
    ['20250903', '아이스하키'],
    ['20250910', '블랙핑크 경기 vs 볼트 2:1'],
  ]);
  await page.goto('/settings/calendar');
  await expect(page.getByTestId('sync-connected')).toContainText('아이폰 캘린더 연결됨');
  await page.getByRole('button', { name: '지금 확인' }).click();
  await expect(page.getByText('캘린더에서 기록 1개를 가져왔어요')).toBeVisible();
  let data = await readData(page);
  expect(data.records.map((record) => [record.date, record.kind])).toEqual([
    ['2025-09-01', 'training'],
    ['2025-09-03', 'training'],
    ['2025-09-10', 'match'],
  ]);

  // 되돌리면 빠지고, 다시 확인해도 다시 들어오지 않는다
  await page.getByRole('button', { name: '되돌리기' }).click();
  await expect(page.getByText('가져온 기록을 뺐어요')).toBeVisible();
  await page.getByRole('button', { name: '지금 확인' }).click();
  await expect(page.getByText('새 하키 일정이 없어요.')).toBeVisible();
  data = await readData(page);
  expect(data.records).toHaveLength(2);

  // 연결 끊기
  await page.getByRole('button', { name: '연결 끊기' }).click();
  await expect(page.getByLabel('캘린더 주소')).toBeVisible();
});

test('캘린더가 연결돼 있으면 달력을 열 때 새 하키 일정을 저절로 가져온다', async ({ page }) => {
  await seed(page, appData([]));
  await page.evaluate(() =>
    localStorage.setItem('hockey-journal:calendar-feed', JSON.stringify({ url: 'https://calendar.google.com/calendar/ical/a/private-b/basic.ics', seen: [], lastSync: null, lastAttempt: null, lastError: null })),
  );
  await serveCalendar(page, () => ics([['20251108', '블랙핑크 훈련']]));
  await page.goto('/calendar?month=2025-11');
  await expect(page.getByText('캘린더에서 기록 1개를 가져왔어요')).toBeVisible();
  await expect(page.locator('[data-date="2025-11-08"] .cal-chip')).toHaveCount(1);
});

test('캘린더 제목에 "블랙핑크 트리걸스 3:0"처럼 점수를 나중에 적으면, 넣어 둔 기록이 경기·점수로 바뀐다', async ({ page }) => {
  await seed(page, appData([]));
  await page.evaluate(() =>
    localStorage.setItem('hockey-journal:calendar-feed', JSON.stringify({ url: 'https://calendar.google.com/calendar/ical/a/private-b/basic.ics', seen: [], events: {}, lastSync: null, lastAttempt: null, lastError: null })),
  );
  let title = '블랙핑크 트리걸스';
  await serveCalendar(page, () => ics([['20251108', title]]));
  await page.goto('/settings/calendar');
  await page.getByRole('button', { name: '지금 확인' }).click();
  await expect(page.getByText('캘린더에서 기록 1개를 가져왔어요')).toBeVisible();
  let data = await readData(page);
  // 트리걸스는 하키팀 목록에 있어 점수 전에도 경기
  expect(data.records[0]).toMatchObject({ kind: 'match', totalMinutes: 60, opponentName: '트리걸스', myScore: null });

  title = '블랙핑크 트리걸스 3:0';
  await page.getByRole('button', { name: '지금 확인' }).click();
  await expect(page.getByText('캘린더에서 1개를 고쳤어요')).toBeVisible();
  data = await readData(page);
  expect(data.records).toHaveLength(1);
  expect(data.records[0]).toMatchObject({ kind: 'match', totalMinutes: 60, opponentName: '트리걸스', myScore: 3, opponentScore: 0 });
});

test('예전에 잘못 들어온 교회 예배 기록은 캘린더 연결 화면에서 한 번에 지운다', async ({ page }) => {
  const church = { id: 'church', kind: 'match', date: '2025-11-09', teamId: 'team-a', totalMinutes: 60, memo: '예배 주일', opponentName: '상대 미정', myScore: null, opponentScore: null, createdAt: '2025-11-30T00:00:00.000Z', updatedAt: '2025-11-30T00:00:00.000Z' };
  await seed(page, appData([church, training('2025-11-08', 'team-a', 90)]));
  await page.evaluate(() =>
    localStorage.setItem(
      'hockey-journal:calendar-feed',
      JSON.stringify({ url: 'https://calendar.google.com/calendar/ical/a/private-b/basic.ics', seen: [], events: { 'x@2025-11-09': { line: '2025/11/9 주일 예배 1시간' } }, lastSync: null, lastAttempt: '2999-01-01T00:00:00.000Z', lastError: null }),
    ),
  );
  await page.goto('/settings/calendar');
  const stale = page.getByTestId('sync-stale');
  await expect(stale).toContainText('하키가 아닌 일정에서 들어온 기록 1개');
  await expect(stale).toContainText('2025.11.09 예배 주일');
  await stale.getByRole('button', { name: '1개 지우기' }).click();
  await page.getByRole('button', { name: '지우기', exact: true }).click();
  await expect(page.getByText('하키가 아닌 기록 1개를 지웠어요')).toBeVisible();
  await expect(stale).toHaveCount(0);
  const data = await readData(page);
  expect(data.records.map((record) => record.date)).toEqual(['2025-11-08']);
});

test('빠진 일정: 자동으로 넣지 않은 하키 의심 일정을 날짜·제목·이유와 같이 보여 주고, 팀을 골라 넣거나 뺀다', async ({ page }) => {
  await seed(page, appData([]));
  await page.evaluate(() =>
    localStorage.setItem('hockey-journal:calendar-feed', JSON.stringify({ url: 'https://calendar.google.com/calendar/ical/a/private-b/basic.ics', seen: [], events: {}, lastSync: null, lastAttempt: null, lastError: null })),
  );
  await serveCalendar(page, () =>
    ics([
      ['20251103', '블랙핑크 훈련'],
      ['20251104', '블핑 지은이랑'],
      ['20251105', '하키 회식'],
      ['20251106', '한인체육대회'],
    ]),
  );
  await page.goto('/settings/calendar');
  await page.getByRole('button', { name: '지금 확인' }).click();
  await expect(page.getByText('캘린더에서 기록 1개를 가져왔어요')).toBeVisible();

  const missed = page.getByTestId('sync-missed');
  await expect(missed.getByTestId('missed-count')).toHaveText('2');
  const rows = missed.getByTestId('missed-row');
  await expect(rows.nth(0)).toContainText('하키 회식');
  await expect(rows.nth(0)).toContainText('‘회식’ 때문에 뺐어요');
  await expect(rows.nth(1)).toContainText('블핑 지은이랑');
  await expect(rows.nth(1)).toContainText('하키인지 애매해요');
  // 블핑 = 블랙핑크로 짐작해 골라 둔다
  await expect(rows.nth(1).getByRole('combobox')).toHaveValue('team-a');

  await rows.nth(1).getByRole('button', { name: '훈련' }).click();
  await expect(page.getByText('블핑 지은이랑 · 훈련으로 넣었어요')).toBeVisible();
  await rows.nth(0).getByRole('button', { name: '하키 회식 빼기' }).click();
  await expect(missed).toHaveCount(0);

  const data = await readData(page);
  expect(data.records.map((record) => [record.date, record.teamId, record.kind, record.totalMinutes])).toEqual([
    ['2025-11-03', 'team-a', 'training', 90],
    ['2025-11-04', 'team-a', 'training', 90],
  ]);
  // 다시 확인해도 넣은 일정·뺀 일정은 다시 나오지 않는다
  await page.getByRole('button', { name: '지금 확인' }).click();
  await expect(page.getByText('새 하키 일정이 없어요.')).toBeVisible();
  await expect(missed).toHaveCount(0);
  await page.goto('/settings');
  await expect(page.getByRole('button', { name: /캘린더 연결/ })).toContainText('연결됨');
});

test('팀 미정 기록을 팀 이름 하나로 한 번에 바꾼다 (등록한 팀 또는 새 팀)', async ({ page }) => {
  const undecided = { id: 'team-u', name: '팀 미정', color: '#8a94a6', icon: 'circle', defaultMinutes: 90, active: true, createdAt: '2025-01-01T00:00:00.000Z' };
  const base = appData([training('2024-03-01', 'team-u', 90), training('2024-03-08', 'team-u', 90), training('2024-03-15', 'team-a', 90)]);
  await seed(page, { ...base, teams: [...base.teams, undecided] });
  await page.goto('/settings/calendar');
  const box = page.getByTestId('undecided-move');
  await expect(box).toContainText('팀 미정 2');
  // 등록한 팀은 눌러서 고른다 ('블핑'이라고 적어도 블랙핑크)
  await box.getByLabel('바꿀 팀 이름').fill('블핑');
  await box.getByRole('button', { name: '2개를 블랙핑크로 바꾸기' }).click();
  await page.getByRole('button', { name: '바꾸기', exact: true }).click();
  await expect(page.getByText('팀 미정 2개를 블랙핑크로 바꿨어요')).toBeVisible();
  await expect(box).toHaveCount(0);
  const data = await readData(page);
  expect(data.records.map((record) => record.teamId)).toEqual(['team-a', 'team-a', 'team-a']);
  expect(data.teams.map((team) => team.name)).not.toContain('팀 미정');
});

test('앱을 열면 바로 전에 확인했어도 캘린더를 다시 보고, 오늘 적은 하키 일정이 들어온다', async ({ page }) => {
  await seed(page, appData([]));
  // 방금(1분 안에) 확인한 상태
  await page.evaluate(() =>
    localStorage.setItem(
      'hockey-journal:calendar-feed',
      JSON.stringify({ url: 'https://calendar.google.com/calendar/ical/a/private-b/basic.ics', seen: [], events: {}, lastSync: new Date().toISOString(), lastAttempt: new Date().toISOString(), lastError: null }),
    ),
  );
  await serveCalendar(page, () => ics([['20261127', '블랙핑크 훈련']]));
  await page.goto('/calendar?month=2026-11');
  await expect(page.getByText('캘린더에서 기록 1개를 가져왔어요')).toBeVisible();
  await expect(page.locator('[data-date="2026-11-27"] .cal-chip')).toHaveCount(1);
});

test('네이버 캘린더: 아이디·애플리케이션 비밀번호로 연결하면 이 기기에 남겨 두고, 다시 확인할 때도 같이 보낸다', async ({ page }) => {
  await seed(page, appData());
  const posted: unknown[] = [];
  let calendar = ics([['20250901', '블랙핑크 훈련']]);
  await page.route('**/api/calendar', async (route) => {
    const body = route.request().postDataJSON() as { password?: string };
    posted.push(body);
    if (body.password !== 'ABCD1234EFGH') return route.fulfill({ status: 401, contentType: 'text/plain', body: '네이버 아이디나 애플리케이션 비밀번호가 맞지 않아요.' });
    await route.fulfill({ status: 200, contentType: 'text/calendar', body: calendar });
  });

  await page.goto('/settings/calendar');
  await page.getByRole('radio', { name: '네이버' }).click();
  await page.getByLabel('네이버 아이디').fill('HockeyFan@naver.com');
  await page.getByLabel('애플리케이션 비밀번호').fill('wrong');
  await page.getByRole('button', { name: '연결', exact: true }).click();
  await expect(page.getByRole('alert')).toHaveText('네이버 아이디나 애플리케이션 비밀번호가 맞지 않아요.');

  await page.getByLabel('애플리케이션 비밀번호').fill('ABCD 1234 EFGH');
  await page.getByRole('button', { name: '연결', exact: true }).click();
  expect(posted.at(-1)).toEqual({ provider: 'naver', id: 'hockeyfan', password: 'ABCD1234EFGH' });
  await page.getByTestId('sync-found').getByRole('button', { name: '지난 일정은 빼고 앞으로만' }).click();
  await expect(page.getByTestId('sync-connected')).toContainText('네이버 캘린더 연결됨');
  const stored = await page.evaluate(() => JSON.parse(localStorage.getItem('hockey-journal:calendar-feed') ?? 'null'));
  expect(stored).toMatchObject({ url: 'naver:hockeyfan', password: 'ABCD1234EFGH' });

  // 오늘 새 일정이 생기면 지금 확인으로 들어온다 (비밀번호를 같이 보낸다)
  const today = await page.evaluate(() => {
    const now = new Date();
    return `${now.getFullYear()}${String(now.getMonth() + 1).padStart(2, '0')}${String(now.getDate()).padStart(2, '0')}`;
  });
  calendar = ics([
    ['20250901', '블랙핑크 훈련'],
    [today, '블랙핑크 훈련'],
  ]);
  await page.getByRole('button', { name: '지금 확인' }).click();
  await expect.poll(async () => (await readData(page)).records.length).toBe(1);
  expect(posted.at(-1)).toEqual({ provider: 'naver', id: 'hockeyfan', password: 'ABCD1234EFGH' });

  // 연결을 끊으면 비밀번호도 지운다
  await page.getByRole('button', { name: '연결 끊기' }).click();
  expect(await page.evaluate(() => localStorage.getItem('hockey-journal:calendar-feed'))).toBeNull();
});
