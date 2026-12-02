import { describe, expect, it } from 'vitest';
import type { HockeyRecord, Team } from '../../../domain/types';
import { computeLifetime, computeResultCounts, aggregateStatistics, percentOf } from './aggregateStatistics';

const stamp = '2026-01-01T00:00:00.000Z';
const teams: Team[] = [
  { id: 'a', name: '블랙핑크', color: '#257de0', icon: 'heart', defaultMinutes: 90, active: true, createdAt: stamp },
  { id: 'b', name: '화이트', color: '#f47230', icon: 'heart', defaultMinutes: 60, active: false, createdAt: stamp },
];

let seq = 0;
const base = (date: string, teamId: string, totalMinutes: number) => {
  seq += 1;
  return { id: `r${seq}`, date, teamId, totalMinutes, memo: '', createdAt: `${date}T0${seq % 10}:00:00.000Z`, updatedAt: stamp };
};

const records: HockeyRecord[] = [
  { ...base('2026-11-01', 'a', 90), kind: 'training', skillMinutes: { outsideEdge: 15, insideEdge: 15, puckHandling: 20, shooting: 10, miniGame: 30 } },
  { ...base('2026-11-01', 'a', 60), kind: 'match', opponentName: '레드윙즈', myScore: 3, opponentScore: 2 },
  { ...base('2026-11-08', 'b', 60), kind: 'match', opponentName: '레드윙즈 ', myScore: 1, opponentScore: 4 },
  { ...base('2026-11-21', 'a', 45), kind: 'match', opponentName: '블루샤크', myScore: 2, opponentScore: 2 },
  { ...base('2026-11-22', 'a', 120), kind: 'training', skillMinutes: { goalie: 0, shooting: 30 } },
  { ...base('2025-12-20', 'a', 90), kind: 'match', opponentName: '레드윙즈', myScore: 5, opponentScore: 0 },
];

describe('aggregateStatistics', () => {
  it('선택한 연도만, 기록의 총 시간만 더한다 (기술 시간 중복 없음)', () => {
    const result = aggregateStatistics({ records, teams, year: 2026, matchTeam: 'all' });
    expect(result.overview).toEqual({ totalMinutes: 90 + 60 + 60 + 45 + 120, trainingMinutes: 210, gameMinutes: 165, activeDays: 4, recordCount: 5, trainingCount: 2 });
  });

  it('같은 날 기록이 여러 개여도 운동한 날은 하루로 센다', () => {
    const result = aggregateStatistics({ records: records.slice(0, 2), teams, year: 2026, matchTeam: 'all' });
    expect(result.overview.activeDays).toBe(1);
    expect(result.overview.recordCount).toBe(2);
  });

  it('기술별 시간은 배분한 시간만, 나머지는 미분류로 더한다', () => {
    const result = aggregateStatistics({ records, teams, year: 2026, matchTeam: 'all' });
    const byId = Object.fromEntries(result.skills.map((row) => [row.id, row.minutes]));
    expect(byId.shooting).toBe(40);
    expect(byId.goalie).toBe(0);
    expect(byId.miniGame).toBe(30);
    expect(byId.unclassified).toBe(90); // 두 번째 훈련 120 - 30
    expect(result.skills[result.skills.length - 2]?.id).toBe('other');
  });

  it('항목 횟수는 체크한 훈련 수 (시간을 적지 않은 0분 체크도 센다)', () => {
    const result = aggregateStatistics({ records, teams, year: 2026, matchTeam: 'all' });
    const sessions = Object.fromEntries(result.skills.map((row) => [row.id, row.sessions]));
    expect(sessions.shooting).toBe(2);
    expect(sessions.goalie).toBe(1);
    expect(sessions.miniGame).toBe(1);
    expect(sessions.stop).toBe(0);
  });

  it('숨긴 팀도 기록이 있으면 팀별 통계에 남는다', () => {
    const result = aggregateStatistics({ records, teams, year: 2026, matchTeam: 'all' });
    expect(result.teams.map((row) => [row.teamId, row.totalMinutes])).toEqual([
      ['a', 315],
      ['b', 60],
    ]);
  });

  it('승률·패율·무승부율은 각각 결과 수 ÷ 총 경기 수', () => {
    const result = aggregateStatistics({ records, teams, year: 2026, matchTeam: 'all' });
    expect(result.match.overview).toMatchObject({ games: 3, wins: 1, losses: 1, draws: 1, winRate: 33.3, lossRate: 33.3, drawRate: 33.3 });
    expect(percentOf(2, 3)).toBe(66.7);
    expect(percentOf(1, 0)).toBeNull();
  });

  it('내 팀 필터가 상대 팀별 성적과 목록에 함께 적용된다', () => {
    const onlyA = aggregateStatistics({ records, teams, year: 2026, matchTeam: 'a' });
    expect(onlyA.match.overview.games).toBe(2);
    // 경기 수가 같으면 가나다순
    expect(onlyA.match.opponents.map((row) => [row.name, row.games, row.wins])).toEqual([
      ['레드윙즈', 1, 1],
      ['블루샤크', 1, 0],
    ]);
    expect(onlyA.match.history.map((row) => row.opponentName)).toEqual(['블루샤크', '레드윙즈']);
  });

  it('상대 팀 이름의 공백 차이는 같은 팀으로 묶는다', () => {
    const result = aggregateStatistics({ records, teams, year: 2026, matchTeam: 'all' });
    expect(result.match.opponents).toHaveLength(2);
    expect(result.match.opponents[0]).toMatchObject({ key: '레드윙즈', games: 2, wins: 1, losses: 1 });
  });

  it('경기가 없으면 비율은 계산하지 않는다', () => {
    const result = aggregateStatistics({ records, teams, year: 2024, matchTeam: 'all' });
    expect(result.match.overview).toMatchObject({ games: 0, winRate: null, lossRate: null, drawRate: null });
    expect(result.overview.totalMinutes).toBe(0);
  });

  it('월별 시간은 1~12월을 모두 채우고 훈련·경기로 나눈다', () => {
    const result = aggregateStatistics({ records, teams, year: 2026, matchTeam: 'all' });
    expect(result.months).toHaveLength(12);
    expect(result.months[10]).toMatchObject({ month: 11, totalMinutes: 375, trainingMinutes: 210, gameMinutes: 165 });
    expect((result.months[10]?.trainingCount ?? 0) + (result.months[10]?.gameCount ?? 0)).toBeGreaterThan(0);
    expect(result.months[0]?.totalMinutes).toBe(0);
  });

  it('점수 없는 경기는 경기 수에는 넣고 승·무·패·비율에서는 뺀다', () => {
    const counts = computeResultCounts([
      { myScore: 3, opponentScore: 1 },
      { myScore: null, opponentScore: null },
      { myScore: 1, opponentScore: 2 },
    ]);
    expect(counts).toMatchObject({ games: 3, scored: 2, wins: 1, losses: 1, draws: 0, winRate: 50 });
  });

  it('지금까지: 첫 기록부터 몇 년 몇 개월, 총 횟수·시간', () => {
    const stamp = '2026-01-01T00:00:00.000Z';
    const base = { teamId: 'a', memo: '', createdAt: stamp, updatedAt: stamp };
    const life = computeLifetime(
      [
        { ...base, id: '1', kind: 'training', date: '2023-03-15', totalMinutes: 90, skillMinutes: {} },
        { ...base, id: '2', kind: 'match', date: '2025-06-01', totalMinutes: 60, opponentName: '레드윙즈', myScore: null, opponentScore: null },
        { ...base, id: '3', kind: 'training', date: '2026-11-20', totalMinutes: 30, skillMinutes: {} },
      ],
      '2026-11-29',
    );
    expect(life).toMatchObject({ firstDate: '2023-03-15', years: 3, months: 8, recordCount: 3, trainingCount: 2, gameCount: 1, totalMinutes: 180 });
    expect(computeLifetime([], '2026-11-29')).toMatchObject({ firstDate: null, recordCount: 0 });
    expect(computeLifetime([{ ...base, id: '4', kind: 'training', date: '2026-11-20', totalMinutes: 30, skillMinutes: {} }], '2026-11-29')).toMatchObject({ years: 0, months: 0 });
    expect(computeLifetime([{ ...base, id: '5', kind: 'training', date: '2025-11-29', totalMinutes: 30, skillMinutes: {} }], '2026-11-29')).toMatchObject({ years: 1, months: 0 });
  });
});

describe('나의 골·페널티', () => {
  it('해당 연도·팀 경기의 골·페널티를 더하고, 지금까지 전체에도 더한다', async () => {
    const { aggregateStatistics, computeLifetime } = await import('./aggregateStatistics');
    const t = '2026-01-01T00:00:00.000Z';
    const team = { id: 'a', name: '블랙핑크', color: '#ee7fac', icon: 'heart' as const, defaultMinutes: 80, active: true, createdAt: t };
    const records = [
      { id: '1', kind: 'match' as const, date: '2026-03-01', teamId: 'a', totalMinutes: 60, memo: '', opponentName: '트리걸스', myScore: 3, opponentScore: 1, myGoals: 2, myPenalties: 1, createdAt: t, updatedAt: t },
      { id: '2', kind: 'match' as const, date: '2026-04-01', teamId: 'a', totalMinutes: 60, memo: '', opponentName: '볼트', myScore: 1, opponentScore: 2, myGoals: 1, createdAt: t, updatedAt: t },
      { id: '3', kind: 'match' as const, date: '2025-04-01', teamId: 'a', totalMinutes: 60, memo: '', opponentName: '볼트', myScore: 1, opponentScore: 2, myPenalties: 3, createdAt: t, updatedAt: t },
    ];
    const stats = aggregateStatistics({ records, teams: [team], year: 2026, matchTeam: 'all' });
    expect(stats.match.personal).toEqual({ goals: 3, penalties: 1, scoringGames: 2 });
    expect(stats.match.history.map((row) => [row.myGoals, row.myPenalties])).toEqual([
      [1, 0],
      [2, 1],
    ]);
    expect(computeLifetime(records, '2026-12-02')).toMatchObject({ goals: 3, penalties: 4 });
  });
});
