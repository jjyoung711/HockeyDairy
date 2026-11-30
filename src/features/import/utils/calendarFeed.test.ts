import { describe, expect, it } from 'vitest';
import type { HockeyRecord, RecordInput, Team } from '../../../domain/types';
import { feedDue, normalizeFeedUrl, planFeedSync, staleFeedRecords, type CalendarFeed } from './calendarFeed';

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

  it('일정 길이와 상관없이 훈련은 1시간 30분, 경기는 1시간. "블랙핑크 트리걸스 3:0"은 경기로 읽는다', () => {
    const text = ics([
      ['20261120', '블랙핑크 훈련', '230000'],
      ['20261121', '블랙핑크 트리걸스 3:0', '220000'],
      ['20261122', '아이스하키', '210000'],
      ['20261123', '치과'],
      ['20261124', '블랙핑크 볼트 2:10', '230000'],
      ['20261205', '블랙핑크 훈련'], // 아직 안 온 날
    ]);
    const plan = planFeedSync(text, { teams, records: [] }, empty, '2026-11-30');
    expect(plan.freshLines).toEqual(['2026/11/20 블랙핑크 훈련 1시간 30분', '2026/11/21 블랙핑크 경기 vs 트리걸스 3:0 1시간', '2026/11/22 아이스하키 1시간 30분', '2026/11/24 블랙핑크 경기 vs 볼트 2:10 1시간']);
    expect(plan.parsed.inputs.map((input) => [input.date, input.kind, input.totalMinutes])).toEqual([
      ['2026-11-20', 'training', 90],
      ['2026-11-21', 'match', 60],
      ['2026-11-22', 'training', 90],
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
    expect(plan.parsed.readyCount).toBe(0);
    expect(plan.updates[0]).toMatchObject({ recordId: 'mine', linked: false, input: { opponentName: '트리걸스', myScore: 3, opponentScore: 0 } as Partial<RecordInput> });
  });

  it('예전 방식으로 본 줄은 다시 넣지 않는다', () => {
    const plan = planFeedSync(ics([['20261120', '블랙핑크 훈련']]), { teams, records: [] }, { seen: ['2026/11/20 블랙핑크 훈련 1시간 30분'], events: {} }, '2026-11-30');
    expect(plan.freshLines).toEqual([]);
    expect(Object.keys(plan.events)).toHaveLength(1);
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

  it('10분이 지나야 다시 받아 온다', () => {
    const now = Date.parse('2026-11-30T12:00:00Z');
    const feed = (lastAttempt: string | null): CalendarFeed => ({ url: 'x', seen: [], events: {}, lastSync: null, lastAttempt, lastError: null });
    expect(feedDue(feed(null), now)).toBe(true);
    expect(feedDue(feed('2026-11-30T11:55:00Z'), now)).toBe(false);
    expect(feedDue(feed('2026-11-30T11:49:00Z'), now)).toBe(true);
  });
});
