import { describe, expect, it } from 'vitest';
import { emptyAppData, type AppData } from '../domain/types';
import { completeOnboarding, deleteRecord, importRecords, moveTeamRecords, saveRecord, setTeamActive, updateTeam } from './dataMutations';

let counter = 0;
const context = { now: '2026-11-27T00:00:00.000Z', createId: () => `id-${(counter += 1)}` };

function onboarded(): AppData {
  const result = completeOnboarding(
    emptyAppData(),
    { name: '  유정수 ', teams: [{ name: '블랙핑크', color: '#257de0', icon: 'heart', defaultMinutes: 90 }, { name: '화이트', color: '#f47230', icon: 'triangle', defaultMinutes: 60 }] },
    context,
  );
  if (!result.ok) throw new Error(result.error);
  return result.data;
}

describe('dataMutations', () => {
  it('이름·팀·등록 완료를 한 번에 반영한다', () => {
    const data = onboarded();
    expect(data.onboarded).toBe(true);
    expect(data.user.name).toBe('유정수');
    expect(data.teams.map((team) => team.name)).toEqual(['블랙핑크', '화이트']);
  });

  it('같은 ID로 다시 저장하면 기록이 늘지 않는다', () => {
    const data = onboarded();
    const teamId = data.teams[0]?.id as string;
    const input = { kind: 'training' as const, date: '2026-11-21', teamId, totalMinutes: 90, memo: '', skillMinutes: { shooting: 20 } };
    const first = saveRecord(data, 'rec-1', input, context);
    if (!first.ok) throw new Error(first.error);
    const second = saveRecord(first.data, 'rec-1', input, context);
    if (!second.ok) throw new Error(second.error);
    expect(second.data.records).toHaveLength(1);
    expect(second.value.created).toBe(false);
  });

  it('팀 이름을 바꿔도 ID와 기록 연결이 유지되고, 기본 시간을 바꿔도 과거 기록 시간은 그대로다', () => {
    const data = onboarded();
    const team = data.teams[0];
    if (!team) throw new Error('no team');
    const saved = saveRecord(data, 'rec-1', { kind: 'match', date: '2026-11-21', teamId: team.id, totalMinutes: 60, memo: '', opponentName: 'A', myScore: 1, opponentScore: 0 }, context);
    if (!saved.ok) throw new Error(saved.error);
    const renamed = updateTeam(saved.data, team.id, { name: '블랙핑크 A', color: team.color, icon: 'star', defaultMinutes: 120, active: true });
    if (!renamed.ok) throw new Error(renamed.error);
    expect(renamed.value.id).toBe(team.id);
    expect(renamed.data.records[0]).toMatchObject({ teamId: team.id, totalMinutes: 60 });
  });

  it('팀을 숨겨도 기록은 지우지 않고, 마지막 활동 팀은 숨길 수 없다', () => {
    const data = onboarded();
    const [first, second] = data.teams;
    if (!first || !second) throw new Error('teams');
    const saved = saveRecord(data, 'rec-1', { kind: 'training', date: '2026-11-21', teamId: second.id, totalMinutes: 60, memo: '', skillMinutes: {} }, context);
    if (!saved.ok) throw new Error(saved.error);
    const hidden = setTeamActive(saved.data, second.id, false);
    if (!hidden.ok) throw new Error(hidden.error);
    expect(hidden.data.records).toHaveLength(1);
    expect(setTeamActive(hidden.data, first.id, false).ok).toBe(false);
  });

  it('삭제한 기록은 목록에서 빠진다', () => {
    const data = onboarded();
    const teamId = data.teams[0]?.id as string;
    const saved = saveRecord(data, 'rec-1', { kind: 'training', date: '2026-11-21', teamId, totalMinutes: 60, memo: '', skillMinutes: {} }, context);
    if (!saved.ok) throw new Error(saved.error);
    const removed = deleteRecord(saved.data, 'rec-1');
    expect(removed.ok && removed.data.records.length).toBe(0);
    expect(deleteRecord(data, 'missing').ok).toBe(false);
  });

  it('세부 합계가 총 시간을 넘는 기록은 저장하지 않는다', () => {
    const data = onboarded();
    const teamId = data.teams[0]?.id as string;
    const result = saveRecord(data, 'rec-1', { kind: 'training', date: '2026-11-21', teamId, totalMinutes: 30, memo: '', skillMinutes: { shooting: 40 } }, context);
    expect(result.ok).toBe(false);
  });
  it('붙여 넣은 기록은 한 번에 넣고, 하나라도 틀리면 아무것도 넣지 않는다', () => {
    const data = onboarded();
    const teamId = data.teams[0]?.id as string;
    const good = { kind: 'training' as const, date: '2025-03-01', teamId, totalMinutes: 90, memo: '', skillMinutes: {} };
    const match = { kind: 'match' as const, date: '2025-03-02', teamId, totalMinutes: 60, memo: '', opponentName: '레드윙즈', myScore: 3, opponentScore: 2 };
    const result = importRecords(data, [good, match], context);
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.data.records).toHaveLength(2);
      expect(new Set(result.value.records.map((record) => record.id)).size).toBe(2);
    }
    const withTeam = importRecords(data, [{ ...good, teamId: 'new:베어스' }], context, [{ id: 'new:베어스', name: '베어스', color: '#257de0', icon: 'bear', defaultMinutes: 90 }]);
    expect(withTeam.ok).toBe(true);
    if (withTeam.ok) {
      const bear = withTeam.value.teams[0];
      expect(bear?.name).toBe('베어스');
      expect(withTeam.value.records[0]?.teamId).toBe(bear?.id);
    }
    const broken = importRecords(data, [good, { ...good, teamId: 'nope' }], context);
    expect(broken.ok).toBe(false);
    expect(importRecords(data, [], context).ok).toBe(false);
  });
});

describe('팀 미정 한 번에 옮기기', () => {
  const ctx = { now: '2026-12-02T00:00:00.000Z', createId: (() => { let n = 0; return () => `id-${++n}`; })() };
  const base = {
    schemaVersion: 1 as const,
    onboarded: true,
    user: { name: '정지영' },
    teams: [
      { id: 'bp', name: '블랙핑크', color: '#ee7fac', icon: 'heart' as const, defaultMinutes: 80, active: true, createdAt: '' },
      { id: 'un', name: '팀 미정', color: '#8a94a6', icon: 'circle' as const, defaultMinutes: 90, active: true, createdAt: '' },
    ],
    records: [
      { id: 'r1', kind: 'training' as const, date: '2024-03-01', teamId: 'un', totalMinutes: 90, memo: '하키', skillMinutes: {}, createdAt: 'a', updatedAt: 'a' },
      { id: 'r2', kind: 'match' as const, date: '2024-03-02', teamId: 'un', totalMinutes: 60, memo: '', opponentName: '상대 미정', myScore: null, opponentScore: null, createdAt: 'b', updatedAt: 'b' },
      { id: 'r3', kind: 'training' as const, date: '2024-03-03', teamId: 'bp', totalMinutes: 80, memo: '', skillMinutes: {}, createdAt: 'c', updatedAt: 'c' },
    ],
  };
  it('등록한 팀으로 옮기고, 비게 된 팀 미정은 지운다 (메모·시간은 그대로)', () => {
    const result = moveTeamRecords(base as never, ['un'], { teamId: 'bp' }, ctx);
    if (!result.ok) throw new Error(result.error);
    expect(result.value.moved).toBe(2);
    expect(result.data.teams.map((team) => team.name)).toEqual(['블랙핑크']);
    expect(result.data.records.map((record) => [record.id, record.teamId, record.totalMinutes, record.memo])).toEqual([
      ['r1', 'bp', 90, '하키'],
      ['r2', 'bp', 60, ''],
      ['r3', 'bp', 80, ''],
    ]);
    expect(result.data.records[0]?.updatedAt).toBe(ctx.now);
  });
  it('없는 팀 이름이면 새 팀을 만들어 옮긴다', () => {
    const result = moveTeamRecords(base as never, ['un'], { input: { name: '하미자', color: '#ee7fac', icon: 'heart', defaultMinutes: 90 } }, ctx);
    if (!result.ok) throw new Error(result.error);
    expect(result.data.teams.map((team) => team.name)).toEqual(['블랙핑크', '하미자']);
    expect(result.data.records.filter((record) => record.teamId === result.value.team.id)).toHaveLength(2);
  });
});

describe('경기 기록의 나의 골·페널티', () => {
  it('골·페널티를 저장하고, 0이면 남기지 않고, 이상한 값은 받지 않는다', async () => {
    const { parseAppData } = await import('../domain/appDataSchema');
    const t = '2026-01-01T00:00:00.000Z';
    const base = { schemaVersion: 1, onboarded: true, user: { name: '정지영' }, teams: [{ id: 'a', name: '블랙핑크', color: '#ee7fac', icon: 'heart', defaultMinutes: 80, active: true, createdAt: t }] };
    const game = { id: 'g', kind: 'match', date: '2026-03-01', teamId: 'a', totalMinutes: 60, memo: '', opponentName: '트리걸스', myScore: 3, opponentScore: 1, createdAt: t, updatedAt: t };
    const ok = parseAppData({ ...base, records: [{ ...game, myGoals: 2, myPenalties: 0 }] });
    expect(ok.ok && ok.value.records[0]).toMatchObject({ myGoals: 2 });
    expect(ok.ok && 'myPenalties' in (ok.value.records[0] as object)).toBe(false);
    expect(parseAppData({ ...base, records: [{ ...game, myGoals: -1 }] }).ok).toBe(false);
    expect(parseAppData({ ...base, records: [{ id: 't', kind: 'training', date: '2026-03-01', teamId: 'a', totalMinutes: 60, memo: '', skillMinutes: {}, myGoals: 1, createdAt: t, updatedAt: t }] }).ok).toBe(false);
  });
});
