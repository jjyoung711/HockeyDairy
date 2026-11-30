import { describe, expect, it } from 'vitest';
import { getMatchResult, getMatchResultOrNull } from '../../../domain/matchResult';
import { getTrainingAllocation } from '../../../domain/trainingTime';
import type { Team } from '../../../domain/types';
import { createInitialDraft, effectiveDraftKey, type RecordDraft } from './recordDraft';
import { validateRecordDraft } from './recordValidation';

const team: Team = { id: 'team-a', name: '블랙핑크', color: '#257de0', icon: 'heart', defaultMinutes: 90, active: true, createdAt: '2026-01-01T00:00:00.000Z' };
const context = { teamIds: new Set(['team-a']), knownOpponents: ['레드윙즈'] };

function draft(patch: Partial<RecordDraft>): RecordDraft {
  return { ...createInitialDraft({ kind: 'new', date: '2026-11-21' }, [team]), ...patch };
}

describe('승·패·무', () => {
  it('점수로 결과를 계산하고, 미입력은 결과를 정하지 않는다', () => {
    expect(getMatchResult(3, 2)).toBe('win');
    expect(getMatchResult(1, 4)).toBe('loss');
    expect(getMatchResult(0, 0)).toBe('draw');
    expect(getMatchResultOrNull(null, 0)).toBeNull();
    expect(getMatchResultOrNull(null, null)).toBeNull();
  });
});

describe('훈련 시간 배분', () => {
  it('합계가 적으면 나머지는 미분류, 넘으면 초과분', () => {
    expect(getTrainingAllocation(90, { outsideEdge: 15, insideEdge: 15, puckHandling: 20, shooting: 10, miniGame: 30 })).toEqual({
      totalMinutes: 90,
      allocatedMinutes: 90,
      unclassifiedMinutes: 0,
      overMinutes: 0,
    });
    expect(getTrainingAllocation(90, { shooting: 30 }).unclassifiedMinutes).toBe(60);
    expect(getTrainingAllocation(90, { shooting: 100 }).overMinutes).toBe(10);
  });
});

describe('validateRecordDraft', () => {
  it('팀이 하나면 자동 선택하고 기본 시간을 불러온다', () => {
    const initial = createInitialDraft({ kind: 'new', date: '2026-11-21' }, [team]);
    expect(initial.teamId).toBe('team-a');
    expect(initial.totalMinutes).toBe(90);
  });

  it('세부 합계가 총 시간을 넘으면 저장을 막는다', () => {
    const result = validateRecordDraft(draft({ skillTimes: true, skillMinutes: { shooting: 100 } }), context);
    expect(result.ok).toBe(false);
    expect(result.errors.skills).toContain('10분');
  });

  it('시간도 적기를 끄면 체크만 저장하고 시간 배분은 따지지 않는다', () => {
    const result = validateRecordDraft(draft({ skillTimes: false, skillMinutes: { shooting: 100, goalie: 0 } }), context);
    expect(result.ok).toBe(true);
    if (result.ok && result.input.kind === 'training') expect(result.input.skillMinutes).toEqual({ shooting: 0, goalie: 0 });
  });

  it('새 기록은 기기 설정을 따르고, 시간이 적힌 기존 기록은 시간도 적기를 켠 채로 연다', () => {
    expect(createInitialDraft({ kind: 'new', date: '2026-11-21' }, [team]).skillTimes).toBe(false);
    expect(createInitialDraft({ kind: 'new', date: '2026-11-21' }, [team], true).skillTimes).toBe(true);
    const base = { id: 'r1', date: '2026-11-21', teamId: 'team-a', totalMinutes: 90, memo: '', createdAt: '2026-11-21T00:00:00.000Z', updatedAt: '2026-11-21T00:00:00.000Z' };
    const timed = createInitialDraft({ kind: 'edit', record: { ...base, kind: 'training', skillMinutes: { shooting: 20 } } }, [team]);
    const checked = createInitialDraft({ kind: 'edit', record: { ...base, kind: 'training', skillMinutes: { shooting: 0 } } }, [team]);
    expect(timed.skillTimes).toBe(true);
    expect(checked.skillTimes).toBe(false);
    // 체크만 한 기록을 그대로 다시 저장하면 변경 없음
    expect(effectiveDraftKey(checked)).toBe(effectiveDraftKey({ ...checked }));
  });

  it('기술을 모두 나누지 않아도 저장할 수 있고, 0분 기술도 그대로 남긴다', () => {
    const result = validateRecordDraft(draft({ skillTimes: true, skillMinutes: { goalie: 0, shooting: 20 } }), context);
    expect(result.ok).toBe(true);
    if (result.ok) expect(result.input).toEqual({ kind: 'training', date: '2026-11-21', teamId: 'team-a', totalMinutes: 90, memo: '', skillMinutes: { shooting: 20, goalie: 0 } });
  });

  it('점수는 선택: 둘 다 비우면 점수 없이 저장, 하나만 넣으면 안내 (0:0으로 채우지 않는다)', () => {
    const result = validateRecordDraft(draft({ kind: 'match', opponentName: '레드윙즈', myScore: null, opponentScore: 0 }), context);
    expect(result.ok).toBe(false);
    expect(result.errors.score).toBe('내 팀 점수도 넣거나, 둘 다 비워 주세요.');
    const none = validateRecordDraft(draft({ kind: 'match', opponentName: '레드윙즈', myScore: null, opponentScore: null }), context);
    expect(none.ok).toBe(true);
    if (none.ok && none.input.kind === 'match') expect([none.input.myScore, none.input.opponentScore]).toEqual([null, null]);
    // 상대 팀도 선택: 비우면 '상대 미정'
    const noOpponent = validateRecordDraft(draft({ kind: 'match', opponentName: '  ', myScore: null, opponentScore: null }), context);
    expect(noOpponent.ok).toBe(true);
    if (noOpponent.ok && noOpponent.input.kind === 'match') expect(noOpponent.input.opponentName).toBe('상대 미정');
    const zero = validateRecordDraft(draft({ kind: 'match', opponentName: '레드윙즈', myScore: 0, opponentScore: 0 }), context);
    expect(zero.ok).toBe(true);
  });

  it('저장 입력에는 선택한 종류의 필드만 담고, 상대 팀은 공백을 정리해 기존 이름으로 맞춘다', () => {
    const result = validateRecordDraft(
      draft({ kind: 'match', opponentName: '  레드윙즈 ', myScore: 3, opponentScore: 2, skillMinutes: { shooting: 30 } }),
      context,
    );
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.input).toEqual({ kind: 'match', date: '2026-11-21', teamId: 'team-a', totalMinutes: 90, memo: '', opponentName: '레드윙즈', myScore: 3, opponentScore: 2 });
      expect('skillMinutes' in result.input).toBe(false);
    }
  });

  it('종류를 바꿨다가 되돌리면 변경 없음으로 본다', () => {
    const initial = draft({});
    const switched = { ...initial, kind: 'match' as const, opponentName: '임시' };
    const back = { ...switched, kind: 'training' as const };
    expect(effectiveDraftKey(back)).toBe(effectiveDraftKey(initial));
    expect(effectiveDraftKey(switched)).not.toBe(effectiveDraftKey(initial));
  });
});
