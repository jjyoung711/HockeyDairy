import { describe, expect, it } from 'vitest';
import type { HockeyRecord, Team } from '../../../domain/types';
import { feedDue, normalizeFeedUrl, planFeedSync } from './calendarFeed';

const teams = [{ id: 'team-a', name: '블랙핑크', color: '#ee7fac', icon: 'heart', defaultMinutes: 90, active: true, createdAt: '' } as Team];

const ics = (events: string[][]) =>
  ['BEGIN:VCALENDAR', ...events.flatMap(([date, summary, end]) => ['BEGIN:VEVENT', `UID:${date}-${summary}`, `DTSTART;TZID=Asia/Seoul:${date}T200000`, `DTEND;TZID=Asia/Seoul:${date}T${end ?? '213000'}`, `SUMMARY:${summary}`, 'END:VEVENT']), 'END:VCALENDAR'].join('\n');

describe('캘린더 자동 연결', () => {
  it('구글 iCal 주소와 아이폰 webcal 주소만 받는다', () => {
    expect(normalizeFeedUrl('webcal://p12-caldav.icloud.com/published/2/abc')).toEqual({ ok: true, url: 'https://p12-caldav.icloud.com/published/2/abc' });
    expect(normalizeFeedUrl(' https://calendar.google.com/calendar/ical/a%40gmail.com/private-x/basic.ics ').ok).toBe(true);
    expect(normalizeFeedUrl('https://calendar.google.com/calendar/u/0/r')).toMatchObject({ ok: false });
    expect(normalizeFeedUrl('https://example.com/a.ics')).toMatchObject({ ok: false, error: '구글·아이폰·아웃룩 캘린더 주소만 연결할 수 있어요.' });
    expect(normalizeFeedUrl('')).toMatchObject({ ok: false });
  });

  it('처음 본 지난 하키 일정만 기록으로 읽고, 본 일정은 다음에 다시 넣지 않는다', () => {
    const text = ics([
      ['20261120', '블랙핑크 훈련'],
      ['20261122', '아이스하키', '210000'],
      ['20261123', '치과'],
      ['20261205', '블랙핑크 훈련'], // 아직 안 온 날
    ]);
    const first = planFeedSync(text, { teams, records: [] }, [], '2026-11-30');
    expect(first.freshLines).toHaveLength(2);
    expect(first.parsed.readyCount).toBe(2);
    expect(first.parsed.inputs.map((input) => [input.date, input.teamId, input.totalMinutes])).toEqual([
      ['2026-11-20', 'team-a', 90],
      ['2026-11-22', first.parsed.newTeams[0]?.id, 60],
    ]);
    expect(first.parsed.newTeams.map((team) => team.name)).toEqual(['팀 미정']);

    // 다음 날 새 일정이 생기면 그것만
    const later = ics([
      ['20261120', '블랙핑크 훈련'],
      ['20261122', '아이스하키', '210000'],
      ['20261201', '블랙핑크 경기 vs 볼트 3:1', '210000'],
    ]);
    const second = planFeedSync(later, { teams, records: [] as HockeyRecord[] }, first.seen, '2026-12-02');
    expect(second.freshLines).toEqual(['2026/12/1 블랙핑크 경기 vs 볼트 3:1 60분']);
    expect(second.parsed.inputs[0]).toMatchObject({ kind: 'match', opponentName: '볼트', myScore: 3, opponentScore: 1 });
  });

  it('10분이 지나야 다시 받아 온다', () => {
    const now = Date.parse('2026-11-30T12:00:00Z');
    expect(feedDue({ url: 'x', seen: [], lastSync: null, lastAttempt: null, lastError: null }, now)).toBe(true);
    expect(feedDue({ url: 'x', seen: [], lastSync: null, lastAttempt: '2026-11-30T11:55:00Z', lastError: null }, now)).toBe(false);
    expect(feedDue({ url: 'x', seen: [], lastSync: null, lastAttempt: '2026-11-30T11:49:00Z', lastError: null }, now)).toBe(true);
  });
});
