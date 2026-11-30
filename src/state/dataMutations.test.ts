import { describe, expect, it } from 'vitest';
import { emptyAppData, type AppData } from '../domain/types';
import { completeOnboarding, deleteRecord, importRecords, saveRecord, setTeamActive, updateTeam } from './dataMutations';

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
