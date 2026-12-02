import { UNKNOWN_OPPONENT } from '../../../domain/recordKinds';
import type { HockeyRecord, RecordKind, SkillMinutes, Team } from '../../../domain/types';
import { canonicalSkillMinutes } from '../../../domain/recordFactory';
import type { LocalDateKey } from '../../../utils/localDate';
import { normalizeMemo, normalizeName } from '../../../utils/text';

/**
 * 기록 입력 초안. 종류를 바꿔도 공통 정보(날짜·팀·시간·메모)와 종류별 입력이 유지되도록
 * 훈련용·경기용 칸을 모두 가지고 있고, 저장할 때 선택한 종류의 값만 꺼낸다.
 */
export interface RecordDraft {
  date: LocalDateKey;
  teamId: string | null;
  kind: RecordKind;
  totalMinutes: number;
  memo: string;
  skillMinutes: SkillMinutes;
  /** 훈련 항목마다 시간도 적는지. 끄면 항목은 체크만 하고(저장 시 0분), 적어 둔 시간은 저장에서 빠진다. */
  skillTimes: boolean;
  opponentName: string;
  /** null = 미입력 (0점과 구분) */
  myScore: number | null;
  opponentScore: number | null;
  /** 내가 넣은 골·받은 페널티 수 (경기) */
  myGoals: number;
  myPenalties: number;
}

export type RecordEditorMode = { kind: 'new'; date: LocalDateKey } | { kind: 'edit'; record: HockeyRecord };

/** 항목 시간이 하나라도 적혀 있는지 */
export function hasSkillTimes(skillMinutes: SkillMinutes): boolean {
  return Object.values(skillMinutes).some((minutes) => (minutes ?? 0) > 0);
}

/** 실제로 저장할 항목 시간: '시간도 적기'를 끄면 체크한 항목만 0분으로 남긴다. */
export function effectiveSkillMinutes(draft: Pick<RecordDraft, 'skillMinutes' | 'skillTimes'>): SkillMinutes {
  if (draft.skillTimes) return draft.skillMinutes;
  const checkedOnly: SkillMinutes = {};
  for (const key of Object.keys(draft.skillMinutes) as (keyof SkillMinutes)[]) checkedOnly[key] = 0;
  return checkedOnly;
}

export function draftFromRecord(record: HockeyRecord, skillTimesPreferred = false): RecordDraft {
  const common = {
    date: record.date,
    teamId: record.teamId,
    kind: record.kind,
    totalMinutes: record.totalMinutes,
    memo: record.memo,
  };
  if (record.kind === 'training') {
    // 시간이 적힌 기록은 '시간도 적기'를 켠 채로 연다 (적어 둔 시간이 가려지지 않게)
    return {
      ...common,
      skillMinutes: { ...record.skillMinutes },
      skillTimes: skillTimesPreferred || hasSkillTimes(record.skillMinutes),
      opponentName: '',
      myScore: null,
      opponentScore: null,
      myGoals: 0,
      myPenalties: 0,
    };
  }
  return {
    ...common,
    skillMinutes: {},
    skillTimes: skillTimesPreferred,
    opponentName: record.opponentName === UNKNOWN_OPPONENT ? '' : record.opponentName,
    myScore: record.myScore,
    opponentScore: record.opponentScore,
    myGoals: record.myGoals ?? 0,
    myPenalties: record.myPenalties ?? 0,
  };
}

/** 새 기록: 팀이 하나뿐이면 자동 선택하고 그 팀의 기본 운동 시간을 불러온다. */
export function createInitialDraft(mode: RecordEditorMode, teams: readonly Team[], skillTimesPreferred = false): RecordDraft {
  if (mode.kind === 'edit') return draftFromRecord(mode.record, skillTimesPreferred);
  const onlyTeam = teams.length === 1 ? teams[0] : undefined;
  return {
    date: mode.date,
    teamId: onlyTeam?.id ?? null,
    kind: 'training',
    totalMinutes: onlyTeam?.defaultMinutes ?? 0,
    memo: '',
    skillMinutes: {},
    skillTimes: skillTimesPreferred,
    opponentName: '',
    myScore: null,
    opponentScore: null,
    myGoals: 0,
    myPenalties: 0,
  };
}

/** 실제로 저장될 내용(공통 + 선택한 종류의 세부 정보)만으로 만든 비교 키 */
export function effectiveDraftKey(draft: RecordDraft): string {
  const common = {
    date: draft.date,
    teamId: draft.teamId,
    kind: draft.kind,
    totalMinutes: draft.totalMinutes,
    memo: normalizeMemo(draft.memo),
  };
  if (draft.kind === 'training') return JSON.stringify({ ...common, skillMinutes: canonicalSkillMinutes(effectiveSkillMinutes(draft)) });
  return JSON.stringify({
    ...common,
    opponentName: normalizeName(draft.opponentName),
    myScore: draft.myScore,
    opponentScore: draft.opponentScore,
    myGoals: draft.myGoals,
    myPenalties: draft.myPenalties,
  });
}
