import { personalFields } from '../../../domain/appDataSchema';
import { UNKNOWN_OPPONENT } from '../../../domain/recordKinds';
import type { RecordInput } from '../../../domain/types';
import { DATA_LIMITS } from '../../../domain/appDataSchema';
import { canonicalSkillMinutes } from '../../../domain/recordFactory';
import { effectiveSkillMinutes } from './recordDraft';
import { getTrainingAllocation } from '../../../domain/trainingTime';
import { isDateKey } from '../../../utils/localDate';
import { findSameName, normalizeMemo, normalizeName } from '../../../utils/text';
import type { RecordDraft } from './recordDraft';

/** 기록 종류별 유효성 검사. 통과하면 선택한 종류의 필드만 담은 저장 입력을 만든다. */

export type RecordFieldKey = 'date' | 'team' | 'totalMinutes' | 'skills' | 'opponent' | 'score';
export type RecordFieldErrors = Partial<Record<RecordFieldKey, string>>;

export const RECORD_FIELD_ORDER: readonly RecordFieldKey[] = ['date', 'team', 'totalMinutes', 'skills', 'opponent', 'score'];

export interface RecordValidationContext {
  teamIds: ReadonlySet<string>;
  /** 이전에 입력한 상대 팀 (같은 이름이면 기존 표기로 저장해 중복을 막는다) */
  knownOpponents: readonly string[];
}

export type RecordValidationResult = { ok: true; input: RecordInput; errors: RecordFieldErrors } | { ok: false; errors: RecordFieldErrors };

export function validateRecordDraft(draft: RecordDraft, context: RecordValidationContext): RecordValidationResult {
  const errors: RecordFieldErrors = {};

  if (!isDateKey(draft.date)) errors.date = '날짜를 선택해주세요.';
  if (!draft.teamId || !context.teamIds.has(draft.teamId)) errors.team = '팀을 선택해주세요.';

  if (!Number.isInteger(draft.totalMinutes) || draft.totalMinutes < 1) {
    errors.totalMinutes = draft.kind === 'training' ? '총 운동 시간을 1분 이상으로 선택해주세요.' : '경기 시간을 1분 이상으로 선택해주세요.';
  } else if (draft.totalMinutes > DATA_LIMITS.maxMinutes) {
    errors.totalMinutes = '하루 기록은 23시간 59분까지 입력할 수 있어요.';
  }

  if (draft.kind === 'training') {
    // 항목을 체크만 하는 경우(시간도 적기 꺼짐)에는 시간 배분을 따지지 않는다.
    const allocation = getTrainingAllocation(draft.totalMinutes, effectiveSkillMinutes(draft));
    if (allocation.overMinutes > 0) {
      errors.skills = `세부 훈련 합계가 총 운동 시간보다 ${allocation.overMinutes}분 많아요. 항목별 시간을 줄여주세요.`;
    }
  } else {
    const opponent = normalizeName(draft.opponentName);
    // 상대 팀은 선택: 비우면 '상대 미정'으로 저장
    if (opponent.length > DATA_LIMITS.opponentName) errors.opponent = `상대 팀 이름은 ${DATA_LIMITS.opponentName}자 이내로 입력해주세요.`;

    // 점수는 선택: 둘 다 비우거나 둘 다 넣는다
    if (draft.myScore === null && draft.opponentScore === null) {
      /* 점수 없이 저장 */
    } else if (draft.myScore === null) errors.score = '내 팀 점수도 넣거나, 둘 다 비워 주세요.';
    else if (draft.opponentScore === null) errors.score = '상대 팀 점수도 넣거나, 둘 다 비워 주세요.';
  }

  if (Object.keys(errors).length > 0) return { ok: false, errors };

  const base = {
    date: draft.date,
    teamId: draft.teamId as string,
    totalMinutes: draft.totalMinutes,
    memo: normalizeMemo(draft.memo).slice(0, DATA_LIMITS.memo),
  };
  if (draft.kind === 'training') {
    return { ok: true, errors, input: { ...base, kind: 'training', skillMinutes: canonicalSkillMinutes(effectiveSkillMinutes(draft)) } };
  }
  const opponentName = normalizeName(draft.opponentName) ? (findSameName(context.knownOpponents, draft.opponentName) ?? normalizeName(draft.opponentName)) : UNKNOWN_OPPONENT;
  const myScore = draft.myScore;
  const opponentScore = draft.opponentScore;
  return { ok: true, errors, input: { ...base, kind: 'match', opponentName, myScore, opponentScore, ...personalFields(draft.myGoals, draft.myPenalties) } };
}

export function firstErrorField(errors: RecordFieldErrors): RecordFieldKey | null {
  return RECORD_FIELD_ORDER.find((key) => Boolean(errors[key])) ?? null;
}
