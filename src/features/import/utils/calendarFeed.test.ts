import { describe, expect, it } from 'vitest';
import type { HockeyRecord, RecordInput, Team } from '../../../domain/types';
import { feedDue, missedRecordInput, normalizeFeedUrl, planFeedSync, staleFeedRecords, type CalendarFeed } from './calendarFeed';

const teams = [{ id: 'team-a', name: '블랙핑크', color: '#ee7fac', icon: 'heart', defaultMinutes: 120, active: true, createdAt: '' } as Team];

/** [날짜, 제목, 끝나는 시각, UID] */
const ics = (events: (string | undefined)[][]) =>
  [
    'BEGIN:VCALENDAR',
    ...events.flatMap(([date, summary, end, uid]) => ['BEGIN:VEVENT', `UID:${uid ?? `${date}-${summary}`}`, `DTSTART;TZID=Asia/Seoul:${date}T200000`, `DTEND;TZID=Asia/Seoul:${date}T${end ?? '230000'}`, `SUMMARY:${summary}`, 'END:VEVENT']),
    'END:VCALENDAR',
  ].join('\n');

const empty: Pick<CalendarFeed, 'seen' | 'events'> = { seen: [], events: {} };

/** 계획대로 넣었다고 치고 기록과 본 일정을 만든다 */
function applyPlan(plan: ReturnType<typeof planFeedSync>, records: HockeyRecord[], stamp: string) {
  const events = { ...plan.events };
  const next = [...records];
  plan.parsed.inputs.forEach((input, index) => {
    const id = `rec-${next.length + 1}`;
    next.push({ ...input, id, createdAt: stamp, updatedAt: stamp } as HockeyRecord);
    const key = plan.addKeys[index] as string;
    events[key] = { ...(events[key] as { line: string }), recordId: id, stamp };
  });
  for (const update of plan.updates) {
    const index = next.findIndex((record) => record.id === update.recordId);
    next[index] = { ...update.input, id: update.recordId, createdAt: stamp, updatedAt: stamp } as HockeyRecord;
    if (update.linked) events[update.key] = { ...(events[update.key] as { line: string }), recordId: update.recordId, stamp };
  }
  return { records: next, feed: { seen: [], events } };
}

describe('캘린더 자동 연결', () => {
  it('구글 iCal 주소와 아이폰 webcal 주소만 받는다', () => {
    expect(normalizeFeedUrl('webcal://p12-caldav.icloud.com/published/2/abc')).toEqual({ ok: true, url: 'https://p12-caldav.icloud.com/published/2/abc' });
    expect(normalizeFeedUrl(' https://calendar.google.com/calendar/ical/a%40gmail.com/private-x/basic.ics ').ok).toBe(true);
    expect(normalizeFeedUrl('https://calendar.google.com/calendar/u/0/r')).toMatchObject({ ok: false });
    expect(normalizeFeedUrl('https://example.com/a.ics')).toMatchObject({ ok: false, error: '구글·아이폰·아웃룩 캘린더 주소만 연결할 수 있어요.' });
    expect(normalizeFeedUrl('')).toMatchObject({ ok: false });
  });

  it('등록한 팀 훈련은 팀 기본 시간, 팀 미정 훈련은 일정 길이, 경기는 1시간. "블랙핑크 트리걸스 3:0"은 경기로 읽는다', () => {
    const text = ics([
      ['20261120', '블랙핑크 훈련', '230000'],
      ['20261121', '블랙핑크 트리걸스 3:0', '220000'],
      ['20261122', '아이스하키', '210000'],
      ['20261123', '치과'],
      ['20261124', '블랙핑크 볼트 2:10', '230000'],
      ['20261205', '블랙핑크 훈련'], // 아직 안 온 날
    ]);
    const plan = planFeedSync(text, { teams, records: [] }, empty, '2026-11-30');
    expect(plan.freshLines).toEqual(['2026/11/20 블랙핑크 훈련', '2026/11/21 블랙핑크 경기 vs 트리걸스 3:0 1시간', '2026/11/22 아이스하키 60분', '2026/11/24 블랙핑크 경기 vs 볼트 2:10 1시간']);
    expect(plan.parsed.inputs.map((input) => [input.date, input.kind, input.totalMinutes])).toEqual([
      ['2026-11-20', 'training', 120],
      ['2026-11-21', 'match', 60],
      ['2026-11-22', 'training', 60],
      ['2026-11-24', 'match', 60],
    ]);
    expect(plan.parsed.inputs[1]).toMatchObject({ teamId: 'team-a', opponentName: '트리걸스', myScore: 3, opponentScore: 0 });
    expect(plan.parsed.newTeams.map((team) => team.name)).toEqual(['팀 미정']);
  });

  it('나중에 제목에 점수를 적으면, 앱이 넣은 기록을 경기·점수로 고친다', () => {
    const before = planFeedSync(ics([['20261121', '블랙핑크 트리걸스', '220000', 'game-1']]), { teams, records: [] }, empty, '2026-11-21');
    // 하키팀 목록에 있는 상대 이름이 있으니 점수가 없어도 처음부터 경기
    expect(before.parsed.inputs[0]).toMatchObject({ kind: 'match', opponentName: '트리걸스', myScore: null, totalMinutes: 60 });
    const state = applyPlan(before, [], 't1');

    const after = planFeedSync(ics([['20261121', '블랙핑크 트리걸스 3:0', '220000', 'game-1']]), { teams, records: state.records }, state.feed, '2026-11-22');
    expect(after.parsed.readyCount).toBe(0);
    expect(after.updates).toEqual([
      expect.objectContaining({ recordId: 'rec-1', linked: true, input: expect.objectContaining({ kind: 'match', opponentName: '트리걸스', myScore: 3, opponentScore: 0, totalMinutes: 60 }) }),
    ]);
    // 같은 내용이면 다시 고치지 않는다
    const again = applyPlan(after, state.records, 't2');
    expect(planFeedSync(ics([['20261121', '블랙핑크 트리걸스 3:0', '220000', 'game-1']]), { teams, records: again.records }, again.feed, '2026-11-23').updates).toEqual([]);
  });

  it('앱에서 고친 기록은 점수 칸이 비었을 때만 채우고, 지운 기록은 다시 넣지 않는다', () => {
    const before = planFeedSync(
      ics([
        ['20261121', '블랙핑크 경기 트리걸스', '220000', 'game-1'],
        ['20261122', '블랙핑크 경기 볼트', '220000', 'game-2'],
      ]),
      { teams, records: [] },
      empty,
      '2026-11-22',
    );
    const state = applyPlan(before, [], 't1');
    // 1번 경기는 사용자가 앱에서 메모를 고침, 2번 경기는 지움
    const edited = state.records.filter((record) => record.id !== 'rec-2').map((record) => ({ ...record, memo: '첫 골!', updatedAt: 't-user' }));
    const after = planFeedSync(
      ics([
        ['20261121', '블랙핑크 트리걸스 3:0', '220000', 'game-1'],
        ['20261122', '블랙핑크 볼트 1:2', '220000', 'game-2'],
      ]),
      { teams, records: edited },
      state.feed,
      '2026-11-23',
    );
    expect(after.parsed.readyCount).toBe(0);
    expect(after.updates).toHaveLength(1);
    expect(after.updates[0]).toMatchObject({ recordId: 'rec-1', input: { kind: 'match', memo: '첫 골!', myScore: 3, opponentScore: 0, opponentName: '트리걸스' } });
  });

  it('앱에 직접 적어 둔 점수 없는 경기에 캘린더 점수를 채운다', () => {
    const manual: HockeyRecord = { id: 'mine', kind: 'match', date: '2026-11-21', teamId: 'team-a', totalMinutes: 60, memo: '', opponentName: '상대 미정', myScore: null, opponentScore: null, createdAt: 'x', updatedAt: 'x' } as HockeyRecord;
    const plan = planFeedSync(ics([['20261121', '블랙핑크 트리걸스 3:0']]), { teams, records: [manual] }, empty, '2026-11-22');
    // 새 기록은 넣지 않고 그 경기에 점수만
    expect(plan.parsed.inputs).toHaveLength(0);
    expect(plan.addKeys).toEqual([]);
    expect(plan.updates[0]).toMatchObject({ recordId: 'mine', linked: false, input: { opponentName: '트리걸스', myScore: 3, opponentScore: 0 } as Partial<RecordInput> });
  });

  it('예전 방식으로 본 줄은 다시 넣지 않는다', () => {
    const plan = planFeedSync(ics([['20261120', '블랙핑크 훈련']]), { teams, records: [] }, { seen: ['2026/11/20 블랙핑크 훈련 1시간 30분'], events: {} }, '2026-11-30');
    expect(plan.freshLines).toEqual([]);
    expect(Object.keys(plan.events)).toHaveLength(1);
  });

  it('예전 줄(시간 1시간 30분)과 시간만 다르면 기록을 고치지 않고 줄만 바꿔 둔다', () => {
    const records = [{ id: 'r1', kind: 'training', date: '2026-11-20', teamId: 'team-a', totalMinutes: 90, memo: '', skillMinutes: {}, createdAt: 's', updatedAt: 's' }] as HockeyRecord[];
    const feed = { seen: [], events: { 'u1@2026-11-20': { line: '2026/11/20 블랙핑크 훈련 1시간 30분', recordId: 'r1', stamp: 's' } } };
    const plan = planFeedSync(ics([['20261120', '블랙핑크 훈련', '230000', 'u1']]), { teams, records }, feed, '2026-11-30');
    expect(plan.updates).toEqual([]);
    expect(plan.events['u1@2026-11-20']).toEqual({ line: '2026/11/20 블랙핑크 훈련', recordId: 'r1', stamp: 's' });
  });

  it('같은 날 시간대가 다른 운동은 둘 다 넣는다', () => {
    const text = [
      'BEGIN:VCALENDAR',
      ...[
        ['a', '180000', '블랙핑크 훈련'],
        ['b', '210000', '블랙핑크 훈련'],
        ['c', '210000', '블랙핑크 훈련'], // UID만 다르고 시각·제목이 같으면 같은 일정
      ].flatMap(([uid, time, summary]) => ['BEGIN:VEVENT', `UID:${uid}`, `DTSTART;TZID=Asia/Seoul:20261120T${time}`, `SUMMARY:${summary}`, 'END:VEVENT']),
      'END:VCALENDAR',
    ].join('\n');
    const plan = planFeedSync(text, { teams, records: [] }, empty, '2026-11-30');
    expect(plan.addKeys).toEqual(['a@2026-11-20', 'b@2026-11-20']);
    expect(plan.parsed.readyCount).toBe(2);
  });

  it('손으로 쓴 같은 날·팀·종류 기록과는 하나씩만 짝짓는다 (캘린더와 이어진 기록은 짝짓지 않는다)', () => {
    const manual = { id: 'm1', kind: 'training', date: '2026-11-20', teamId: 'team-a', totalMinutes: 80, memo: '내 메모', skillMinutes: {}, createdAt: 'x', updatedAt: 'x' } as HockeyRecord;
    const text = [
      'BEGIN:VCALENDAR',
      ...[
        ['a', '180000'],
        ['b', '210000'],
      ].flatMap(([uid, time]) => ['BEGIN:VEVENT', `UID:${uid}`, `DTSTART;TZID=Asia/Seoul:20261120T${time}`, 'SUMMARY:블랙핑크 훈련', 'END:VEVENT']),
      'END:VCALENDAR',
    ].join('\n');
    const plan = planFeedSync(text, { teams, records: [manual] }, empty, '2026-11-30');
    expect(plan.parsed.readyCount).toBe(1);
    expect(plan.parsed.skippedCount).toBe(1);
    // 손으로 쓴 기록·메모는 그대로
    expect(plan.updates).toEqual([]);
    expect(plan.missed).toEqual([]);
  });

  it('대회 이름(레이디스컵·비어리그·아이스박스 대회·목동하키)은 팀 이름이 없어도 그 팀으로 넣는다', () => {
    const allTeams = [...teams, { id: 'team-q', name: '퀸즈', color: '#6a4ce2', icon: 'crown', defaultMinutes: 80, active: true, createdAt: '' } as Team];
    const plan = planFeedSync(
      ics([
        ['20261101', '레이디스컵', '210000'],
        ['20261102', '동천 리그 vs 로켓걸즈 2:1', '210000'],
        ['20261103', '비어리그', '210000'],
        ['20261104', '한돈배 결승', '210000'],
        ['20261105', '아이스박스 대회', '210000'],
        ['20261106', '목동하키', '213000'],
        ['20261107', '아이스박스 사기', '210000'],
      ]),
      { teams: allTeams, records: [] },
      empty,
      '2026-11-30',
    );
    const byDate = Object.fromEntries(plan.parsed.inputs.map((input) => [input.date, input]));
    expect(byDate['2026-11-01']).toMatchObject({ kind: 'match', teamId: 'team-a', totalMinutes: 60, memo: '레이디스컵' });
    expect(byDate['2026-11-02']).toMatchObject({ kind: 'match', teamId: 'team-a', opponentName: '로켓걸스', myScore: 2, opponentScore: 1 });
    expect(byDate['2026-11-03']).toMatchObject({ kind: 'match', teamId: 'team-q' });
    expect(byDate['2026-11-04']).toMatchObject({ kind: 'match', teamId: 'team-q' });
    expect(byDate['2026-11-05']).toMatchObject({ kind: 'match', teamId: 'new:팀 미정', totalMinutes: 60 });
    expect(byDate['2026-11-06']).toMatchObject({ kind: 'training', teamId: 'team-q', totalMinutes: 80 });
    expect(byDate['2026-11-07']).toBeUndefined();
  });

  it('빠진 일정: 애매한 일정·빼는 말이 있는 하키 일정·같은 날 기록이 있어 뺀 일정을 이유와 같이 돌려준다', () => {
    const manual = { id: 'm1', kind: 'training', date: '2026-11-10', teamId: 'team-a', totalMinutes: 80, memo: '', skillMinutes: {}, createdAt: 'x', updatedAt: 'x' } as HockeyRecord;
    const text = ics([
      ['20261110', '블핑 지은이랑', '220000', 'd1'],
      ['20261111', '블핑 회식', '220000', 'x1'],
      ['20261112', '한인체육대회', '220000', 'x2'],
      ['20261113', '블핑 지은이랑', '220000', 'd2'],
    ]);
    const plan = planFeedSync(text, { teams, records: [manual] }, { seen: [], events: { 'd2@2026-11-13': { line: '', dismissed: true } } }, '2026-11-30');
    // 11/10은 그날 블랙핑크 기록이 있어 목록에 올리지 않고, 11/13은 뺀 일정, 체육대회는 하키 말이 없다
    expect(plan.missed.map((item) => [item.date, item.title, item.reason, item.teamId])).toEqual([['2026-11-11', '블핑 회식', '‘회식’ 때문에 뺐어요', 'team-a']]);

    // 같은 날 같은 일정 두 번: 손으로 쓴 기록이 하나뿐이면 남은 하나는 빠진 일정
    const twice = [
      'BEGIN:VCALENDAR',
      ...[
        ['a', '180000'],
        ['b', '210000'],
      ].flatMap(([uid, time]) => ['BEGIN:VEVENT', `UID:${uid}`, `DTSTART;TZID=Asia/Seoul:20261110T${time}`, 'SUMMARY:블랙핑크 훈련', 'END:VEVENT']),
      'END:VCALENDAR',
    ].join('\n');
    const seen = { seen: [], events: { 'a@2026-11-10': { line: '2026/11/10 블랙핑크 훈련' }, 'b@2026-11-10': { line: '2026/11/10 블랙핑크 훈련' } } };
    const again = planFeedSync(twice, { teams, records: [manual] }, seen, '2026-11-30');
    expect(again.parsed.readyCount).toBe(0);
    expect(again.missed.map((item) => [item.key, item.time, item.reason])).toEqual([['b@2026-11-10', '21:00', '같은 날 같은 팀 기록이 있어서 뺐어요']]);
    // 기록이 하나도 없는 날(지난 일정을 빼고 연결했거나 복원 때 뺀 일정)은 올리지 않는다
    expect(planFeedSync(twice, { teams, records: [] }, seen, '2026-11-30').missed).toEqual([]);
  });

  it("'지난 일정은 빼고 앞으로만'으로 연결했으면 그 전 일정은 넣지도, 빠진 일정으로 올리지도 않는다", () => {
    const text = ics([
      ['20261101', '블랙핑크 훈련'],
      ['20261102', '블핑 지은이랑'],
      ['20261120', '블랙핑크 훈련'],
    ]);
    const plan = planFeedSync(text, { teams, records: [] }, { seen: [], events: {}, from: '2026-11-15' }, '2026-11-30');
    expect(plan.freshLines).toEqual(['2026/11/20 블랙핑크 훈련']);
    expect(plan.missed).toEqual([]);
  });

  it('빠진 일정을 고른 팀·종류로 기록으로 만든다 (훈련은 팀 기본 시간, 팀 미정은 일정 길이)', () => {
    const item = { key: 'k', date: '2026-11-11' as const, title: '블핑 지은이랑 vs 트리걸스 2:1', reason: '하키인지 애매해요', teamId: 'team-a', kind: 'match' as const, minutes: 95 };
    expect(missedRecordInput(item, 'match', 'team-a', { teams }).input).toMatchObject({ kind: 'match', teamId: 'team-a', totalMinutes: 60, opponentName: '트리걸스', myScore: 2, opponentScore: 1 });
    expect(missedRecordInput(item, 'training', 'team-a', { teams }).input).toMatchObject({ kind: 'training', teamId: 'team-a', totalMinutes: 120 });
    const undecided = missedRecordInput({ ...item, title: '하키 회식' }, 'training', 'undecided', { teams });
    expect(undecided.newTeam?.name).toBe('팀 미정');
    expect(undecided.input).toMatchObject({ kind: 'training', teamId: undecided.newTeam?.id, totalMinutes: 95, memo: '하키 회식' });
  });

  it('예전 규칙으로 팀 미정이 된 기록(퀸즈하키·강릉 하키)은 손대지 않았으면 그 팀으로 옮긴다', () => {
    const allTeams = [...teams, { id: 'team-q', name: '퀸즈', color: '#6a4ce2', icon: 'crown', defaultMinutes: 80, active: true, createdAt: '' } as Team, { id: 'undecided', name: '팀 미정', color: '#8a94a6', icon: 'circle', defaultMinutes: 90, active: true, createdAt: '' } as Team];
    const records = [
      // 캘린더가 넣은 기록 (이어짐)
      { id: 'linked', kind: 'training', date: '2026-11-01', teamId: 'undecided', totalMinutes: 90, memo: '퀸즈하키', skillMinutes: {}, createdAt: 's', updatedAt: 's' },
      // 복원 화면으로 넣은 기록 (이어지지 않음)
      { id: 'review', kind: 'training', date: '2026-11-02', teamId: 'undecided', totalMinutes: 120, memo: '강릉 하키', skillMinutes: {}, createdAt: 'r', updatedAt: 'r' },
      // 사용자가 고친 기록은 그대로
      { id: 'edited', kind: 'training', date: '2026-11-03', teamId: 'undecided', totalMinutes: 90, memo: '내 메모', skillMinutes: {}, createdAt: 'e', updatedAt: 'user' },
    ] as HockeyRecord[];
    const feed = {
      seen: [],
      events: {
        'a@2026-11-01': { line: '2026/11/1 퀸즈하키 90분', recordId: 'linked', stamp: 's' },
        'b@2026-11-02': { line: '2026/11/2 강릉 하키 120분' },
        'c@2026-11-03': { line: '2026/11/3 퀸즈하키 90분', recordId: 'edited', stamp: 'old' },
      },
    };
    const text = ics([
      ['20261101', '퀸즈하키', '213000', 'a'],
      ['20261102', '강릉 하키', '220000', 'b'],
      ['20261103', '퀸즈하키', '213000', 'c'],
    ]);
    const plan = planFeedSync(text, { teams: allTeams, records }, feed, '2026-11-30');
    expect(plan.parsed.readyCount).toBe(0);
    expect(plan.updates.map((update) => [update.recordId, update.input.teamId, update.input.totalMinutes, update.input.memo])).toEqual([
      ['linked', 'team-q', 90, '퀸즈하키'],
      ['review', 'team-a', 120, '강릉 하키'],
    ]);
  });

  it('예전 규칙으로 들어온 교회 예배 기록을 찾아 준다 (손대지 않은 것만, 하키 기록은 그대로)', () => {
    const records = [
      { id: 'church-1', kind: 'match', date: '2026-11-22', teamId: 'undecided', totalMinutes: 60, memo: '예배 주일', opponentName: '상대 미정', myScore: null, opponentScore: null, createdAt: 'a', updatedAt: 'a' },
      { id: 'church-2', kind: 'match', date: '2026-11-25', teamId: 'undecided', totalMinutes: 60, memo: '예배 수요', opponentName: '상대 미정', myScore: null, opponentScore: null, createdAt: 'b', updatedAt: 'b' },
      { id: 'church-edited', kind: 'match', date: '2026-11-26', teamId: 'undecided', totalMinutes: 60, memo: '예배', opponentName: '상대 미정', myScore: null, opponentScore: null, createdAt: 'c', updatedAt: 'user' },
      { id: 'hockey', kind: 'training', date: '2026-11-22', teamId: 'team-a', totalMinutes: 90, memo: '', skillMinutes: {}, createdAt: 'd', updatedAt: 'd' },
    ] as HockeyRecord[];
    const events = {
      'u1@2026-11-22': { line: '2026/11/22 주일 예배 1시간' },
      'u2@2026-11-25': { line: '2026/11/25 수요 예배 1시간', recordId: 'church-2', stamp: 'b' },
      'u3@2026-11-26': { line: '2026/11/26 예배 1시간' },
      'u4@2026-11-22': { line: '2026/11/22 블랙핑크 훈련 1시간 30분', recordId: 'hockey', stamp: 'd' },
    };
    expect(staleFeedRecords({ events }, { teams, records }).map((record) => record.id)).toEqual(['church-1', 'church-2']);
  });

  it('앱으로 돌아올 때는 1분이 지나야 다시 받아 온다', () => {
    const now = Date.parse('2026-11-30T12:00:00Z');
    const feed = (lastAttempt: string | null): CalendarFeed => ({ url: 'x', seen: [], events: {}, lastSync: null, lastAttempt, lastError: null });
    expect(feedDue(feed(null), now)).toBe(true);
    expect(feedDue(feed('2026-11-30T11:59:30Z'), now)).toBe(false);
    expect(feedDue(feed('2026-11-30T11:58:59Z'), now)).toBe(true);
  });
});

describe('네이버 아이디', () => {
  it("아이디만 받고 '@naver.com'은 떼고 소문자로, 이상한 글자는 받지 않는다", async () => {
    const { normalizeNaverId, isNaverFeed } = await import('./calendarFeed');
    expect(normalizeNaverId(' HockeyFan@naver.com ')).toEqual({ ok: true, url: 'naver:hockeyfan' });
    expect(normalizeNaverId('')).toMatchObject({ ok: false });
    expect(normalizeNaverId('a b')).toMatchObject({ ok: false, error: '네이버 아이디 모양이 아니에요.' });
    expect(isNaverFeed('naver:hockeyfan')).toBe(true);
    expect(isNaverFeed('https://calendar.google.com/calendar/ical/x/basic.ics')).toBe(false);
  });
});
