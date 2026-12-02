import { describe, expect, it } from 'vitest';
import type { Team } from '../../../domain/types';
import { choiceOf, decideImport, rowKey, type ImportChoice } from './importDecisions';
import { parseRecordText } from './parseRecordText';

const teams = [{ id: 'bp', name: '블랙핑크', color: '#ee7fac', icon: 'heart', defaultMinutes: 120, active: true, createdAt: '' } as Team];
const text = [
  '2025/1/1 블랙핑크 훈련',
  '2025/1/2 블랙핑크 경기 트리걸스 3:0',
  '2025/1/3 가족사랑 걷기대회 1시간 30분 [확인]',
  '2025/1/4 노래 경기 1시간 [확인]',
  '그냥 메모',
].join('\n');

function setup(choices: Record<number, ImportChoice> = {}) {
  const result = parseRecordText(text, { teams, existing: [], today: '2026-12-01', fallbackTeam: 'undecided' });
  const chosen = new Map<string, ImportChoice>();
  for (const [line, choice] of Object.entries(choices)) {
    const row = result.rows.find((item) => item.line === Number(line));
    if (row) chosen.set(rowKey(row), choice);
  }
  return { result, chosen };
}

describe('복원 전에 훈련·경기·삭제 고르기', () => {
  it('하키로 읽은 줄은 읽은 대로, 애매한 줄은 삭제로 골라 두고, 날짜 없는 줄은 고를 수 없다', () => {
    const { result, chosen } = setup();
    expect(result.rows.map((row) => choiceOf(row, chosen))).toEqual(['training', 'match', 'delete', 'delete', null]);
    const decided = decideImport(result, chosen, teams, 'undecided');
    expect(decided.inputs.map((input) => [input.date, input.kind])).toEqual([
      ['2025-01-01', 'training'],
      ['2025-01-02', 'match'],
    ]);
    // 애매한 줄의 새 팀(노래)은 고르지 않았으니 만들지 않는다
    expect(decided.newTeams).toEqual([]);
  });

  it('하키가 아니라고 본 줄도 훈련·경기로 고르면 팀 미정으로 넣고, 훈련↔경기를 바꾸면 시간도 기본값으로', () => {
    const { result, chosen } = setup({ 1: 'match', 2: 'training', 3: 'training', 4: 'match' });
    const decided = decideImport(result, chosen, teams, 'undecided');
    expect(decided.inputs.map((input) => [input.kind, input.totalMinutes, input.memo])).toEqual([
      // 팀 기본 시간(2시간) 훈련 → 경기 1시간, 경기 1시간 → 팀 기본 시간 훈련
      ['match', 60, ''],
      ['training', 120, '트리걸스 3:0'],
      ['training', 90, '가족사랑 걷기대회'],
      ['match', 60, ''],
    ]);
    expect(decided.newTeams.map((team) => team.name).sort()).toEqual(['노래', '팀 미정']);
    expect(decided.inputs[2]?.teamId).toBe(decided.newTeams.find((team) => team.name === '팀 미정')?.id);
  });
});
